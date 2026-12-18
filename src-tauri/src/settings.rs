//! `settings.json`: preferences, the library list and bookshelves. Fields Rust does not know are kept.
use crate::{env, fsx, js, manifest, storage};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const DEFAULT_BOOKSHELF: &str = "default";
const LANGUAGES: [&str; 8] = ["tr", "en", "es", "fr", "de", "pt", "ru", "ar"];
const THEMES: &str = include_str!("../../src/shared/themes.ts");

/// Serialises read-modify-write cycles on the settings file.
static LOCK: Mutex<()> = Mutex::new(());

fn lock() -> std::sync::MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn path() -> PathBuf {
    env::get().user_data.join("settings.json")
}

/// (id, window background) pairs, read from the single theme registry shared with the interface.
pub fn themes() -> Vec<(String, String)> {
    let re = regex::Regex::new(r"id: '([a-z]+)', mode:.*windowBg: '(#[0-9a-fA-F]{6})'").unwrap();
    THEMES.lines().filter_map(|l| re.captures(l).map(|c| (c[1].to_string(), c[2].to_string()))).collect()
}

pub fn normalize_theme(value: &Value) -> String {
    let Some(v) = value.as_str() else { return "dark".into() };
    if v == "system" || themes().iter().any(|(id, _)| id == v) {
        return v.into();
    }
    match v {
        "light" => "porcelain",
        "parchment" => "ivory",
        "nordic" => "sapphire",
        _ => "dark",
    }
    .into()
}

fn default_language() -> &'static str {
    match sys_locale::get_locale() {
        Some(l) if l.to_lowercase().starts_with("tr") => "tr",
        _ => "en",
    }
}

pub fn defaults() -> Value {
    json!({
        "recentProjects": [],
        "theme": "dark",
        "language": default_language(),
        "editorPreferences": {
            "fontFamily": "serif", "fontSize": 16, "lineHeight": 1.7, "paragraphSpacing": 1.7,
            "textAlign": "left", "focusDimming": true
        },
        "ai": {
            "enabled": true, "provider": "ollama", "model": "qwen3.5:9b", "apiKey": "",
            "endpoint": "http://localhost:11434", "thinkingEnabled": true, "thinkingLevel": "medium",
            "thinkingBudget": 4096,
            "permissions": { "allowDocumentEdit": true, "allowAppControl": true },
            "characterHighlight": true, "aiWarningsEnabled": true, "warningSound": true,
            "consistencyWarnings": true, "writingMode": "standard", "maxContextTokens": 8192
        },
        "backupPreferences": { "maxBackups": 10 },
        "tutorialCompleted": false,
        "animationsEnabled": true,
        "shortcuts": { "toggleAiPanel": "Ctrl+J", "toggleSidebar": "Ctrl+\\", "focusMode": "F11", "quickFix": "Ctrl+Shift+D" },
        "writingMacros": [
            { "id": "macro_dialogue_quote", "name": "Konuşma (Tırnak)", "shortcut": "Ctrl+\"", "template": "“|”",
              "description": "Tırnak içi diyalog ekler ve imleci ortaya yerleştirir" },
            { "id": "macro_dialogue_dash", "name": "Konuşma (Uzun Çizgi)", "shortcut": "Ctrl+-", "template": "— “|”",
              "description": "Uzun çizgi ve tırnaklı diyalog şablonu" },
            { "id": "macro_brackets", "name": "Köşeli Parantez", "shortcut": "Alt+[", "template": "[|]",
              "description": "Yazar notu köşeli parantezi" }
        ],
        "authorName": "",
        "libraryFolders": [],
        "libraryBookOrder": [],
        "bookshelves": [ { "id": DEFAULT_BOOKSHELF, "name": "My Bookshelf", "isDefault": true, "createdAt": "" } ],
        "activeBookshelfId": DEFAULT_BOOKSHELF
    })
}

