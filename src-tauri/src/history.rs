//! Version history (snapshots), ZIP backups and whole-book operations.
use crate::{fsx, js, manifest, project, settings, storage};
use serde_json::{json, Value};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

fn snapshots(p: &Path) -> PathBuf {
    p.join("snapshots")
}

fn backups(p: &Path) -> PathBuf {
    p.join("backups")
}

pub fn create_snapshot(p: &Path, label: &str, trigger: &str) -> Result<Value, String> {
    let loaded = project::load(&p.to_string_lossy())?;
    let id = js::gen_id("snap");
    let now = js::now();
    let (words, scene_count) = project::totals(&loaded);
    let label = match label.trim() {
        "" => format!("Snapshot {}", chrono::Local::now().format("%d.%m.%Y %H:%M:%S")),
        l => l.to_string(),
    };
    let head = json!({
        "id": id, "projectId": loaded["metadata"]["id"], "label": label,
        "trigger": if trigger.is_empty() { "manual" } else { trigger }, "createdAt": now,
        "wordCount": words, "chapterCount": js::arr(&loaded, "chapters").len(), "sceneCount": scene_count
    });
    let mut snapshot = head.clone();
    snapshot["metadata"] = loaded["metadata"].clone();
    for key in [
        "chapters", "scenes", "characters", "characterRelationships", "locations", "ideas", "notes", "worldEntities",
        "timelineEvents",
    ] {
        snapshot[key] = loaded[key].clone();
    }
    fsx::write_json(&snapshots(p).join(format!("{id}.json")), &snapshot)?;
    let index = snapshots(p).join("index.json");
    let mut list = fsx::read_array(&index);
    list.insert(0, head);
    fsx::write_json(&index, &Value::Array(list))?;
    Ok(snapshot)
}

pub fn list_snapshots(p: &Path) -> Vec<Value> {
    fsx::read_array(&snapshots(p).join("index.json"))
}

pub fn get_snapshot(p: &Path, id: &str) -> Result<Value, String> {
    let file = snapshots(p).join(format!("{}.json", js::safe_id(id)?));
    if !file.exists() {
        return Err(format!("Snapshot not found: {id}"));
    }
    fsx::read_json(&file)
}

/// Takes a safety snapshot of the current state, then rebuilds the manuscript from the chosen one.
pub fn restore_snapshot(p: &Path, id: &str) -> Result<Value, String> {
    let target = get_snapshot(p, id)?;
    let label = format!("Safety Backup before restoring \"{}\"", js::s(&target, "label"));
    create_snapshot(p, &label, "auto_restore_safety")?;

    // Build the restored manuscript beside the live one, so a failure leaves the book untouched.
    let live = project::manuscript(p);
    let staging = p.join(format!("manuscript_restore_{}", js::now_millis()));
    let build = || -> Result<(), String> {
        let mut chapter_ids = vec![];
        for chapter in js::arr(&target, "chapters") {
            let chapter_id = js::safe_id(js::s(&chapter, "id"))?.to_string();
            let dir = staging.join(&chapter_id);
            fsx::write_json(&dir.join("chapter.json"), &chapter)?;
            let mut scene_ids = vec![];
            for scene in js::arr(&target["scenes"], &chapter_id) {
                let scene_id = js::safe_id(js::s(&scene, "id"))?.to_string();
                fsx::write_json(&dir.join("scenes").join(format!("{scene_id}.json")), &scene)?;
                scene_ids.push(scene_id);
            }
            fsx::write_ids(&dir.join("scenes").join("scenes.json"), &scene_ids)?;
            chapter_ids.push(chapter_id);
        }
        fsx::write_ids(&staging.join("chapters.json"), &chapter_ids)
    };
    if let Err(e) = build() {
        let _ = fs::remove_dir_all(&staging);
        return Err(e);
    }
    if live.exists() {
        fs::remove_dir_all(&live).map_err(|e| e.to_string())?;
    }
    fs::rename(&staging, &live).map_err(|e| format!("Failed to restore the manuscript: {e}"))?;
    project::touch(p, &js::now());
    project::load(&p.to_string_lossy())
}

pub fn delete_snapshot(p: &Path, id: &str) -> Result<Value, String> {
    fsx::remove_if_exists(&snapshots(p).join(format!("{}.json", js::safe_id(id)?)))?;
    let index = snapshots(p).join("index.json");
    let mut list = fsx::read_array(&index);
    list.retain(|s| js::s(s, "id") != id);
    let list = Value::Array(list);
    fsx::write_json(&index, &list)?;
    Ok(list)
}

