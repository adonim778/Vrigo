//! Where settings and books live. Set once at startup.
use crate::names;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[derive(Debug, Clone)]
pub struct Env {
    pub user_data: PathBuf,
    pub documents: PathBuf,
    pub downloads: PathBuf,
}

static ENV: OnceLock<Env> = OnceLock::new();

pub fn init(env: Env) {
    let _ = ENV.set(env);
}

pub fn get() -> &'static Env {
    ENV.get_or_init(|| {
        let base = std::env::temp_dir().join("vrigo-unset");
        Env { user_data: base.join("userData"), documents: base.join("Documents"), downloads: base.join("Downloads") }
    })
}

/// `Vrigo`, unless only an earlier build's folder has settings in it.
pub fn resolve_user_data(app_data: &Path) -> PathBuf {
    let current = app_data.join(names::APP_DATA_DIR);
    if current.join("settings.json").exists() {
        return current;
    }
    names::LEGACY_APP_DATA_DIRS
        .iter()
        .map(|n| app_data.join(n))
        .find(|d| d.join("settings.json").exists())
        .unwrap_or(current)
}
