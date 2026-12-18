//! One-time import of what the earlier desktop shell kept in browser storage (writing logs, map layouts,
//! preferences). Its LevelDB is read from a temporary copy; the original is never modified.
use crate::{fsx, names};
use rusty_leveldb::{LdbIterator, Options, DB};
use std::collections::BTreeMap;
use std::path::Path;

/// Chromium stores keys and values with a one-byte encoding marker: 0 = UTF-16LE, 1 = Latin-1.
fn decode(bytes: &[u8]) -> Option<String> {
    let (marker, rest) = bytes.split_first()?;
    match marker {
        0 => {
            let units: Vec<u16> = rest.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
            Some(String::from_utf16_lossy(&units))
        }
        1 => Some(rest.iter().map(|b| *b as char).collect()),
        _ => None,
    }
}

fn current_name(key: &str) -> Option<String> {
    if key.starts_with("vrigo_") {
        return Some(key.into());
    }
    names::LEGACY_STORAGE_PREFIXES.iter().find_map(|p| key.strip_prefix(p).map(|rest| format!("vrigo_{rest}")))
}

fn read_store(source: &Path) -> Option<BTreeMap<String, String>> {
    let copy = std::env::temp_dir().join(format!("vrigo-import-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&copy);
    std::fs::create_dir_all(&copy).ok()?;
    for entry in std::fs::read_dir(source).ok()?.flatten() {
        if entry.file_name() != "LOCK" {
            let _ = std::fs::copy(entry.path(), copy.join(entry.file_name()));
        }
    }
    let result = (|| {
        let options = Options { create_if_missing: false, ..Options::default() };
        let mut db = DB::open(&copy, options).ok()?;
        let mut found = BTreeMap::new();
        let mut iterator = db.new_iter().ok()?;
        // Older-prefixed keys are read first so that a current `vrigo_` value wins.
        let mut current = vec![];
        while let Some((key, value)) = iterator.next() {
            // Page keys look like `_<origin>\0<marker><name>`.
            if key.first() != Some(&b'_') {
                continue;
            }
            let Some(split) = key.iter().position(|b| *b == 0) else { continue };
            let (Some(name), Some(text)) = (decode(&key[split + 1..]), decode(&value)) else { continue };
            let Some(renamed) = current_name(&name) else { continue };
            if name.starts_with("vrigo_") {
                current.push((renamed, text));
            } else {
                found.insert(renamed, text);
            }
        }
        found.extend(current);
        Some(found)
    })();
    let _ = std::fs::remove_dir_all(&copy);
    result
}

/// A script that seeds the new webview's storage once. Cached beside the settings.
pub fn import_script(user_data: &Path) -> Option<String> {
    let cache = user_data.join("webdata-import.json");
    if !cache.exists() {
        let source = user_data.join("Local Storage").join("leveldb");
        if !source.is_dir() {
            return None;
        }
        let found = read_store(&source)?;
        fsx::write_json(&cache, &serde_json::to_value(found).ok()?).ok()?;
    }
    let entries = fsx::read_json(&cache).ok()?;
    if entries.as_object().is_none_or(|m| m.is_empty()) {
        return None;
    }
    Some(format!(
        "(() => {{ try {{ if (localStorage.getItem('vrigo_webdata_imported')) return; \
         for (const [k, v] of Object.entries({entries})) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); \
         localStorage.setItem('vrigo_webdata_imported', '1') }} catch (e) {{ console.warn('webdata import failed', e) }} }})()"
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_both_encodings_and_renames_old_prefixes() {
        assert_eq!(decode(&[1, b'o', b'k']).as_deref(), Some("ok"));
        assert_eq!(decode(&[0, 0x5f, 0x01]).as_deref(), Some("ş"));
        assert_eq!(current_name("prigo_theme").as_deref(), Some("vrigo_theme"));
        assert_eq!(current_name("unrelated"), None);
    }
}
