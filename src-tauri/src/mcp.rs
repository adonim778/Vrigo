//! Local MCP server for external AI clients, and the stdio bridge they can launch.
//!
//!   AI client ──HTTP (127.0.0.1 + bearer token)──▶ here ──event──▶ interface (stores, editor, autosave)
//!
//! Tool calls run in the interface on purpose: it owns the open book and the editor's autosave. The tool
//! list also comes from there, so there is one definition of it.
use crate::{env, fsx, js, project, settings, storage};
use base64::Engine;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

const DEFAULT_PORT: u16 = 47821;
const MAX_BODY: u64 = 25 * 1024 * 1024;
const MAX_IMAGE: u64 = 15 * 1024 * 1024;
const BRIDGE_FLAG: &str = "--mcp-bridge";
const VERSIONS: [&str; 4] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

#[derive(Default)]
struct State {
    enabled: bool,
    port: u16,
    token: String,
    server: Option<Arc<tiny_http::Server>>,
    error: Option<String>,
    tools: Vec<Value>,
    instructions: String,
    pending: HashMap<String, Sender<Value>>,
}

static STATE: Mutex<Option<State>> = Mutex::new(None);
/// One tool call at a time: they share a single open book and editor.
static SERIAL: Mutex<()> = Mutex::new(());

fn state() -> MutexGuard<'static, Option<State>> {
    STATE.lock().unwrap_or_else(|e| e.into_inner())
}

fn with<T>(f: impl FnOnce(&mut State) -> T) -> T {
    f(state().get_or_insert_with(|| State { port: DEFAULT_PORT, ..State::default() }))
}

fn dir() -> PathBuf {
    env::get().user_data.join("mcp")
}

fn new_token() -> String {
    let bytes: [u8; 24] = rand::random();
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes)
}

fn load_config() {
    let raw = fsx::read_json(&dir().join("config.json")).unwrap_or(Value::Null);
    with(|s| {
        s.enabled = raw["enabled"] == true;
        s.port = raw["port"].as_u64().filter(|p| (1024..65536).contains(p)).map(|p| p as u16).unwrap_or(DEFAULT_PORT);
        s.token = js::s(&raw, "token").to_string();
    });
}

fn save_config() -> Result<(), String> {
    let config = with(|s| json!({ "enabled": s.enabled, "port": s.port, "token": s.token }));
    fsx::write_json(&dir().join("config.json"), &config)
}

// ── Protocol (JSON-RPC in, JSON-RPC out) ────────────────────────────────────

fn tools_list() -> Value {
    let tools: Vec<Value> = with(|s| s.tools.clone())
        .iter()
        .map(|t| {
            json!({
                "name": t["name"], "description": t["description"], "inputSchema": t["inputSchema"],
                "annotations": {
                    "readOnlyHint": t["risk"] == "read", "destructiveHint": t["risk"] == "destructive",
                    "openWorldHint": false
                }
            })
        })
        .collect();
    json!({ "tools": tools })
}

fn initialize_result(requested: &str) -> Value {
    let version = if VERSIONS.contains(&requested) { requested } else { VERSIONS[1] };
    json!({
        "protocolVersion": version, "capabilities": { "tools": {} },
        "serverInfo": { "name": "vrigo", "title": "Vrigo", "version": env!("CARGO_PKG_VERSION") },
        "instructions": with(|s| s.instructions.clone())
    })
}

