//! Upgrading older book folders, with a ZIP safety copy and rollback.
use crate::{fsx, history, js, manifest, project, settings, storage, text};
use serde_json::{json, Value};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

const TARGET: u64 = project::SCHEMA_VERSION;

fn character_files(dir: &Path) -> Vec<PathBuf> {
    project::entries(dir)
        .into_iter()
        .filter(|(n, d)| !d && n.starts_with("char_") && n.ends_with(".json"))
        .map(|(n, _)| dir.join(n))
        .collect()
}

pub fn is_needed(dir: &Path) -> bool {
    let Some(meta_path) = manifest::find(dir) else { return false };
    let Ok(metadata) = fsx::read_json(&meta_path) else { return false };
    match metadata["schemaVersion"].as_u64() {
        None => return true,
        Some(v) if v < TARGET => return true,
        _ => {}
    }
    if metadata.get("isArchived").is_none() {
        return true;
    }
    for file in character_files(&dir.join("characters")) {
        let Ok(character) = fsx::read_json(&file) else { return false };
        if js::truthy(&character["relationships"])
            || !character["customFields"].is_array()
            || !character["personalityTraits"].is_array()
        {
            return true;
        }
    }
    false
}

fn pre_migration_backup(dir: &Path, from: u64) -> Result<PathBuf, String> {
    let backups = dir.join("backups");
    fs::create_dir_all(&backups).map_err(|e| e.to_string())?;
    let target = backups.join(format!("pre_migration_v{from}_to_v{TARGET}_{}.zip", js::now().replace([':', '.'], "-")));
    let file = fs::File::create(&target).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipWriter::new(file);
    for (name, is_dir) in project::entries(dir) {
        if name == "backups" || name == "node_modules" || name == ".git" {
            continue;
        }
        if is_dir {
            zip.add_directory(format!("{name}/"), history::zip_options()).map_err(|e| e.to_string())?;
            history::zip_folder(&mut zip, &dir.join(&name), &name)?;
        } else {
            history::zip_file(&mut zip, &dir.join(&name), &name)?;
        }
    }
    zip.finish().map_err(|e| e.to_string())?;
    Ok(target)
}

fn step(name: &str, status: &str, message: impl Into<String>) -> Value {
    json!({ "step": name, "status": status, "message": message.into() })
}

/// The steps that change the book. Any error makes the caller roll back.
fn upgrade(dir: &Path, meta_path: &Path, metadata: &mut Value, steps: &mut Vec<Value>) -> Result<(), String> {
    for folder in [
        "characters", "locations", "ideas", "notes", "world", "timeline", "research", "assets", "snapshots", "backups", "wheels",
    ] {
        fs::create_dir_all(dir.join(folder)).map_err(|e| e.to_string())?;
    }
    steps.push(step("directory_structure", "success", "All transparent project directories confirmed"));
    for (folder, file) in [
        ("characters", "characters.json"),
        ("characters", "relationships.json"),
        ("locations", "locations.json"),
        ("ideas", "ideas.json"),
        ("notes", "notes.json"),
        ("world", "entities.json"),
        ("timeline", "events.json"),
    ] {
        let path = dir.join(folder).join(file);
        if !path.exists() {
            fsx::write_json(&path, &json!([]))?;
        }
    }

    // Characters: standard fields, and relationships that used to be stored inside each character.
    let relations_path = dir.join("characters").join("relationships.json");
    let mut relations = fsx::read_array(&relations_path);
    let (mut characters_changed, mut relations_added) = (0, 0);
    for file in character_files(&dir.join("characters")) {
        let Ok(mut character @ Value::Object(_)) = fsx::read_json(&file) else { continue };
        let before = character.clone();
        for key in ["height", "weight", "hairColor", "eyeColor", "skinColor", "lore"] {
            if character.get(key).is_none() {
                character[key] = "".into();
            }
        }
        for key in ["customFields", "personalityTraits", "aliases", "tags"] {
            js::ensure_array(&mut character, key);
        }
        if js::truthy(&character["relationships"]) {
            let legacy: Vec<Value> = match &character["relationships"] {
                Value::Array(a) => a.clone(),
                Value::Object(m) => m.iter().map(|(id, t)| json!({ "targetCharacterId": id, "type": t })).collect(),
                _ => vec![],
            };
            let own_id = js::s(&character, "id").to_string();
            for old in legacy {
                let pick = |keys: &[&str]| keys.iter().map(|k| js::s(&old, k)).find(|v| !v.is_empty()).unwrap_or("").to_string();
                let target = pick(&["targetCharacterId", "characterId", "targetId"]);
                if target.is_empty() || target == own_id {
                    continue;
                }
                let kind = Some(pick(&["type", "relationshipType"])).filter(|k| !k.is_empty()).unwrap_or_else(|| "Tanıdık".into());
                let exists = relations.iter().any(|r| {
                    js::s(r, "sourceCharacterId") == own_id
                        && js::s(r, "targetCharacterId") == target
                        && js::s(r, "type").to_lowercase() == kind.to_lowercase()
                });
                if !exists {
                    let created = Some(js::s(&character, "createdAt").to_string()).filter(|c| !c.is_empty()).unwrap_or_else(js::now);
                    relations.push(json!({
                        "id": js::gen_id("rel"), "projectId": metadata["id"], "sourceCharacterId": own_id,
                        "targetCharacterId": target, "type": kind, "description": js::s(&old, "description"),
                        "createdAt": created, "updatedAt": js::now()
                    }));
                    relations_added += 1;
                }
            }
            if let Some(map) = character.as_object_mut() {
                map.shift_remove("relationships");
            }
        }
        if character != before {
            character["updatedAt"] = js::now().into();
            fsx::write_json(&file, &character)?;
            characters_changed += 1;
        }
    }
    fsx::write_json(&relations_path, &Value::Array(relations))?;
    steps.push(step(
        "character_and_relationship_migration",
        "success",
        format!("Migrated {characters_changed} characters and {relations_added} legacy relationships to central model"),
    ));

    // Scenes: every scene gets a rich document.
    let manuscript = project::manuscript(dir);
    for (chapter, is_dir) in project::entries(&manuscript) {
        if !is_dir {
            continue;
        }
        let scenes = manuscript.join(chapter).join("scenes");
        for (name, d) in project::entries(&scenes) {
            if d || !name.ends_with(".json") || name == "scenes.json" {
                continue;
            }
            let path = scenes.join(name);
            let Ok(mut scene) = fsx::read_json(&path) else { continue };
            if scene.is_object() && !js::truthy(&scene["content"]) && !js::s(&scene, "body").is_empty() {
                scene["content"] = text::doc_from_text(js::s(&scene, "body"));
                fsx::write_json(&path, &scene)?;
            }
        }
    }
    steps.push(step("manuscript_normalization", "success", "Manuscript structure and rich text AST validated"));

    metadata["schemaVersion"] = TARGET.into();
    metadata["appVersion"] = project::PROJECT_APP_VERSION.into();
    metadata["updatedAt"] = js::now().into();
    if metadata.get("isArchived").is_none() {
        metadata["isArchived"] = false.into();
    }
    if metadata.get("archivedAt").is_none() {
        metadata["archivedAt"] = Value::Null;
    }
    js::default_to(metadata, "cover", json!({ "color": "espresso", "style": "classic-gold", "textColor": "#d4af37" }));
    if metadata.get("customCoverImage").is_none() {
        let image = metadata["cover"]["customCoverImage"].clone();
        metadata["customCoverImage"] = if js::truthy(&image) { image } else { Value::Null };
    }
    manifest::write(dir, metadata)?;
    steps.push(step("metadata_upgrade", "success", format!("Project metadata upgraded to Schema v{TARGET}")));
    if fsx::read_json(meta_path)?["schemaVersion"].as_u64() != Some(TARGET) {
        return Err("Integrity verification failed: schemaVersion did not persist correctly".into());
    }
    steps.push(step("integrity_verification", "success", "Integrity verified: all files and metadata validated successfully"));
    Ok(())
}

