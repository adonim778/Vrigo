//! File and folder names. The legacy ones are what earlier builds wrote to disk; they are listed here,
//! and only here on the Rust side, so existing books, settings and preferences still open.
pub const PROJECT_MANIFEST: &str = "vrigo.json";
pub const LEGACY_MANIFESTS: [&str; 3] = ["prigo.json", "yazador.json", "novelia.json"];
pub const BOOKS_DIR: &str = "VRIGO";
pub const LEGACY_BOOKS_DIR: &str = "PRIGO";
pub const APP_DATA_DIR: &str = "Vrigo";
pub const LEGACY_APP_DATA_DIRS: [&str; 3] = ["Prigo", "Yazador", "Novelia"];
pub const LEGACY_STORAGE_PREFIXES: [&str; 2] = ["prigo_", "yazador_"];
pub const LEGACY_INSTALL_NAME: &str = "Prigo";
pub const LEGACY_APP_ID: &str = "com.prigo.app";