/// Guarantees the default shelf exists, drops malformed entries and repeated ids.
fn normalize_shelves(shelves: &Value, books_directory: &str) -> Vec<Value> {
    let mut list: Vec<Value> = shelves
        .as_array()
        .map(|a| a.iter().filter(|b| !js::s(b, "id").is_empty() && !js::s(b, "name").is_empty()).cloned().collect())
        .unwrap_or_default();
    if !list.iter().any(|b| js::s(b, "id") == DEFAULT_BOOKSHELF) {
        let name = Path::new(books_directory).file_name().map(|n| n.to_string_lossy().into_owned());
        list.insert(0, json!({
            "id": DEFAULT_BOOKSHELF,
            "name": name.unwrap_or_else(|| "My Bookshelf".into()),
            "isDefault": true,
            "createdAt": ""
        }));
    }
    let mut seen = std::collections::HashSet::new();
    list.retain(|b| seen.insert(js::s(b, "id").to_string()));
    list
}

/// The deepest custom shelf containing the book wins; otherwise the default shelf.
pub fn shelf_for_path(project_path: &str, shelves: &[Value]) -> String {
    let target = project_path.to_lowercase();
    if target.is_empty() {
        return DEFAULT_BOOKSHELF.into();
    }
    let mut best: Option<(String, usize)> = None;
    for shelf in shelves {
        let shelf_path = js::s(shelf, "path").to_lowercase();
        let shelf_path = shelf_path.trim_end_matches(['\\', '/']);
        let id = js::s(shelf, "id");
        if shelf_path.is_empty() || id == DEFAULT_BOOKSHELF {
            continue;
        }
        let inside = target == shelf_path || target.starts_with(&format!("{shelf_path}{}", std::path::MAIN_SEPARATOR));
        let depth = shelf_path.split(['\\', '/']).count();
        if inside && best.as_ref().map(|(_, d)| depth > *d).unwrap_or(true) {
            best = Some((id.to_string(), depth));
        }
    }
    best.map(|(id, _)| id).unwrap_or_else(|| DEFAULT_BOOKSHELF.into())
}

fn load() -> Value {
    let file = path();
    let Ok(data @ Value::Object(_)) = fsx::read_json(&file) else { return defaults() };
    let defaults = defaults();
    let folders = js::arr(&data, "libraryFolders");
    let shelves = normalize_shelves(&data["bookshelves"], js::s(&data, "booksDirectory"));

    let raw = js::arr(&data, "recentProjects");
    let mut projects = vec![];
    for p in &raw {
        let book_path = js::s(p, "path");
        if book_path.is_empty() || !Path::new(book_path).exists() {
            continue;
        }
        let mut entry = p.clone();
        let folder_id = js::s(&entry, "folderId").to_string();
        if !folder_id.is_empty() && !folders.iter().any(|f| js::s(f, "id") == folder_id) {
            entry["folderId"] = Value::Null;
        }
        if js::s(&entry, "bookshelfId").is_empty() {
            entry["bookshelfId"] = shelf_for_path(book_path, &shelves).into();
        }
        if js::s(&entry, "title").is_empty() || !js::truthy(&entry["cover"]) {
            if let Some(meta) = manifest::find(Path::new(book_path)).and_then(|m| fsx::read_json(&m).ok()) {
                for key in ["cover", "title", "author"] {
                    if js::truthy(&meta[key]) {
                        entry[key] = meta[key].clone();
                    }
                }
                for key in ["customCoverImage", "isArchived", "archivedAt"] {
                    if let Some(v) = meta.get(key) {
                        entry[key] = v.clone();
                    }
                }
                if meta["totalWordCount"].is_number() {
                    entry["totalWordCount"] = meta["totalWordCount"].clone();
                }
            }
        }
        projects.push(entry);
    }
    // Books whose folder is gone are dropped from the list on disk as well.
    if projects.len() != raw.len() {
        let mut cleaned = js::merged(&defaults, &data);
        cleaned["recentProjects"] = Value::Array(projects.clone());
        let _ = fsx::write_json(&file, &cleaned);
    }

    let mut out = data.clone();
    out["recentProjects"] = Value::Array(projects);
    out["theme"] = normalize_theme(&data["theme"]).into();
    if !LANGUAGES.contains(&js::s(&data, "language")) {
        out["language"] = defaults["language"].clone();
    }
    out["editorPreferences"] = js::merged(&defaults["editorPreferences"], &data["editorPreferences"]);
    let spacing = data["editorPreferences"]["paragraphSpacing"].as_f64().unwrap_or(0.0);
    if spacing == 0.0 || spacing == 1.25 {
        out["editorPreferences"]["paragraphSpacing"] = defaults["editorPreferences"]["paragraphSpacing"].clone();
    }
    for key in ["ai", "backupPreferences", "shortcuts"] {
        out[key] = js::merged(&defaults[key], &data[key]);
    }
    for key in ["tutorialCompleted", "animationsEnabled"] {
        if !data[key].is_boolean() {
            out[key] = defaults[key].clone();
        }
    }
    if js::arr(&data, "writingMacros").is_empty() {
        out["writingMacros"] = defaults["writingMacros"].clone();
    }
    out["authorName"] = js::s(&data, "authorName").into();
    out["libraryFolders"] = Value::Array(folders);
    js::ensure_array(&mut out, "libraryBookOrder");
    let active = js::s(&data, "activeBookshelfId");
    let known = shelves.iter().any(|b| js::s(b, "id") == active);
    out["activeBookshelfId"] = if known { active } else { DEFAULT_BOOKSHELF }.into();
    out["bookshelves"] = Value::Array(shelves);
    out
}