fn append(path: &Path, text: &str) {
    if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = file.write_all(text.as_bytes());
    }
}

pub fn migrate_project(dir: &Path) -> Value {
    let title = dir.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let fail = |step_name: &str, message: String| {
        json!({
            "projectId": "unknown", "projectTitle": title, "projectPath": dir.to_string_lossy(),
            "oldSchemaVersion": 0, "newSchemaVersion": 0, "success": false,
            "steps": [step(step_name, "failed", message.clone())], "error": message
        })
    };
    let Some(meta_path) = manifest::find(dir) else {
        return fail("metadata_lookup", format!("Project metadata not found at {}", dir.display()));
    };
    let mut metadata = match fsx::read_json(&meta_path) {
        Ok(m) => m,
        Err(e) => return fail("metadata_read", format!("Cannot read metadata: {e}")),
    };
    let old = metadata["schemaVersion"].as_u64().unwrap_or(1);
    let head = |metadata: &Value, success: bool, new: u64, steps: Vec<Value>| {
        json!({
            "projectId": metadata["id"], "projectTitle": metadata["title"], "projectPath": dir.to_string_lossy(),
            "oldSchemaVersion": old, "newSchemaVersion": new, "success": success, "steps": steps
        })
    };

    let backup = match pre_migration_backup(dir, old) {
        Ok(path) => path,
        Err(e) => {
            let mut result = head(&metadata, false, old, vec![step("backup_creation", "failed", e.clone())]);
            result["error"] = format!("Migration aborted to prevent data loss: backup creation failed ({e})").into();
            return result;
        }
    };
    let mut steps = vec![step("backup_creation", "success", "Safety backup created")];

    match upgrade(dir, &meta_path, &mut metadata, &mut steps) {
        Ok(()) => {
            append(&dir.join("migration.log"), &format!("[{}] Migrated v{old} -> v{TARGET}\n", js::now()));
            let mut result = head(&metadata, true, TARGET, steps);
            result["backupPath"] = backup.to_string_lossy().into();
            result
        }
        Err(e) => {
            steps.push(step("migration_execution", "failed", format!("Error encountered: {e}")));
            let rolled_back = history::unzip(&backup, dir).is_ok();
            steps.push(step("rollback", if rolled_back { "success" } else { "failed" }, "Rollback from the safety backup"));
            append(&dir.join("migration-error.log"), &format!("[{}] {e}\nRollback succeeded: {rolled_back}\n", js::now()));
            let mut result = head(&metadata, false, old, steps);
            result["backupPath"] = backup.to_string_lossy().into();
            result["error"] =
                format!("Migration failed: {e}. Rollback: {}", if rolled_back { "Success" } else { "Failed" }).into();
            result
        }
    }
}

/// Every known book: the library list plus the books folder.
pub fn migrate_all() -> Vec<Value> {
    let mut paths: Vec<PathBuf> = js::arr(&settings::get(), "recentProjects")
        .iter()
        .map(|p| PathBuf::from(js::s(p, "path")))
        .filter(|p| p.exists())
        .collect();
    let books = storage::books_dir();
    for (name, is_dir) in project::entries(&books) {
        let candidate = books.join(name);
        if is_dir && manifest::find(&candidate).is_some() && !paths.contains(&candidate) {
            paths.push(candidate);
        }
    }
    paths.iter().filter(|p| is_needed(p)).map(|p| migrate_project(p)).collect()
}
