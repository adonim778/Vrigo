//! The books folder.
use crate::{env, fsx, js, manifest, names};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static CUSTOM_BOOKS_DIR: Mutex<Option<PathBuf>> = Mutex::new(None);

/// Books created by an earlier build stay where they are.
pub fn default_books_dir_in(documents: &Path) -> PathBuf {
    let current = documents.join(names::BOOKS_DIR);
    let legacy = documents.join(names::LEGACY_BOOKS_DIR);
    if !current.exists() && legacy.exists() { legacy } else { current }
}

pub fn default_books_dir() -> PathBuf {
    default_books_dir_in(&env::get().documents)
}

pub fn books_dir() -> PathBuf {
    CUSTOM_BOOKS_DIR.lock().unwrap().clone().unwrap_or_else(default_books_dir)
}

pub fn ensure_dir(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| format!("Failed to create folder {}: {e}", dir.display()))
}

pub fn set_books_dir(custom: Option<&str>) -> Result<PathBuf, String> {
    let chosen = custom.map(str::trim).filter(|c| !c.is_empty()).map(absolute);
    let dir = chosen.clone().unwrap_or_else(default_books_dir);
    ensure_dir(&dir)?;
    *CUSTOM_BOOKS_DIR.lock().unwrap() = chosen;
    Ok(dir)
}

pub fn absolute(path: &str) -> PathBuf {
    std::path::absolute(path).unwrap_or_else(|_| PathBuf::from(path))
}

const RESERVED: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9", "LPT1",
    "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// A book title made safe to use as a Windows folder name.
pub fn folder_name(title: &str) -> String {
    let cleaned: String = title.chars().filter(|c| !"<>:\"/\\|?*".contains(*c) && *c >= ' ').collect();
    let mut name = cleaned.trim().trim_end_matches(['.', ' ']).to_string();
    if name.is_empty() {
        return "Yeni Kitap".into();
    }
    if RESERVED.contains(&name.to_uppercase().as_str()) {
        name.push_str("_Kitap");
    }
    if name.chars().count() > 120 {
        name = js::clip(&name, 120).trim().trim_end_matches(['.', ' ']).to_string();
    }
    if name.is_empty() { "Yeni Kitap".into() } else { name }
}

/// Creates `Title`, `Title (2)`, ... without ever reusing an existing folder.
pub fn create_unique_dir(parent: &Path, title: &str) -> Result<PathBuf, String> {
    let base = folder_name(title);
    let mut candidate = parent.join(&base);
    let mut counter = 1;
    loop {
        match fs::create_dir(&candidate) {
            Ok(()) => return Ok(candidate),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                counter += 1;
                candidate = parent.join(format!("{base} ({counter})"));
            }
            Err(e) => return Err(format!("Failed to create book folder: {e}")),
        }
    }
}

/// Every immediate sub-folder that holds a book.
pub fn list_project_folders(dir: &Path) -> Vec<Value> {
    let Ok(entries) = fs::read_dir(dir) else { return vec![] };
    let mut found = vec![];
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let Some(meta_path) = manifest::find(&path) else { continue };
        let meta = fsx::read_json(&meta_path).unwrap_or(Value::Null);
        let folder = entry.file_name().to_string_lossy().into_owned();
        let title = js::s(&meta, "title");
        found.push(json!({
            "path": path.to_string_lossy(),
            "id": meta.get("id").and_then(Value::as_str).unwrap_or(&folder),
            "title": if title.is_empty() { folder.as_str() } else { title },
            "author": js::s(&meta, "author"),
        }));
    }
    found
}
