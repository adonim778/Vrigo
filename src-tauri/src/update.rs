//! Detecting an earlier installation and upgrading its data with a safety copy.
use crate::{env, fsx, history, js, manifest, migrate, names, project, settings, storage};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static DETECTION: Mutex<Option<Value>> = Mutex::new(None);

pub fn current_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Value of `name` under a registry key, via `reg query`.
#[cfg(windows)]
fn registry(key: &str) -> Option<String> {
    use std::os::windows::process::CommandExt;
    let out = std::process::Command::new("reg")
        .args(["query", key])
        .creation_flags(0x0800_0000) // no console window
        .output()
        .ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

#[cfg(not(windows))]
fn registry(_key: &str) -> Option<String> {
    None
}

fn registry_value(output: &str, name: &str) -> Option<String> {
    output.lines().map(str::trim).find_map(|line| {
        let mut parts = line.splitn(3, "    ").map(str::trim);
        let key = parts.next()?;
        let _type = parts.next()?;
        let value = parts.next()?;
        (key.eq_ignore_ascii_case(name) && !value.is_empty()).then(|| value.to_string())
    })
}

fn installed_from_system() -> (bool, Option<String>, Option<String>) {
    let (mut installed, mut version, mut location) = (false, None, None);
    let uninstall = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\";
    let ids = ["Vrigo", names::LEGACY_APP_ID, names::LEGACY_INSTALL_NAME];
    let mut keys: Vec<String> = ids.iter().flat_map(|id| [format!(r"HKCU\{uninstall}{id}"), format!(r"HKLM\{uninstall}{id}")]).collect();
    for name in ["Vrigo", names::LEGACY_INSTALL_NAME] {
        keys.push(format!(r"HKCU\Software\{name}"));
        keys.push(format!(r"HKLM\Software\{name}"));
    }
    for key in keys {
        if let Some(out) = registry(&key) {
            installed = true;
            version = version.or_else(|| registry_value(&out, "DisplayVersion").or_else(|| registry_value(&out, "Version")));
            location = location.or_else(|| registry_value(&out, "InstallLocation").or_else(|| registry_value(&out, "InstallPath")));
        }
    }
    let product = ["Vrigo", names::LEGACY_INSTALL_NAME];
    let roots = [
        std::env::var_os("LOCALAPPDATA").map(|v| PathBuf::from(v).join("Programs")),
        std::env::var_os("ProgramFiles").map(PathBuf::from),
        std::env::var_os("ProgramFiles(x86)").map(PathBuf::from),
    ];
    for root in roots.into_iter().flatten() {
        for name in product {
            let dir = root.join(name);
            if product.iter().any(|n| dir.join(format!("{n}.exe")).exists()) {
                installed = true;
                location = location.or_else(|| Some(dir.to_string_lossy().into_owned()));
            }
        }
    }
    (installed, version, location)
}

pub fn detect() -> Value {
    if let Some(cached) = DETECTION.lock().unwrap().clone() {
        return cached;
    }
    let (mut installed, mut version, location) = installed_from_system();
    let user_data = &env::get().user_data;
    let has_user_data = user_data.join("settings.json").exists();
    let last = fsx::read_json(&user_data.join("settings.json")).ok().map(|s| js::s(&s, "lastAppVersion").to_string());
    if version.is_none() {
        if let Some(v) = last.filter(|v| !v.is_empty()) {
            version = Some(v);
            installed = true;
        } else if has_user_data {
            version = Some("0.9.0".into());
            installed = true;
        }
    }

    let books = storage::books_dir();
    let mut projects: Vec<Value> = vec![];
    let mut seen: Vec<PathBuf> = vec![];
    let describe = |dir: &Path, id: &str, title: &str, author: &str, archived: bool| {
        let meta = manifest::find(dir).and_then(|m| fsx::read_json(&m).ok()).unwrap_or(Value::Null);
        let fallback = dir.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let pick = |given: &str, key: &str, other: &str| {
            [given, js::s(&meta, key)].into_iter().find(|v| !v.is_empty()).unwrap_or(other).to_string()
        };
        json!({
            "id": pick(id, "id", &fallback), "title": pick(title, "title", &fallback),
            "author": pick(author, "author", "Anonymous"), "path": dir.to_string_lossy(),
            "schemaVersion": meta["schemaVersion"].as_u64().unwrap_or(2),
            "needsMigration": migrate::is_needed(dir),
            "isArchived": archived || js::truthy(&meta["isArchived"])
        })
    };
    for book in js::arr(&settings::get(), "recentProjects") {
        let dir = PathBuf::from(js::s(&book, "path"));
        if dir.exists() && !seen.contains(&dir) {
            projects.push(describe(&dir, js::s(&book, "id"), js::s(&book, "title"), js::s(&book, "author"), js::truthy(&book["isArchived"])));
            seen.push(dir);
        }
    }
    for (name, is_dir) in project::entries(&books) {
        let dir = books.join(name);
        if is_dir && !seen.contains(&dir) && manifest::find(&dir).is_some() {
            projects.push(describe(&dir, "", "", "", false));
            seen.push(dir);
        }
    }

    let needs = projects.iter().any(|p| js::truthy(&p["needsMigration"]));
    let different = version.as_deref().is_some_and(|v| v != current_version());
    let result = json!({
        "isInstalled": installed, "installedVersion": version, "installedPath": location,
        "currentVersion": current_version(), "isUpdate": (installed || has_user_data) && (different || needs),
        "hasUserData": has_user_data, "userDataPath": user_data.to_string_lossy(),
        "booksDirectory": books.to_string_lossy(), "detectedProjectsCount": projects.len(), "projects": projects
    });
    *DETECTION.lock().unwrap() = Some(result.clone());
    result
}

fn system_backups() -> PathBuf {
    env::get().user_data.join("system_backups")
}

fn system_backup(label: &str) -> Result<PathBuf, String> {
    let dir = system_backups();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let target = dir.join(format!("vrigo_backup_{label}_{}.zip", js::now().replace([':', '.'], "-")));
    let file = fs::File::create(&target).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipWriter::new(file);
    let user_data = &env::get().user_data;
    for (name, is_dir) in project::entries(user_data) {
        // Only the top-level data files; a file held open by the webview is skipped.
        if !is_dir {
            let _ = history::zip_file(&mut zip, &user_data.join(&name), &format!("userData/{name}"));
        }
    }
    for book in js::arr(&detect(), "projects") {
        let dir = PathBuf::from(js::s(&book, "path"));
        let id = js::s(&book, "id").replace(['/', '\\', ':'], "_");
        if let Some(meta) = manifest::find(&dir) {
            let name = meta.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            history::zip_file(&mut zip, &meta, &format!("projects/{id}/{name}"))?;
        }
        let relations = dir.join("characters").join("relationships.json");
        if relations.exists() {
            history::zip_file(&mut zip, &relations, &format!("projects/{id}/characters/relationships.json"))?;
        }
    }
    zip.finish().map_err(|e| e.to_string())?;
    Ok(target)
}

/// Puts the settings files from a system backup back. Only backups Vrigo made are accepted.
pub fn restore_system_backup(path: &str) -> Result<bool, String> {
    let archive = storage::absolute(path);
    if !archive.exists() {
        return Err(format!("Backup file not found at {path}"));
    }
    if !archive.starts_with(system_backups()) {
        return Err("Only Vrigo's own system backups can be restored.".into());
    }
    let staging = system_backups().join(format!("restore_{}", js::now_millis()));
    let result = history::unzip(&archive, &staging).and_then(|()| {
        let source = staging.join("userData");
        for (name, is_dir) in project::entries(&source) {
            if !is_dir {
                fs::copy(source.join(&name), env::get().user_data.join(&name)).map_err(|e| e.to_string())?;
            }
        }
        Ok(true)
    });
    let _ = fs::remove_dir_all(staging);
    result
}

pub fn perform() -> Result<Value, String> {
    let mut logs: Vec<String> = vec![];
    let mut log = |message: String| logs.push(format!("[{}] {message}", js::now()));
    let detection = detect();
    let version = current_version();
    log(format!("Update process initiated. Current version: {version}, Previous installed: {}", detection["installedVersion"]));

    let backup = system_backup("auto_update")
        .map_err(|e| format!("Update aborted to protect user data: could not create safety backup ({e})"))?;
    let backup = backup.to_string_lossy().into_owned();
    log(format!("Full safety backup created successfully at: {backup}"));

    let mut migrated = vec![];
    let outcome: Result<(), String> = (|| {
        for book in js::arr(&detection, "projects") {
            let result = migrate::migrate_project(Path::new(js::s(&book, "path")));
            let ok = js::truthy(&result["success"]);
            let error = js::s(&result, "error").to_string();
            migrated.push(result);
            if !ok {
                return Err(format!("Migration failed for project \"{}\": {error}", js::s(&book, "title")));
            }
        }
        settings::update(|s| {
            s["lastAppVersion"] = version.into();
            for book in s["recentProjects"].as_array_mut().into_iter().flatten() {
                js::default_to(book, "isArchived", false.into());
                js::default_to(book, "archivedAt", Value::Null);
            }
            Ok(())
        })?;
        if js::s(&settings::get(), "lastAppVersion") != version {
            return Err("Verification failed: settings version mismatch".into());
        }
        Ok(())
    })();

    let mut result = json!({
        "success": outcome.is_ok(), "previousVersion": detection["installedVersion"], "currentVersion": version,
        "backupPath": backup, "migratedProjects": migrated, "settingsPreserved": true
    });
    if let Err(e) = outcome {
        let restored = restore_system_backup(&backup).is_ok();
        log(format!("ERROR DURING UPDATE: {e}"));
        result["settingsPreserved"] = restored.into();
        result["error"] = format!("Update failed: {e}. System rollback: {}", if restored { "Success" } else { "Failed" }).into();
    }
    *DETECTION.lock().unwrap() = None;
    result["logs"] = json!(logs);
    Ok(result)
}

#[cfg(test)]
mod tests {
    #[test]
    fn reads_registry_output() {
        let out = "HKEY_CURRENT_USER\\Software\\Vrigo\r\n    Version    REG_SZ    1.1.0\r\n";
        assert_eq!(super::registry_value(out, "Version").as_deref(), Some("1.1.0"));
    }
}