/// Adds a folder (recursively) to a ZIP under `prefix`.
pub fn zip_folder<W: Write + std::io::Seek>(zip: &mut zip::ZipWriter<W>, dir: &Path, prefix: &str) -> Result<(), String> {
    for (name, is_dir) in project::entries(dir) {
        let path = dir.join(&name);
        let entry = if prefix.is_empty() { name } else { format!("{prefix}/{name}") };
        if is_dir {
            zip.add_directory(format!("{entry}/"), zip_options()).map_err(|e| e.to_string())?;
            zip_folder(zip, &path, &entry)?;
        } else {
            zip_file(zip, &path, &entry)?;
        }
    }
    Ok(())
}

pub fn zip_options() -> zip::write::SimpleFileOptions {
    zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated)
}

pub fn zip_file<W: Write + std::io::Seek>(zip: &mut zip::ZipWriter<W>, path: &Path, entry: &str) -> Result<(), String> {
    let data = fs::read(path).map_err(|e| e.to_string())?;
    zip.start_file(entry, zip_options()).map_err(|e| e.to_string())?;
    zip.write_all(&data).map_err(|e| e.to_string())
}

/// Extracts a ZIP into `target`, refusing entries that would land outside it and archives that expand absurdly.
pub fn unzip(archive: &Path, target: &Path) -> Result<(), String> {
    const LIMIT: u64 = 2 * 1024 * 1024 * 1024;
    let file = fs::File::open(archive).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipArchive::new(file).map_err(|e| format!("Corrupted backup archive: {e}"))?;
    let mut total = 0u64;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(|e| e.to_string())?;
        let Some(relative) = entry.enclosed_name() else {
            return Err("The archive contains an unsafe path. Restore aborted.".into());
        };
        let out = target.join(relative);
        if entry.is_dir() {
            fs::create_dir_all(&out).map_err(|e| e.to_string())?;
            continue;
        }
        if let Some(parent) = out.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut output = fs::File::create(&out).map_err(|e| e.to_string())?;
        let mut limited = std::io::Read::take(&mut entry, LIMIT - total + 1);
        total += std::io::copy(&mut limited, &mut output).map_err(|e| e.to_string())?;
        if total > LIMIT {
            return Err("The archive is too large. Restore aborted.".into());
        }
    }
    Ok(())
}

pub fn create_backup(p: &Path, trigger: &str, max_backups: usize) -> Result<Value, String> {
    let loaded = project::load(&p.to_string_lossy())?;
    fs::create_dir_all(backups(p)).map_err(|e| e.to_string())?;
    let id = js::gen_id("backup");
    let now = js::now();
    let stamp = now.replace([':', '.'], "-");
    let filename = format!(
        "{}_backup_{}_{id}.zip",
        storage::folder_name(js::s(&loaded["metadata"], "title")),
        &stamp[..19]
    );
    let target = backups(p).join(&filename);

    let file = fs::File::create(&target).map_err(|e| format!("Failed to create backup: {e}"))?;
    let mut zip = zip::ZipWriter::new(file);
    for (name, is_dir) in project::entries(p) {
        if name == "backups" {
            continue;
        }
        if is_dir {
            zip.add_directory(format!("{name}/"), zip_options()).map_err(|e| e.to_string())?;
            zip_folder(&mut zip, &p.join(&name), &name)?;
        } else {
            zip_file(&mut zip, &p.join(&name), &name)?;
        }
    }
    zip.finish().map_err(|e| e.to_string())?;

    let (words, scene_count) = project::totals(&loaded);
    let item = json!({
        "id": id, "projectId": loaded["metadata"]["id"], "filename": filename,
        "filepath": target.to_string_lossy(), "createdAt": now,
        "sizeBytes": fs::metadata(&target).map(|m| m.len()).unwrap_or(0),
        "trigger": if trigger.is_empty() { "manual" } else { trigger }, "wordCount": words,
        "chapterCount": js::arr(&loaded, "chapters").len(), "sceneCount": scene_count
    });
    let index = backups(p).join("index.json");
    let mut list = fsx::read_array(&index);
    list.insert(0, item.clone());
    // Rotate: the oldest archives beyond the limit are removed.
    for old in list.split_off(list.len().min(max_backups.max(1))) {
        let path = PathBuf::from(js::s(&old, "filepath"));
        if path.extension().is_some_and(|e| e == "zip") {
            let _ = fs::remove_file(path);
        }
    }
    fsx::write_json(&index, &Value::Array(list))?;
    Ok(item)
}

