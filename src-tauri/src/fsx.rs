//! Crash-safe file writing and tolerant JSON reading.
use crate::js;
use serde_json::Value;
use std::fs;
use std::path::Path;
use std::time::Duration;

pub fn write_atomic(path: &Path, content: &[u8]) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("Failed to create folder {}: {e}", dir.display()))?;
    }
    let mut temp = path.as_os_str().to_owned();
    temp.push(format!(".{}.{}.tmp", js::now_millis(), &js::gen_id("w")[2..9]));
    let temp = std::path::PathBuf::from(temp);
    fs::write(&temp, content).map_err(|e| format!("Failed to write {}: {e}", path.display()))?;
    let mut delay = 20;
    for attempt in 0..5 {
        match fs::rename(&temp, path) {
            Ok(()) => return Ok(()),
            // Antivirus or indexers can hold the target briefly on Windows.
            Err(_) if attempt < 4 => {
                std::thread::sleep(Duration::from_millis(delay));
                delay *= 2;
            }
            Err(e) => {
                let _ = fs::remove_file(&temp);
                return Err(format!("Failed to atomically write file {}: {e}", path.display()));
            }
        }
    }
    unreachable!()
}

pub fn write_json(path: &Path, data: &Value) -> Result<(), String> {
    let mut text = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
    text.push('\n');
    write_atomic(path, text.as_bytes())
}

pub fn read_json(path: &Path) -> Result<Value, String> {
    let text = fs::read_to_string(path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            format!("File not found: {}", path.display())
        } else {
            format!("Failed to read file {}: {e}", path.display())
        }
    })?;
    serde_json::from_str(text.trim_start_matches('\u{feff}'))
        .map_err(|_| format!("Malformed or corrupted JSON in file: {}", path.display()))
}

/// The array stored in a JSON file, or empty when the file is missing, broken or not an array.
pub fn read_array(path: &Path) -> Vec<Value> {
    match read_json(path) {
        Ok(Value::Array(a)) => a,
        _ => vec![],
    }
}

pub fn read_ids(path: &Path) -> Vec<String> {
    read_array(path).into_iter().filter_map(|v| v.as_str().map(String::from)).collect()
}

pub fn write_ids(path: &Path, ids: &[String]) -> Result<(), String> {
    write_json(path, &Value::from(ids.to_vec()))
}

pub fn remove_if_exists(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("Failed to delete {}: {e}", path.display())),
    }
}

/// Removes `.tmp` files left behind by an interrupted write.
pub fn cleanup_temp_files(dir: &Path) {
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        match entry.file_type() {
            Ok(t) if t.is_dir() => cleanup_temp_files(&path),
            Ok(t) if t.is_file() && entry.file_name().to_string_lossy().ends_with(".tmp") => {
                let _ = fs::remove_file(path);
            }
            _ => {}
        }
    }
}

pub fn copy_dir(from: &Path, to: &Path) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(from).map_err(|e| e.to_string())?.flatten() {
        let target = to.join(entry.file_name());
        if entry.path().is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), target).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
