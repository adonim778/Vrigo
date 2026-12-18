//! Every request to an AI provider leaves the computer from here, streamed back to the interface.
//! (Prompt wording and reply parsing are plain text work and live with the screens.)
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::ipc::Channel;
use tokio::sync::Notify;

static RUNNING: Mutex<Option<HashMap<String, Arc<Notify>>>> = Mutex::new(None);

fn client() -> Result<&'static reqwest::Client, String> {
    static CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .connect_timeout(Duration::from_secs(20))
                .read_timeout(Duration::from_secs(300))
                // A redirect could carry an API key to another host, so it is reported instead of followed.
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .map_err(|e| e.to_string())
        })
        .as_ref()
        .map_err(Clone::clone)
}

fn running() -> std::sync::MutexGuard<'static, Option<HashMap<String, Arc<Notify>>>> {
    RUNNING.lock().unwrap_or_else(|e| e.into_inner())
}

#[tauri::command]
pub fn ai_abort(id: String) {
    if let Some(stop) = running().get_or_insert_with(HashMap::new).get(&id) {
        stop.notify_one();
    }
}

/// Sends `head`, then `chunk`s of the body, then `end` (or `error`) over the channel.
#[tauri::command]
pub async fn ai_fetch(
    id: String,
    url: String,
    method: String,
    headers: HashMap<String, String>,
    body: Option<String>,
    events: Channel<Value>,
) -> Result<(), String> {
    let stop = Arc::new(Notify::new());
    running().get_or_insert_with(HashMap::new).insert(id.clone(), stop.clone());
    let outcome = tokio::select! {
        result = transfer(&url, &method, headers, body, &events) => result,
        _ = stop.notified() => Err("The request was aborted".to_string()),
    };
    running().get_or_insert_with(HashMap::new).remove(&id);
    let _ = match outcome {
        Ok(()) => events.send(json!({ "type": "end" })),
        Err(message) => events.send(json!({ "type": "error", "message": message })),
    };
    Ok(())
}

async fn transfer(
    url: &str,
    method: &str,
    headers: HashMap<String, String>,
    body: Option<String>,
    events: &Channel<Value>,
) -> Result<(), String> {
    let parsed = reqwest::Url::parse(url).map_err(|_| format!("Invalid address: {url}"))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Only http and https addresses are allowed.".into());
    }
    let method = reqwest::Method::from_bytes(method.as_bytes()).map_err(|_| "Invalid request method".to_string())?;
    let mut request = client()?.request(method, parsed);
    for (name, value) in headers {
        request = request.header(name, value);
    }
    if let Some(body) = body {
        request = request.body(body);
    }
    let mut response = request.send().await.map_err(|e| format!("Connection failed: {e}"))?;
    let status = response.status();
    events
        .send(json!({ "type": "head", "status": status.as_u16(), "statusText": status.canonical_reason().unwrap_or("") }))
        .map_err(|e| e.to_string())?;

    // Forward only whole UTF-8 characters; a letter such as "ş" can be split between two packets.
    let mut pending: Vec<u8> = vec![];
    while let Some(chunk) = response.chunk().await.map_err(|e| format!("The connection was interrupted: {e}"))? {
        pending.extend_from_slice(&chunk);
        let whole = complete_utf8(&pending);
        if whole > 0 {
            let text = String::from_utf8_lossy(&pending[..whole]).into_owned();
            pending.drain(..whole);
            events.send(json!({ "type": "chunk", "text": text })).map_err(|e| e.to_string())?;
        }
    }
    if !pending.is_empty() {
        let text = String::from_utf8_lossy(&pending).into_owned();
        events.send(json!({ "type": "chunk", "text": text })).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Length of the prefix that does not end in the middle of a character.
fn complete_utf8(bytes: &[u8]) -> usize {
    match std::str::from_utf8(bytes) {
        Ok(_) => bytes.len(),
        Err(e) if e.error_len().is_none() => e.valid_up_to(),
        Err(_) => bytes.len(),
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn holds_back_half_a_character() {
        let bytes = "aş".as_bytes();
        assert_eq!(super::complete_utf8(&bytes[..2]), 1);
        assert_eq!(super::complete_utf8(bytes), 3);
    }
}
