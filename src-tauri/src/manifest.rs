//! The book manifest: `vrigo.json`, or the name an earlier build gave it.
use crate::{fsx, names};
use serde_json::Value;
use std::path::{Path, PathBuf};

fn manifest_names() -> impl Iterator<Item = &'static str> {
    std::iter::once(names::PROJECT_MANIFEST).chain(names::LEGACY_MANIFESTS)
}

pub fn find(dir: &Path) -> Option<PathBuf> {
    manifest_names().map(|n| dir.join(n)).find(|p| p.exists())
}

pub fn path_for(dir: &Path) -> PathBuf {
    find(dir).unwrap_or_else(|| dir.join(names::PROJECT_MANIFEST))
}

pub fn read(dir: &Path) -> Result<Value, String> {
    let path = path_for(dir);
    if !path.exists() {
        return Err(format!("Project metadata not found at {}", path.display()));
    }
    fsx::read_json(&path)
}

/// Writes the manifest and keeps other copies already on disk identical. Never creates extra files.
pub fn write(dir: &Path, metadata: &Value) -> Result<(), String> {
    let primary = path_for(dir);
    fsx::write_json(&primary, metadata)?;
    for name in manifest_names() {
        let copy = dir.join(name);
        if copy != primary && copy.exists() {
            let _ = fsx::write_json(&copy, metadata);
        }
    }
    Ok(())
}