pub fn get() -> Value {
    let _guard = lock();
    load()
}

pub fn save(settings: &Value) -> Result<(), String> {
    let _guard = lock();
    fsx::write_json(&path(), settings)
}

/// Loads, changes and saves the settings as one step.
pub fn update<T>(change: impl FnOnce(&mut Value) -> Result<T, String>) -> Result<T, String> {
    let _guard = lock();
    let mut settings = load();
    let result = change(&mut settings)?;
    fsx::write_json(&path(), &settings)?;
    Ok(result)
}

fn projects_mut(settings: &mut Value) -> &mut Vec<Value> {
    js::ensure_array(settings, "recentProjects");
    settings["recentProjects"].as_array_mut().expect("array")
}

/// Puts the book at the top of the library. There is deliberately no size cap: this list is the library.
pub fn add_recent(mut project: Value) -> Result<Value, String> {
    project["lastOpenedAt"] = js::now().into();
    update(|settings| {
        let list = projects_mut(settings);
        let found = list.iter().position(|p| p["path"] == project["path"] || p["id"] == project["id"]);
        if let Some(index) = found {
            let existing = list.remove(index);
            if !js::truthy(&project["cover"]) && js::truthy(&existing["cover"]) {
                project["cover"] = existing["cover"].clone();
            }
            // Keep everything the caller did not supply (folder, shelf, order, word count, ...).
            project = js::merged(&existing, &project);
        }
        list.insert(0, project.clone());
        Ok(Value::Array(list.clone()))
    })
}

/// Applies `change` to the library entry for `project_path`, if there is one, and returns the library.
pub fn patch_recent(project_path: &str, change: impl FnOnce(&mut Value)) -> Result<Value, String> {
    let _guard = lock();
    let mut settings = load();
    let list = projects_mut(&mut settings);
    if let Some(entry) = list.iter_mut().find(|p| js::s(p, "path") == project_path) {
        change(entry);
        fsx::write_json(&path(), &settings)?;
    }
    Ok(settings["recentProjects"].clone())
}

pub fn update_recent_session(project_path: &str, session: &Value) -> Result<Value, String> {
    patch_recent(project_path, |entry| {
        if let Value::Object(fields) = session {
            for (k, v) in fields.iter().filter(|(_, v)| !v.is_null()) {
                entry[k.as_str()] = v.clone();
            }
        }
        entry["lastOpenedAt"] = js::now().into();
    })
}

pub fn remove_recent(project_path: &str) -> Result<Value, String> {
    update(|settings| {
        let list = projects_mut(settings);
        list.retain(|p| js::s(p, "path") != project_path);
        Ok(Value::Array(list.clone()))
    })
}

/// `settings[key] = { ...settings[key], ...patch }`, returning the merged section.
pub fn merge_section(key: &str, patch: &Value) -> Result<Value, String> {
    update(|settings| {
        settings[key] = js::merged(&settings[key], patch);
        Ok(settings[key].clone())
    })
}

pub fn set_field(key: &str, value: Value) -> Result<(), String> {
    update(|settings| {
        if value.is_null() {
            if let Some(map) = settings.as_object_mut() {
                map.shift_remove(key);
            }
        } else {
            settings[key] = value;
        }
        Ok(())
    })
}