/// A readable problem, or `None` when the arguments fit the tool's schema.
fn validate(tool: &Value, args: &serde_json::Map<String, Value>) -> Option<String> {
    let schema = &tool["inputSchema"];
    for key in js::strings(&schema["required"]) {
        let missing = match args.get(&key) {
            None | Some(Value::Null) => true,
            Some(Value::String(s)) => s.trim().is_empty(),
            _ => false,
        };
        if missing {
            return Some(format!("Missing required argument: {key}"));
        }
    }
    for (key, value) in args {
        let Some(property) = schema["properties"].get(key) else {
            let accepted: Vec<&str> = schema["properties"].as_object().map(|p| p.keys().map(String::as_str).collect()).unwrap_or_default();
            let accepted = if accepted.is_empty() { "(none)".to_string() } else { accepted.join(", ") };
            return Some(format!("Unknown argument \"{key}\" for {}. Accepted: {accepted}", js::s(tool, "name")));
        };
        let actual = match value {
            Value::Null => continue,
            Value::Array(_) => "array",
            Value::Object(_) => "object",
            Value::String(_) => "string",
            Value::Number(_) => "number",
            Value::Bool(_) => "boolean",
        };
        if let Some(wanted) = property["type"].as_str() {
            if wanted != actual {
                return Some(format!("Argument \"{key}\" must be of type {wanted}."));
            }
        }
    }
    None
}

/// Whether the writer has to approve this call in the app before it runs.
fn needs_approval(tool: &Value, args: &serde_json::Map<String, Value>) -> bool {
    if tool["risk"] == "destructive" {
        return true;
    }
    // The saved API key is sent to whatever endpoint is configured, so redirecting it is never silent.
    tool["name"] == "update_settings"
        && args.get("ai").and_then(Value::as_object).is_some_and(|ai| ai.contains_key("endpoint") || ai.contains_key("provider"))
}