pub fn list_backups(p: &Path) -> Vec<Value> {
    fsx::read_array(&backups(p).join("index.json"))
}

pub fn restore_backup(p: &Path, id: &str) -> Result<Value, String> {
    let item = list_backups(p)
        .into_iter()
        .find(|b| js::s(b, "id") == id)
        .ok_or_else(|| format!("Backup with ID \"{id}\" was not found."))?;
    let archive = PathBuf::from(js::s(&item, "filepath"));
    if !archive.exists() {
        return Err(format!("Backup archive file is missing from disk: {}", archive.display()));
    }
    let label = format!("Safety snapshot before restoring backup \"{}\"", js::s(&item, "filename"));
    create_snapshot(p, &label, "auto_restore_safety")?;

    let staging = p.join(format!("temp_restore_{}", js::now_millis()));
    fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
    let apply = || -> Result<(), String> {
        unzip(&archive, &staging)?;
        if manifest::find(&staging).is_none() {
            return Err("Corrupted backup archive: missing project metadata (\"vrigo.json\"). Restore aborted.".into());
        }
        for (name, is_dir) in project::entries(&staging) {
            if name == "backups" || name == "snapshots" {
                continue;
            }
            let (from, to) = (staging.join(&name), p.join(&name));
            if is_dir {
                if to.exists() {
                    fs::remove_dir_all(&to).map_err(|e| e.to_string())?;
                }
                fsx::copy_dir(&from, &to)?;
            } else {
                fs::copy(&from, &to).map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    };
    let result = apply();
    let _ = fs::remove_dir_all(&staging);
    result?;
    project::load(&p.to_string_lossy())
}

pub fn delete_backup(p: &Path, id: &str) -> Result<Value, String> {
    let index = backups(p).join("index.json");
    let mut list = fsx::read_array(&index);
    if let Some(item) = list.iter().find(|b| js::s(b, "id") == id) {
        let _ = fs::remove_file(js::s(item, "filepath"));
    }
    list.retain(|b| js::s(b, "id") != id);
    let list = Value::Array(list);
    fsx::write_json(&index, &list)?;
    Ok(list)
}

pub fn rename(p: &Path, title: &str, author: Option<&str>) -> Result<Value, String> {
    let mut metadata = manifest::read(p)?;
    metadata["title"] = title.trim().into();
    if let Some(author) = author {
        metadata["author"] = author.trim().into();
    }
    metadata["updatedAt"] = js::now().into();
    manifest::write(p, &metadata)?;
    Ok(metadata)
}

/// Updates the manifest and the matching library entry.
fn change_book(p: &Path, change: impl Fn(&mut Value)) -> Result<Value, String> {
    let mut metadata = manifest::read(p)?;
    change(&mut metadata);
    metadata["updatedAt"] = js::now().into();
    manifest::write(p, &metadata)?;
    let _ = settings::patch_recent(&p.to_string_lossy(), |entry| change(entry));
    Ok(metadata)
}

pub fn update_cover(p: &Path, cover: &Value) -> Result<Value, String> {
    change_book(p, |book| {
        book["cover"] = cover.clone();
        if let Some(image) = cover.get("customCoverImage") {
            book["customCoverImage"] = image.clone();
        }
    })
}

pub fn set_archived(p: &Path, archived: bool) -> Result<Value, String> {
    let at = if archived { Value::from(js::now()) } else { Value::Null };
    change_book(p, |book| {
        book["isArchived"] = archived.into();
        book["archivedAt"] = at.clone();
    })
}

/// Deletes a book folder. Refuses anything that does not hold a book manifest.
pub fn delete_project(path: &str) -> Result<(), String> {
    if path.trim().is_empty() {
        return Err("Invalid project path provided for deletion.".into());
    }
    let resolved = storage::absolute(path);
    if resolved.parent().is_none() || resolved.as_os_str().len() <= 4 {
        return Err(format!("Refusing to delete system root directory: {}", resolved.display()));
    }
    if !resolved.exists() {
        return Ok(());
    }
    if manifest::find(&resolved).is_none() {
        return Err(format!("Directory is not a valid Vrigo project (missing project metadata): {}", resolved.display()));
    }
    fs::remove_dir_all(&resolved).map_err(|e| format!("Failed to delete the book: {e}"))
}