pub fn active_shelf() -> (Value, PathBuf) {
    let settings = get();
    let shelves = js::arr(&settings, "bookshelves");
    let active = js::s(&settings, "activeBookshelfId");
    let shelf = shelves
        .iter()
        .find(|b| js::s(b, "id") == active)
        .or(shelves.first())
        .cloned()
        .unwrap_or_else(|| defaults()["bookshelves"][0].clone());
    let own = js::s(&shelf, "path");
    let books = js::s(&settings, "booksDirectory");
    let resolved = if !own.is_empty() && !js::truthy(&shelf["isDefault"]) {
        storage::absolute(own)
    } else if !books.is_empty() {
        storage::absolute(books)
    } else {
        storage::default_books_dir()
    };
    (shelf, resolved)
}

pub fn set_active_shelf(id: &str) -> Result<(), String> {
    update(|settings| {
        if !js::arr(settings, "bookshelves").iter().any(|b| js::s(b, "id") == id) {
            return Err(format!("Unknown bookshelf: {id}"));
        }
        settings["activeBookshelfId"] = id.into();
        Ok(())
    })
}

pub fn add_shelf(name: &str, shelf_path: &str) -> Result<(), String> {
    if shelf_path.trim().is_empty() {
        return Err("Bookshelf path is required".into());
    }
    let folder = storage::absolute(shelf_path.trim());
    if !folder.exists() {
        return Err("Bookshelf folder does not exist on disk".into());
    }
    update(|settings| {
        let mut shelves = js::arr(settings, "bookshelves");
        if shelves.iter().any(|b| !js::s(b, "path").is_empty() && storage::absolute(js::s(b, "path")) == folder) {
            return Err("This folder is already a bookshelf".into());
        }
        let trimmed = name.trim();
        let fallback = folder.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let id = format!("shelf_{}_{}", js::now_millis(), &js::gen_id("x")[2..7]);
        shelves.push(json!({
            "id": id,
            "name": if trimmed.is_empty() { fallback.as_str() } else { trimmed },
            "path": folder.to_string_lossy(),
            "createdAt": js::now()
        }));
        // Adopt books already living under the new shelf.
        for book in projects_mut(settings) {
            if shelf_for_path(js::s(book, "path"), &shelves) == id {
                book["bookshelfId"] = id.clone().into();
            }
        }
        settings["bookshelves"] = Value::Array(shelves);
        Ok(())
    })
}

pub fn remove_shelf(id: &str) -> Result<(), String> {
    if id == DEFAULT_BOOKSHELF {
        return Err("The default bookshelf cannot be removed".into());
    }
    update(|settings| {
        let mut shelves = js::arr(settings, "bookshelves");
        if !shelves.iter().any(|b| js::s(b, "id") == id) {
            return Err(format!("Unknown bookshelf: {id}"));
        }
        shelves.retain(|b| js::s(b, "id") != id);
        settings["bookshelves"] = Value::Array(shelves);
        // The books return to the default shelf; files on disk are untouched.
        for book in projects_mut(settings) {
            if js::s(book, "bookshelfId") == id {
                book["bookshelfId"] = DEFAULT_BOOKSHELF.into();
            }
        }
        if js::s(settings, "activeBookshelfId") == id {
            settings["activeBookshelfId"] = DEFAULT_BOOKSHELF.into();
        }
        Ok(())
    })
}

/// Adds books discovered on disk, without trimming the library or bumping last-opened times.
pub fn upsert_library(found: Vec<Value>) -> Result<(), String> {
    update(|settings| {
        let list = projects_mut(settings);
        for candidate in found {
            if let Some(existing) = list.iter_mut().find(|p| p["path"] == candidate["path"]) {
                for key in ["title", "author", "bookshelfId", "id"] {
                    if !js::truthy(&existing[key]) && js::truthy(&candidate[key]) {
                        existing[key] = candidate[key].clone();
                    }
                }
                continue;
            }
            let mut entry = candidate.clone();
            entry["lastOpenedAt"] = "1970-01-01T00:00:00.000Z".into();
            js::default_to(&mut entry, "bookshelfId", DEFAULT_BOOKSHELF.into());
            list.push(entry);
        }
        Ok(())
    })
}