fn handle_message(message: &Value, run: &dyn Fn(&Value, &serde_json::Map<String, Value>) -> (bool, String)) -> Option<Value> {
    let error = |id: &Value, code: i32, text: String| Some(json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": text } }));
    if !message.is_object() {
        return error(&Value::Null, -32600, "Invalid Request".into());
    }
    let id = message.get("id").cloned().unwrap_or(Value::Null);
    let Some(method) = message["method"].as_str() else {
        if message.get("result").is_some() || message.get("error").is_some() {
            return None;
        }
        return error(&id, -32600, "Invalid Request".into());
    };
    if id.is_null() {
        return None;
    }
    let result = |value: Value| Some(json!({ "jsonrpc": "2.0", "id": id, "result": value }));
    let tool_result = |text: String, is_error: bool| json!({ "content": [{ "type": "text", "text": text }], "isError": is_error });
    match method {
        "initialize" => result(initialize_result(js::s(&message["params"], "protocolVersion"))),
        "ping" => result(json!({})),
        "tools/list" => result(tools_list()),
        "tools/call" => {
            let name = js::s(&message["params"], "name").to_string();
            let Some(tool) = with(|s| s.tools.iter().find(|t| js::s(t, "name") == name).cloned()) else {
                return error(&id, -32602, format!("Unknown tool: {name}"));
            };
            let args = match &message["params"]["arguments"] {
                Value::Null => serde_json::Map::new(),
                Value::Object(m) => m.clone(),
                _ => return error(&id, -32602, "arguments must be an object".into()),
            };
            if let Some(problem) = validate(&tool, &args) {
                return result(tool_result(problem, true));
            }
            let (ok, text) = run(&tool, &args);
            result(tool_result(text, !ok))
        }
        other => error(&id, -32601, format!("Method not found: {other}")),
    }
}

// ── Running a tool ──────────────────────────────────────────────────────────

fn ask_approval(app: &AppHandle, name: &str, args: &serde_json::Map<String, Value>) -> bool {
    let Some(window) = app.get_webview_window("main") else { return false };
    let turkish = js::s(&settings::get(), "language") == "tr";
    let labels = [
        ("delete_book", "Kitabı kitaplıktan kaldır", "Remove book from the library"),
        ("delete_chapter", "Bölümü ve sahnelerini sil", "Delete chapter and its scenes"),
        ("delete_scene", "Sahneyi sil", "Delete scene"),
        ("delete_character", "Karakteri sil", "Delete character"),
        ("delete_relationship", "İlişkiyi sil", "Delete relationship"),
        ("delete_location", "Mekânı sil", "Delete location"),
        ("delete_world_entity", "Dünya girdisini sil", "Delete world entry"),
        ("delete_note", "Notu sil", "Delete note"),
        ("delete_idea", "Fikri sil", "Delete idea"),
        ("delete_timeline_event", "Zaman çizelgesi olayını sil", "Delete timeline event"),
        ("restore_snapshot", "Kitabı eski bir anlık görüntüye döndür", "Restore the book to an older snapshot"),
        ("restore_backup", "Kitabı eski bir yedeğe döndür", "Restore the book from a backup"),
        ("delete_snapshot", "Anlık görüntüyü sil", "Delete snapshot"),
        ("delete_series", "Seriyi dağıt (kitaplar silinmez)", "Dissolve series (books are kept)"),
        (
            "update_settings",
            "Uygulama içi yapay zekânın bağlandığı servisi değiştir (kayıtlı API anahtarın oraya gönderilir)",
            "Change which service the in-app AI talks to (your saved API key will be sent there)",
        ),
    ];
    let label = labels.iter().find(|l| l.0 == name).map(|l| if turkish { l.1 } else { l.2 }).unwrap_or(name);
    let detail: Vec<String> = args
        .iter()
        .map(|(key, value)| {
            let key = if key == "book" { if turkish { "Kitap" } else { "Book" } } else { key };
            let value = value.as_str().map(String::from).unwrap_or_else(|| value.to_string());
            format!("{key}: {}", js::clip(&value, 300))
        })
        .collect();
    let _ = window.unminimize();
    let _ = window.set_focus();

    let (answer, answered) = channel();
    let (allow, deny) = if turkish { ("İzin ver", "Reddet") } else { ("Allow", "Deny") };
    app.dialog()
        .message(format!("{label}\n\n{}", detail.join("\n")))
        .title(if turkish { "Yapay zekâ onay istiyor" } else { "An AI is asking for approval" })
        .kind(MessageDialogKind::Warning)
        .parent(&window)
        .buttons(MessageDialogButtons::OkCancelCustom(allow.into(), deny.into()))
        .show(move |yes| {
            let _ = answer.send(yes);
        });
    // No answer within two minutes counts as "no".
    answered.recv_timeout(Duration::from_secs(120)).unwrap_or(false)
}

fn call_interface(app: &AppHandle, name: &str, args: &serde_json::Map<String, Value>) -> (bool, String) {
    let id = js::gen_id("call");
    let (sender, receiver) = channel();
    with(|s| s.pending.insert(id.clone(), sender));
    let sent = app.get_webview_window("main").is_some() && app.emit("mcp:tool-call", json!({ "id": id, "name": name, "args": args })).is_ok();
    let outcome = if sent { receiver.recv_timeout(Duration::from_secs(60)).ok() } else { None };
    with(|s| s.pending.remove(&id));
    match outcome {
        Some(o) => {
            let message = js::s(&o, "message");
            let data = js::s(&o, "data");
            let text = if data.is_empty() { message.to_string() } else { format!("{message}\n\n{data}") };
            (js::truthy(&o["ok"]), text)
        }
        None if !sent => (false, "The Vrigo window is not open.".into()),
        None => (false, "Vrigo did not answer in time. The operation may or may not have completed; read the book state before retrying.".into()),
    }
}

fn execute(app: &AppHandle, tool: &Value, args: &serde_json::Map<String, Value>) -> (bool, String) {
    let _serial = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
    let name = js::s(tool, "name");
    if needs_approval(tool, args) && !ask_approval(app, name, args) {
        return (false, "The writer did not approve this action in Vrigo. Nothing was changed; do not retry unless they ask.".into());
    }
    call_interface(app, name, args)
}

// ── HTTP server ─────────────────────────────────────────────────────────────

fn header<'a>(request: &'a tiny_http::Request, name: &'static str) -> &'a str {
    request.headers().iter().find(|h| h.field.equiv(name)).map(|h| h.value.as_str()).unwrap_or("")
}

fn local_host(value: &str) -> bool {
    let host = value.split_once(':').map_or(value, |(host, port)| if port.chars().all(|c| c.is_ascii_digit()) { host } else { "" });
    host == "127.0.0.1" || host.eq_ignore_ascii_case("localhost")
}

fn local_origin(value: &str) -> bool {
    value.strip_prefix("http://").or_else(|| value.strip_prefix("https://")).is_some_and(local_host)
}

fn token_matches(header: &str, token: &str) -> bool {
    let Some((scheme, given)) = header.split_once(' ') else { return false };
    if token.is_empty() || !scheme.eq_ignore_ascii_case("bearer") {
        return false;
    }
    let given = given.trim().as_bytes();
    // Compare every byte, so timing does not reveal how much of the token was right.
    given.len() == token.len() && given.iter().zip(token.as_bytes()).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
}

/// Status code to refuse a request with before looking at its body. Host and Origin checks stop web pages
/// from reaching the server through DNS rebinding.
fn refusal(host: &str, origin: &str, path: &str, authorization: &str, token: &str, is_post: bool) -> Option<(u16, &'static str)> {
    if !local_host(host) {
        return Some((403, "Invalid Host"));
    }
    if !origin.is_empty() && !local_origin(origin) {
        return Some((403, "Invalid Origin"));
    }
    if path.split('?').next() != Some("/mcp") {
        return Some((404, "Not found"));
    }
    if !token_matches(authorization, token) {
        return Some((401, "Unauthorized"));
    }
    (!is_post).then_some((405, "Method not allowed"))
}

fn respond(request: tiny_http::Request, status: u16, body: Option<Value>) {
    let text = body.map(|b| b.to_string()).unwrap_or_default();
    // Always a plain Content-Length body: large replies would otherwise be chunked, which the bridge does not read.
    let mut response = tiny_http::Response::from_string(text).with_status_code(status).with_chunked_threshold(usize::MAX);
    if let Ok(json_type) = tiny_http::Header::from_bytes("content-type", "application/json") {
        response.add_header(json_type);
    }
    let _ = request.respond(response);
}

fn serve(app: &AppHandle, mut request: tiny_http::Request) {
    let token = with(|s| s.token.clone());
    let refused = refusal(
        header(&request, "Host"),
        header(&request, "Origin"),
        request.url(),
        header(&request, "Authorization"),
        &token,
        *request.method() == tiny_http::Method::Post,
    );
    if let Some((status, message)) = refused {
        return respond(request, status, Some(json!({ "error": message })));
    }
    let mut body = String::new();
    let read = request.as_reader().take(MAX_BODY + 1).read_to_string(&mut body);
    let parsed: Option<Value> = (read.is_ok() && body.len() as u64 <= MAX_BODY).then(|| serde_json::from_str(&body).ok()).flatten();
    let Some(payload) = parsed else {
        return respond(request, 400, Some(json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": "Parse error" } })));
    };
    let run = |tool: &Value, args: &serde_json::Map<String, Value>| execute(app, tool, args);
    let reply = match &payload {
        Value::Array(messages) => {
            let replies: Vec<Value> = messages.iter().filter_map(|m| handle_message(m, &run)).collect();
            (!replies.is_empty()).then(|| Value::Array(replies))
        }
        message => handle_message(message, &run),
    };
    let status = if reply.is_some() { 200 } else { 202 };
    respond(request, status, reply);
}

fn stop_server() {
    if let Some(server) = with(|s| s.server.take()) {
        server.unblock();
    }
}

fn start_server(app: &AppHandle) {
    stop_server();
    let (enabled, port) = with(|s| {
        s.error = None;
        (s.enabled, s.port)
    });
    if !enabled {
        return;
    }
    // The previous listener needs a moment to release the port.
    let mut started = tiny_http::Server::http(("127.0.0.1", port));
    for _ in 0..10 {
        if started.is_ok() {
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
        started = tiny_http::Server::http(("127.0.0.1", port));
    }
    match started {
        Ok(server) => {
            let server = Arc::new(server);
            with(|s| s.server = Some(server.clone()));
            let app = app.clone();
            std::thread::spawn(move || {
                while let Ok(request) = server.recv() {
                    let app = app.clone();
                    std::thread::spawn(move || serve(&app, request));
                }
            });
        }
        Err(e) => with(|s| s.error = Some(format!("EADDRINUSE:{port} ({e})"))),
    }
}

fn write_offline_cache() {
    let cache = json!({ "initialize": initialize_result(""), "tools": tools_list() });
    let _ = fsx::write_json(&dir().join("offline.json"), &cache);
}

fn status() -> Value {
    let command = std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
    let args = [BRIDGE_FLAG.to_string(), dir().to_string_lossy().into_owned()];
    with(|s| {
        json!({
            "enabled": s.enabled, "running": s.server.is_some(), "port": s.port, "token": s.token,
            "url": format!("http://127.0.0.1:{}/mcp", s.port), "error": s.error, "command": command, "args": args
        })
    })
}

pub fn start(_app: AppHandle) {
    load_config();
}

// ── Cover pictures supplied by an AI client ─────────────────────────────────

fn image_kind(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        b if b.len() < 12 => None,
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [0xff, 0xd8, 0xff, ..] => Some("image/jpeg"),
        b if &b[..4] == b"RIFF" && &b[8..12] == b"WEBP" => Some("image/webp"),
        b if &b[..4] == b"GIF8" => Some("image/gif"),
        _ => None,
    }
}

/// Reads an absolute image path or an https URL and returns it as a data URL, only if it really is a picture.
async fn read_image(source: String) -> Result<String, String> {
    let too_large = || "The cover image is too large (max 15 MB).".to_string();
    let bytes = if source.to_ascii_lowercase().starts_with("https://") {
        let client = reqwest::Client::builder().timeout(Duration::from_secs(20)).build().map_err(|e| e.to_string())?;
        let mut response = client.get(&source).send().await.map_err(|e| format!("The cover image could not be downloaded: {e}"))?;
        if !response.status().is_success() {
            return Err(format!("The cover image could not be downloaded (HTTP {}).", response.status().as_u16()));
        }
        let mut bytes = vec![];
        while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
            bytes.extend_from_slice(&chunk);
            if bytes.len() as u64 > MAX_IMAGE {
                return Err(too_large());
            }
        }
        bytes
    } else {
        let path = Path::new(&source);
        let extension = path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
        if !path.is_absolute() || !matches!(extension.as_str(), "png" | "jpg" | "jpeg" | "webp" | "gif") {
            return Err("image must be an absolute path to a png/jpg/webp/gif file, an https:// URL, or a data:image/...;base64 URL.".into());
        }
        // UNC paths would make Windows open a network connection to an arbitrary host.
        if source.starts_with("\\\\") || source.starts_with("//") {
            return Err("Network paths are not allowed for cover images.".into());
        }
        let meta = std::fs::metadata(path).map_err(|_| format!("Cover image file not found: {source}"))?;
        if !meta.is_file() {
            return Err(format!("Cover image file not found: {source}"));
        }
        if meta.len() > MAX_IMAGE {
            return Err(too_large());
        }
        std::fs::read(path).map_err(|e| e.to_string())?
    };
    let kind = image_kind(&bytes).ok_or("The cover image is not a valid png, jpg, webp or gif file.")?;
    Ok(format!("data:{kind};base64,{}", base64::engine::general_purpose::STANDARD.encode(&bytes)))
}

// ── Requests from the interface ─────────────────────────────────────────────

pub async fn handle(app: AppHandle, channel: &str, payload: Value) -> Result<Value, String> {
    match channel {
        "mcp:getStatus" => Ok(status()),
        "mcp:register" => {
            with(|s| {
                s.tools = js::arr(&payload, "tools");
                s.instructions = js::s(&payload, "instructions").to_string();
            });
            if with(|s| s.enabled && s.server.is_none()) {
                write_offline_cache();
                start_server(&app);
            }
            Ok(Value::Null)
        }
        "mcp:tool-result" => {
            if let Some(sender) = with(|s| s.pending.remove(js::s(&payload, "id"))) {
                let _ = sender.send(payload["outcome"].clone());
            }
            Ok(Value::Null)
        }
        "mcp:setEnabled" | "mcp:regenerateToken" => {
            with(|s| {
                if channel == "mcp:setEnabled" {
                    s.enabled = payload == true;
                }
                if channel == "mcp:regenerateToken" || (s.enabled && s.token.is_empty()) {
                    s.token = new_token();
                }
            });
            save_config()?;
            if with(|s| s.enabled) {
                write_offline_cache();
            }
            start_server(&app);
            Ok(status())
        }
        "mcp:readImage" => read_image(payload.as_str().unwrap_or("").to_string()).await.map(Value::from),
        // Lets an AI client read a book without opening it on screen.
        "mcp:peekProject" => {
            let path = payload.as_str().unwrap_or("");
            let library = js::arr(&settings::get(), "recentProjects");
            let entry = library.iter().find(|p| js::s(p, "path") == path).ok_or("That book is not in the library.")?;
            if js::truthy(&entry["cover"]["isLocked"]) {
                return Err("That book is password protected.".into());
            }
            let loaded = {
                let _guard = crate::commands::data_lock();
                project::load(path)?
            };
            if js::truthy(&loaded["metadata"]["cover"]["isLocked"]) {
                return Err("That book is password protected.".into());
            }
            Ok(loaded)
        }
        // Exports always go to Downloads under a new name, so a client cannot pick or overwrite a path.
        "mcp:exportPath" => {
            let extension = js::s(&payload, "ext");
            if !["epub", "docx", "pdf", "fountain"].contains(&extension) {
                return Err("Unsupported export format.".into());
            }
            let base = storage::folder_name(js::s(&payload, "title"));
            let folder = &env::get().downloads;
            let mut candidate = folder.join(format!("{base}.{extension}"));
            let mut n = 2;
            while candidate.exists() {
                candidate = folder.join(format!("{base} ({n}).{extension}"));
                n += 1;
            }
            Ok(candidate.to_string_lossy().into_owned().into())
        }
        other => Err(format!("Unknown request: {other}")),
    }
}

// ── Stdio bridge ────────────────────────────────────────────────────────────

/// The configuration folder, when Vrigo was started as a bridge.
pub fn bridge_dir() -> Option<PathBuf> {
    let mut args = std::env::args_os().skip(1);
    (args.next()? == BRIDGE_FLAG).then(|| args.next().map(PathBuf::from)).flatten()
}

fn post(dir: &Path, body: &str) -> Result<Option<String>, String> {
    let config = fsx::read_json(&dir.join("config.json"))?;
    let (port, token) = (config["port"].as_u64().unwrap_or(0) as u16, js::s(&config, "token"));
    if config["enabled"] != true || port == 0 || token.is_empty() {
        return Err("disabled".into());
    }
    let mut stream = std::net::TcpStream::connect(("127.0.0.1", port)).map_err(|e| e.to_string())?;
    stream.set_read_timeout(Some(Duration::from_secs(300))).map_err(|e| e.to_string())?;
    write!(
        stream,
        "POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nAccept: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
    .map_err(|e| e.to_string())?;
    let mut reader = std::io::BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line).map_err(|e| e.to_string())?;
    let status: u16 = line.split_whitespace().nth(1).and_then(|s| s.parse().ok()).unwrap_or(0);
    let mut length = 0usize;
    loop {
        line.clear();
        if reader.read_line(&mut line).map_err(|e| e.to_string())? == 0 || line.trim().is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':') {
            if name.eq_ignore_ascii_case("content-length") {
                length = value.trim().parse().unwrap_or(0);
            }
        }
    }
    match status {
        202 => Ok(None),
        200 => {
            let mut bytes = vec![0; length];
            reader.read_exact(&mut bytes).map_err(|e| e.to_string())?;
            Ok(Some(String::from_utf8_lossy(&bytes).into_owned()))
        }
        other => Err(format!("http {other}")),
    }
}

/// When Vrigo is closed the client still gets `initialize` and `tools/list`, so it stays registered.
fn offline_reply(dir: &Path, message: &Value) -> Option<Value> {
    let method = message["method"].as_str()?;
    let id = message.get("id").filter(|id| !id.is_null())?;
    let cache = fsx::read_json(&dir.join("offline.json")).unwrap_or(Value::Null);
    let ok = |result: Value| Some(json!({ "jsonrpc": "2.0", "id": id, "result": result }));
    match method {
        "initialize" => ok(if cache["initialize"].is_object() {
            cache["initialize"].clone()
        } else {
            json!({ "protocolVersion": VERSIONS[1], "capabilities": { "tools": {} }, "serverInfo": { "name": "vrigo", "version": "0" } })
        }),
        "ping" => ok(json!({})),
        "tools/list" => ok(if cache["tools"].is_object() { cache["tools"].clone() } else { json!({ "tools": [] }) }),
        "tools/call" => ok(json!({ "isError": true, "content": [{ "type": "text", "text": "Vrigo is not reachable. Ask the user to open the Vrigo app and make sure Settings > AI is set to their own AI app, then try again." }] })),
        other => Some(json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": format!("Method not found: {other}") } })),
    }
}

/// Relays newline-delimited JSON-RPC between stdin/stdout and the running app.
pub fn run_bridge(dir: &Path) {
    let stdout = std::io::stdout();
    for line in std::io::stdin().lock().lines().map_while(Result::ok) {
        if line.trim().is_empty() {
            continue;
        }
        let reply = match serde_json::from_str::<Value>(&line) {
            Err(_) => Some(json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": "Parse error" } })),
            Ok(message) => match post(dir, &line) {
                Ok(text) => text.and_then(|t| serde_json::from_str(&t).ok()),
                Err(_) => offline_reply(dir, &message),
            },
        };
        if let Some(reply) = reply {
            let mut out = stdout.lock();
            let _ = writeln!(out, "{reply}").and_then(|()| out.flush());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_outsiders() {
        let check = |host, origin, auth| refusal(host, origin, "/mcp", auth, "test-token", true).map(|r| r.0);
        assert_eq!(check("127.0.0.1:47821", "", "Bearer test-token"), None);
        assert_eq!(check("evil.example", "", "Bearer test-token"), Some(403));
        assert_eq!(check("127.0.0.1.evil.example", "", "Bearer test-token"), Some(403));
        assert_eq!(check("localhost", "https://evil.example", "Bearer test-token"), Some(403));
        assert_eq!(check("localhost", "", "Bearer wrong-token"), Some(401));
        assert_eq!(check("localhost", "", ""), Some(401));
    }

    #[test]
    fn asks_before_destroying_or_redirecting_the_key() {
        let args = |v: Value| v.as_object().unwrap().clone();
        assert!(needs_approval(&json!({ "name": "delete_scene", "risk": "destructive" }), &args(json!({}))));
        let update = json!({ "name": "update_settings", "risk": "write" });
        assert!(needs_approval(&update, &args(json!({ "ai": { "endpoint": "https://example.com" } }))));
        assert!(!needs_approval(&update, &args(json!({ "theme": "dark" }))));
    }

    #[test]
    fn accepts_only_real_pictures() {
        assert_eq!(image_kind(b"\x89PNG\r\n\x1a\n0000"), Some("image/png"));
        assert_eq!(image_kind(b"just some text here"), None);
    }
}
