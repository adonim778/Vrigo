//! A book on disk: creating, loading, chapters and scenes.
use crate::{fsx, history, js, manifest, migrate, names, storage, story, text};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const SCHEMA_VERSION: u64 = 3;
pub const PROJECT_APP_VERSION: &str = "1.0.0";
const SUBFOLDERS: [&str; 11] = [
    "characters", "locations", "ideas", "notes", "world", "timeline", "research", "assets", "snapshots", "backups", "wheels",
];

/// Autosave writes a scene every few seconds; the manifest timestamp only needs to move now and then.
static LAST_TOUCH: Mutex<Option<HashMap<PathBuf, i64>>> = Mutex::new(None);

pub fn manuscript(project: &Path) -> PathBuf {
    project.join("manuscript")
}

fn chapter_dir(project: &Path, chapter_id: &str) -> Result<PathBuf, String> {
    Ok(manuscript(project).join(js::safe_id(chapter_id)?))
}

fn scenes_dir(project: &Path, chapter_id: &str) -> Result<PathBuf, String> {
    Ok(chapter_dir(project, chapter_id)?.join("scenes"))
}

fn scene_file(dir: &Path, scene_id: &str) -> Result<PathBuf, String> {
    Ok(dir.join(format!("{}.json", js::safe_id(scene_id)?)))
}

fn read_id_index(path: &Path) -> Result<Vec<String>, String> {
    if !path.exists() {
        return Ok(vec![]);
    }
    Ok(js::strings(&fsx::read_json(path)?))
}

pub fn touch(project: &Path, timestamp: &str) {
    let path = manifest::path_for(project);
    if !path.exists() {
        return;
    }
    let result = fsx::read_json(&path).and_then(|mut meta| {
        meta["updatedAt"] = timestamp.into();
        manifest::write(project, &meta)
    });
    if let Err(e) = result {
        eprintln!("[project] could not update {}: {e}", project.display());
    }
}

pub fn create(params: &Value) -> Result<Value, String> {
    let title = js::s(params, "title").trim().to_string();
    if title.is_empty() {
        return Err("Project title cannot be empty.".into());
    }
    let parent = match js::s(params, "parentDirectory").trim() {
        "" => {
            let dir = storage::books_dir();
            storage::ensure_dir(&dir)?;
            dir
        }
        given => PathBuf::from(given),
    };
    if !parent.exists() {
        return Err(format!("The selected directory does not exist: {}", parent.display()));
    }
    let dir = storage::create_unique_dir(&parent, js::s(params, "title"))?;
    let now = js::now();
    let project_id = js::gen_id("proj");
    let screenplay = js::s(params, "projectType") == "screenplay";
    let cover = if js::truthy(&params["cover"]) {
        params["cover"].clone()
    } else {
        json!({ "color": "espresso", "style": "classic-gold", "textColor": "#d4af37" })
    };
    let custom_image = if js::truthy(&params["cover"]["customCoverImage"]) {
        params["cover"]["customCoverImage"].clone()
    } else {
        Value::Null
    };
    let mut metadata = json!({
        "id": project_id,
        "title": title,
        "author": js::trimmed_or(params, "author", "Anonymous"),
        "description": js::s(params, "description").trim(),
        "createdAt": now,
        "updatedAt": now,
        "schemaVersion": SCHEMA_VERSION,
        "appVersion": PROJECT_APP_VERSION,
        "cover": cover,
        "isArchived": false,
        "archivedAt": null,
        "customCoverImage": custom_image,
        "projectType": if screenplay { "screenplay" } else { "novel" },
    });
    if screenplay {
        let template = js::s(params, "screenplayTemplate");
        metadata["screenplayTemplate"] = if template.is_empty() { "blank" } else { template }.into();
    }
    fsx::write_json(&dir.join(names::PROJECT_MANIFEST), &metadata)?;

    for folder in SUBFOLDERS {
        let readme = format!("# {}\n\nThis directory stores {folder} for \"{title}\".\n", folder.to_uppercase());
        fsx::write_atomic(&dir.join(folder).join("README.md"), readme.as_bytes())?;
    }

    let empty = || {
        if screenplay {
            json!({ "type": "doc", "content": [{ "type": "paragraph", "attrs": { "sp": "scene_heading" } }] })
        } else {
            text::doc_from_text("")
        }
    };
    let mut plan = js::arr(params, "structure");
    plan.truncate(40);
    if plan.is_empty() {
        plan = vec![json!({ "title": "Chapter 01", "scenes": [{ "title": "Scene 01", "synopsis": "Opening scene." }] })];
    }
    let mut chapters = vec![];
    let mut scenes = Map::new();
    let mut chapter_ids = vec![];
    for (ci, plan_chapter) in plan.iter().enumerate() {
        let chapter_id = js::gen_id("chap");
        let chapter_path = manuscript(&dir).join(&chapter_id);
        let given = js::s(plan_chapter, "title");
        let chapter_title = if given.is_empty() { format!("Chapter {}", ci + 1) } else { given.to_string() };
        let chapter = json!({
            "id": chapter_id, "projectId": project_id, "title": js::clip(&chapter_title, 120),
            "order": ci, "createdAt": now, "updatedAt": now
        });
        fsx::write_json(&chapter_path.join("chapter.json"), &chapter)?;
        let mut scene_plans = js::arr(plan_chapter, "scenes");
        scene_plans.truncate(60);
        if scene_plans.is_empty() {
            scene_plans = vec![json!({ "title": "Scene 01", "synopsis": "" })];
        }
        let mut list = vec![];
        let mut ids = vec![];
        for (si, plan_scene) in scene_plans.iter().enumerate() {
            let scene_id = js::gen_id("scene");
            let given = js::s(plan_scene, "title");
            let scene_title = if given.is_empty() { format!("Scene {}", si + 1) } else { given.to_string() };
            let scene = json!({
                "id": scene_id, "chapterId": chapter_id, "title": js::clip(&scene_title, 120),
                "body": "", "content": empty(), "synopsis": js::clip(js::s(plan_scene, "synopsis"), 600),
                "status": "draft", "order": si, "characterIds": [], "locationIds": [],
                "createdAt": now, "updatedAt": now
            });
            fsx::write_json(&chapter_path.join("scenes").join(format!("{scene_id}.json")), &scene)?;
            ids.push(scene_id);
            list.push(scene);
        }
        fsx::write_ids(&chapter_path.join("scenes").join("scenes.json"), &ids)?;
        scenes.insert(chapter_id.clone(), Value::Array(list));
        chapter_ids.push(chapter_id);
        chapters.push(chapter);
    }
    fsx::write_ids(&manuscript(&dir).join("chapters.json"), &chapter_ids)?;

    for (folder, file) in [
        ("characters", "characters.json"),
        ("characters", "relationships.json"),
        ("locations", "locations.json"),
        ("ideas", "ideas.json"),
        ("notes", "notes.json"),
        ("world", "entities.json"),
        ("timeline", "events.json"),
        ("snapshots", "index.json"),
        ("backups", "index.json"),
    ] {
        fsx::write_json(&dir.join(folder).join(file), &json!([]))?;
    }

    Ok(json!({
        "metadata": metadata, "path": dir.to_string_lossy(), "chapters": chapters, "scenes": scenes,
        "characters": [], "characterRelationships": [], "locations": [], "ideas": [], "notes": [],
        "worldEntities": [], "timelineEvents": [], "snapshots": []
    }))
}

fn backup_corrupt(path: &Path) -> String {
    let mut name = path.as_os_str().to_owned();
    name.push(format!(".corrupt.{}.{}.bak", js::now_millis(), &js::gen_id("c")[2..8]));
    let _ = fs::copy(path, PathBuf::from(&name));
    name.to_string_lossy().into_owned()
}

/// Reads an id index; a broken one is backed up and reported so it can be rebuilt from the folder.
fn read_index_or_backup(path: &Path) -> (Vec<String>, Option<String>) {
    if !path.exists() {
        return (vec![], None);
    }
    match fsx::read_json(path) {
        Ok(Value::Array(a)) => (a.iter().filter_map(|v| v.as_str().map(String::from)).collect(), None),
        _ => (vec![], Some(backup_corrupt(path))),
    }
}

/// (name, is folder) for everything directly inside `dir`, sorted by name.
pub fn entries(dir: &Path) -> Vec<(String, bool)> {
    let mut list: Vec<(String, bool)> = fs::read_dir(dir)
        .map(|it| it.flatten().map(|e| (e.file_name().to_string_lossy().into_owned(), e.path().is_dir())).collect())
        .unwrap_or_default();
    list.sort();
    list
}

pub fn order_of(v: &Value) -> f64 {
    v["order"].as_f64().unwrap_or(0.0)
}

/// Loads a Story Bible style collection: an id index plus one JSON file per item.
fn load_collection(dir: &Path, index: &str, prefix: &str, array_fields: &[&str]) -> Result<Vec<Value>, String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let mut ids = fsx::read_ids(&dir.join(index));
    if ids.is_empty() {
        ids = entries(dir)
            .into_iter()
            .filter(|(n, is_dir)| !is_dir && n.starts_with(prefix) && n.ends_with(".json"))
            .map(|(n, _)| n.trim_end_matches(".json").to_string())
            .collect();
    }
    let mut items = vec![];
    for id in ids {
        if js::safe_id(&id).is_err() {
            continue;
        }
        if let Ok(mut item @ Value::Object(_)) = fsx::read_json(&dir.join(format!("{id}.json"))) {
            for field in array_fields {
                js::ensure_array(&mut item, field);
            }
            items.push(item);
        }
    }
    Ok(items)
}

pub fn load(project_path: &str) -> Result<Value, String> {
    if project_path.trim().is_empty() {
        return Err("Project path cannot be empty.".into());
    }
    let dir = PathBuf::from(project_path);
    if !dir.exists() {
        return Err(format!("Project directory was not found: {project_path}"));
    }
    let meta_path = manifest::path_for(&dir);
    if !meta_path.exists() {
        return Err("This folder is not a valid Vrigo project (missing \"vrigo.json\"). Please select a valid project directory.".into());
    }
    let mut metadata = fsx::read_json(&meta_path).map_err(|e| format!("Project metadata is corrupt or invalid: {e}"))?;
    let schema = metadata["schemaVersion"].as_u64();
    if js::s(&metadata, "id").is_empty() || js::s(&metadata, "title").is_empty() || schema.is_none() {
        return Err("The project metadata file is missing required fields (id, title, or schemaVersion).".into());
    }
    let schema = schema.unwrap_or(0);
    if schema > SCHEMA_VERSION {
        return Err(format!(
            "This project was created with a newer version of Vrigo (Schema v{schema}). Please update Vrigo to open this project."
        ));
    }
    if schema < SCHEMA_VERSION || migrate::is_needed(&dir) {
        migrate::migrate_project(&dir);
        metadata = fsx::read_json(&meta_path)?;
    }
    js::default_to(&mut metadata, "projectType", "novel".into());

    let events_index = dir.join("timeline").join("events.json");
    if !events_index.exists() {
        fsx::write_json(&events_index, &json!([]))?;
    }

    let manuscript_dir = manuscript(&dir);
    fs::create_dir_all(&manuscript_dir).map_err(|e| e.to_string())?;
    let chapters_index = manuscript_dir.join("chapters.json");
    let (mut chapter_ids, chapters_backup) = read_index_or_backup(&chapters_index);
    let mut recovered_chapters = false;
    if chapter_ids.is_empty() {
        chapter_ids = entries(&manuscript_dir)
            .into_iter()
            .filter(|(n, d)| *d && !n.starts_with('.'))
            .map(|(n, _)| n)
            .collect();
        if !chapter_ids.is_empty() {
            recovered_chapters = true;
            fsx::write_ids(&chapters_index, &chapter_ids)?;
        } else if let Some(backup) = chapters_backup {
            return Err(format!(
                "Project chapters index (chapters.json) is corrupt or incomplete, and no chapter folders could be recovered from disk. Safety backup created at: {backup}"
            ));
        }
    }

    let mut chapters = vec![];
    let mut scenes = Map::new();
    for (i, chapter_id) in chapter_ids.iter().enumerate() {
        let chapter_path = chapter_dir(&dir, chapter_id)?;
        let chapter_json = chapter_path.join("chapter.json");
        let fallback = json!({
            "id": chapter_id, "projectId": metadata["id"], "title": format!("Chapter {}", i + 1), "order": i,
            "createdAt": metadata["createdAt"], "updatedAt": metadata["updatedAt"]
        });
        let chapter = if chapter_json.exists() {
            fsx::read_json(&chapter_json).unwrap_or(fallback)
        } else {
            fsx::write_json(&chapter_json, &fallback)?;
            fallback
        };
        chapters.push(chapter.clone());

        let scene_path = chapter_path.join("scenes");
        let mut list = vec![];
        let mut recovered = false;
        if scene_path.exists() {
            let scene_index = scene_path.join("scenes.json");
            let (mut ids, index_backup) = read_index_or_backup(&scene_index);
            if ids.is_empty() {
                ids = entries(&scene_path)
                    .into_iter()
                    .filter(|(n, d)| !d && n.ends_with(".json") && n != "scenes.json" && !n.contains(".bak") && !n.contains(".tmp"))
                    .map(|(n, _)| n.trim_end_matches(".json").to_string())
                    .collect();
                if !ids.is_empty() {
                    recovered = true;
                    fsx::write_ids(&scene_index, &ids)?;
                } else if let Some(backup) = index_backup {
                    return Err(format!(
                        "Project scenes index (scenes.json) in chapter \"{}\" is corrupt or incomplete, and no scene files could be recovered from disk. Safety backup created at: {backup}",
                        js::s(&chapter, "title")
                    ));
                }
            }
            for id in ids {
                let Ok(file) = scene_file(&scene_path, &id) else { continue };
                if !file.exists() {
                    continue;
                }
                match fsx::read_json(&file) {
                    Ok(mut scene @ Value::Object(_)) => {
                        if !js::truthy(&scene["content"]) {
                            scene["content"] = text::doc_from_text(js::s(&scene, "body"));
                        }
                        js::ensure_array(&mut scene, "characterIds");
                        js::ensure_array(&mut scene, "locationIds");
                        for key in ["povCharacterId", "primaryLocationId", "color", "notes"] {
                            js::default_to(&mut scene, key, Value::Null);
                        }
                        list.push(scene);
                    }
                    _ => {
                        backup_corrupt(&file);
                    }
                }
            }
        }
        list.sort_by(|a, b| order_of(a).total_cmp(&order_of(b)));
        if recovered && !list.is_empty() {
            let ids: Vec<String> = list.iter().map(|s| js::s(s, "id").to_string()).collect();
            fsx::write_ids(&scene_path.join("scenes.json"), &ids)?;
        }
        scenes.insert(chapter_id.clone(), Value::Array(list));
    }
    chapters.sort_by(|a, b| order_of(a).total_cmp(&order_of(b)));
    if recovered_chapters && !chapters.is_empty() {
        let ids: Vec<String> = chapters.iter().map(|c| js::s(c, "id").to_string()).collect();
        fsx::write_ids(&chapters_index, &ids)?;
    }

    let characters = load_collection(&dir.join("characters"), "characters.json", "char_", &["aliases", "tags"])?;
    let relationships = fsx::read_array(&dir.join("characters").join("relationships.json"));
    let locations = load_collection(&dir.join("locations"), "locations.json", "loc_", &["tags"])?;
    let ideas = load_collection(&dir.join("ideas"), "ideas.json", "idea_", &["tags", "relatedSceneIds", "relatedCharacterIds"])?;
    let notes = load_collection(&dir.join("notes"), "notes.json", "note_", &["tags"])?;
    let world = load_collection(&dir.join("world"), "entities.json", "world_", &["tags", "relatedEntityIds"])?;
    let events = load_collection(&dir.join("timeline"), "events.json", "event_", &["characterIds", "locationIds", "sceneIds", "tags"])?;

    let snapshots_index = dir.join("snapshots").join("index.json");
    if !snapshots_index.exists() {
        fsx::write_json(&snapshots_index, &json!([]))?;
    }
    let snapshots = fsx::read_array(&snapshots_index);
    let backups_index = dir.join("backups").join("index.json");
    if !backups_index.exists() {
        fsx::write_json(&backups_index, &json!([]))?;
    }
    fsx::cleanup_temp_files(&dir);

    Ok(json!({
        "metadata": metadata, "path": project_path, "chapters": chapters, "scenes": scenes,
        "characters": characters, "characterRelationships": relationships, "locations": locations,
        "ideas": ideas, "notes": notes, "worldEntities": world, "timelineEvents": events,
        "snapshots": snapshots, "customNameLists": story::load_name_lists(&dir)
    }))
}

/// Chapters of a loaded book in reading order, each with its scenes.
pub fn ordered(project: &Value) -> Vec<(Value, Vec<Value>)> {
    js::arr(project, "chapters")
        .into_iter()
        .map(|c| {
            let scenes = js::arr(&project["scenes"], js::s(&c, "id"));
            (c, scenes)
        })
        .collect()
}

/// (word count, scene count) of a loaded book.
pub fn totals(project: &Value) -> (u64, usize) {
    ordered(project).iter().flat_map(|(_, scenes)| scenes).fold((0, 0), |(words, count), scene| {
        (words + text::word_count(js::s(scene, "body")), count + 1)
    })
}

pub fn create_chapter(project: &Path, title: &str) -> Result<Value, String> {
    let metadata = manifest::read(project)?;
    let index = manuscript(project).join("chapters.json");
    let mut ids = read_id_index(&index)?;
    let id = js::gen_id("chap");
    let now = js::now();
    let title = title.trim();
    let chapter = json!({
        "id": id, "projectId": metadata["id"], "title": if title.is_empty() { "New Chapter" } else { title },
        "order": ids.len(), "createdAt": now, "updatedAt": now
    });
    let dir = manuscript(project).join(&id);
    fsx::write_json(&dir.join("chapter.json"), &chapter)?;
    fsx::write_json(&dir.join("scenes").join("scenes.json"), &json!([]))?;
    ids.push(id);
    fsx::write_ids(&index, &ids)?;
    touch(project, &now);
    Ok(chapter)
}

pub fn update_chapter(project: &Path, chapter_id: &str, title: &str) -> Result<Value, String> {
    let file = chapter_dir(project, chapter_id)?.join("chapter.json");
    let mut chapter = fsx::read_json(&file)?;
    let now = js::now();
    if !title.trim().is_empty() {
        chapter["title"] = title.trim().into();
    }
    chapter["updatedAt"] = now.clone().into();
    fsx::write_json(&file, &chapter)?;
    touch(project, &now);
    Ok(chapter)
}

pub fn create_scene(project: &Path, chapter_id: &str, title: &str, synopsis: &str, status: &str) -> Result<Value, String> {
    if !chapter_dir(project, chapter_id)?.exists() {
        return Err(format!("Chapter not found: {chapter_id}"));
    }
    let dir = scenes_dir(project, chapter_id)?;
    let index = dir.join("scenes.json");
    let mut ids = read_id_index(&index)?;
    let id = js::gen_id("scene");
    let now = js::now();
    let title = title.trim();
    let scene = json!({
        "id": id, "chapterId": chapter_id, "title": if title.is_empty() { "New Scene" } else { title },
        "body": "", "content": text::doc_from_text(""), "synopsis": synopsis.trim(),
        "status": if status.is_empty() { "draft" } else { status }, "order": ids.len(),
        "characterIds": [], "locationIds": [], "createdAt": now, "updatedAt": now
    });
    fsx::write_json(&scene_file(&dir, &id)?, &scene)?;
    ids.push(id);
    fsx::write_ids(&index, &ids)?;
    touch(project, &now);
    Ok(scene)
}

fn empty_doc(content: &Value) -> bool {
    match content["content"].as_array() {
        None => true,
        Some(nodes) => {
            nodes.is_empty()
                || (nodes.len() == 1 && !js::truthy(&nodes[0]["content"]) && nodes[0]["type"] == "paragraph")
        }
    }
}

pub fn update_scene(project: &Path, scene: &Value) -> Result<Value, String> {
    let file = scene_file(&scenes_dir(project, js::s(scene, "chapterId"))?, js::s(scene, "id"))?;
    if !file.exists() {
        return Err(format!("Scene not found at path: {}", file.display()));
    }
    let now = js::now();
    let mut body = js::s(scene, "body").to_string();
    let mut content = scene["content"].clone();
    let existing = fsx::read_json(&file).ok();

    // Work out whether the plain text or the rich document was edited, and derive the other from it.
    match &existing {
        Some(old) => {
            let body_changed = body.trim() != js::s(old, "body").trim();
            let content_changed = js::truthy(&content) && content != old["content"];
            if body_changed && !content_changed {
                content = text::doc_from_text(&body);
            } else if content_changed && !body_changed {
                body = text::text_from_doc(&content);
            } else if empty_doc(&content) && !body.trim().is_empty() {
                content = text::doc_from_text(&body);
            } else if js::truthy(&content) && body.trim().is_empty() {
                body = text::text_from_doc(&content);
            }
        }
        None => {
            if !body.trim().is_empty() && empty_doc(&content) {
                content = text::doc_from_text(&body);
            } else if js::truthy(&content) && body.trim().is_empty() {
                body = text::text_from_doc(&content);
            }
        }
    }

    let mut updated = scene.clone();
    js::ensure_array(&mut updated, "characterIds");
    js::ensure_array(&mut updated, "locationIds");
    for key in ["povCharacterId", "primaryLocationId", "color", "notes"] {
        js::default_to(&mut updated, key, Value::Null);
    }
    updated["content"] = if js::truthy(&content) { content } else { text::doc_from_text(&body) };
    updated["body"] = body.into();
    updated["updatedAt"] = now.clone().into();
    fsx::write_json(&file, &updated)?;

    let due = {
        let mut guard = LAST_TOUCH.lock().unwrap_or_else(|e| e.into_inner());
        let map = guard.get_or_insert_with(HashMap::new);
        let now_ms = js::now_millis();
        let due = now_ms - map.get(project).copied().unwrap_or(0) > 30_000;
        if due {
            map.insert(project.to_path_buf(), now_ms);
        }
        due
    };
    if due {
        touch(project, &now);
    }
    Ok(updated)
}

/// Writes `order` and a fresh timestamp into each listed item file, returning the items.
fn reindex(files: Vec<PathBuf>, now: &str, only_changed: bool) -> Result<Vec<Value>, String> {
    let mut items = vec![];
    for (i, file) in files.into_iter().enumerate() {
        if !file.exists() {
            continue;
        }
        let mut item = fsx::read_json(&file)?;
        if !only_changed || item["order"].as_u64() != Some(i as u64) {
            item["order"] = i.into();
            item["updatedAt"] = now.into();
            fsx::write_json(&file, &item)?;
        }
        items.push(item);
    }
    Ok(items)
}

fn chapter_files(project: &Path, ids: &[String]) -> Vec<PathBuf> {
    ids.iter().filter(|id| js::safe_id(id).is_ok()).map(|id| manuscript(project).join(id).join("chapter.json")).collect()
}

fn scene_files(dir: &Path, ids: &[String]) -> Vec<PathBuf> {
    ids.iter().filter(|id| js::safe_id(id).is_ok()).map(|id| dir.join(format!("{id}.json"))).collect()
}

pub fn reorder_chapters(project: &Path, ids: &[String]) -> Result<Value, String> {
    let chapters = reindex(chapter_files(project, ids), &js::now(), false)?;
    fsx::write_ids(&manuscript(project).join("chapters.json"), ids)?;
    Ok(Value::Array(chapters))
}

pub fn reorder_scenes(project: &Path, chapter_id: &str, ids: &[String]) -> Result<Value, String> {
    let dir = scenes_dir(project, chapter_id)?;
    let scenes = reindex(scene_files(&dir, ids), &js::now(), false)?;
    fsx::write_ids(&dir.join("scenes.json"), ids)?;
    Ok(Value::Array(scenes))
}

pub fn duplicate_scene(project: &Path, chapter_id: &str, scene_id: &str) -> Result<Value, String> {
    let dir = scenes_dir(project, chapter_id)?;
    let source = scene_file(&dir, scene_id)?;
    if !source.exists() {
        return Err(format!("Scene not found: {scene_id}"));
    }
    let original = fsx::read_json(&source)?;
    let id = js::gen_id("scene");
    let now = js::now();
    let index = dir.join("scenes.json");
    let mut ids = read_id_index(&index)?;
    let at = ids.iter().position(|x| x == scene_id).map(|i| i + 1).unwrap_or(ids.len());
    ids.insert(at, id.clone());

    let mut copy = original.clone();
    copy["id"] = id.clone().into();
    copy["title"] = format!("{} (Copy)", js::s(&original, "title")).into();
    copy["order"] = at.into();
    js::ensure_array(&mut copy, "characterIds");
    js::ensure_array(&mut copy, "locationIds");
    for key in ["povCharacterId", "primaryLocationId", "color", "notes"] {
        js::default_to(&mut copy, key, Value::Null);
    }
    copy["createdAt"] = now.clone().into();
    copy["updatedAt"] = now.clone().into();
    fsx::write_json(&scene_file(&dir, &id)?, &copy)?;
    reindex(scene_files(&dir, &ids), &now, true)?;
    fsx::write_ids(&index, &ids)?;
    touch(project, &now);
    Ok(copy)
}

pub fn delete_scene(project: &Path, chapter_id: &str, scene_id: &str) -> Result<Value, String> {
    let dir = scenes_dir(project, chapter_id)?;
    let target = scene_file(&dir, scene_id)?;
    if target.exists() {
        if let Ok(scene) = fsx::read_json(&target) {
            let label = format!("Before deleting scene \"{}\"", js::s(&scene, "title"));
            let _ = history::create_snapshot(project, &label, "auto_deletion");
        }
        fsx::remove_if_exists(&target)?;
    }
    let index = dir.join("scenes.json");
    let mut ids = read_id_index(&index)?;
    ids.retain(|x| x != scene_id);
    let now = js::now();
    let remaining = reindex(scene_files(&dir, &ids), &now, false)?;
    fsx::write_ids(&index, &ids)?;
    touch(project, &now);
    Ok(Value::Array(remaining))
}

pub fn move_scene(project: &Path, source: &str, target: &str, scene_id: &str, target_index: Option<i64>) -> Result<Value, String> {
    let source_dir = scenes_dir(project, source)?;
    let target_dir = scenes_dir(project, target)?;
    let file = scene_file(&source_dir, scene_id)?;
    if !file.exists() {
        return Err(format!("Scene not found: {scene_id} in chapter {source}"));
    }
    if !chapter_dir(project, target)?.exists() {
        return Err(format!("Target chapter not found: {target}"));
    }
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;
    let now = js::now();
    let scene = fsx::read_json(&file)?;
    let clamp = |len: usize| match target_index {
        Some(i) if i >= 0 && i as usize <= len => i as usize,
        _ => len,
    };

    if source == target {
        let mut ids = read_id_index(&source_dir.join("scenes.json"))?;
        ids.retain(|x| x != scene_id);
        ids.insert(clamp(ids.len()), scene_id.to_string());
        let scenes = reorder_scenes(project, source, &ids)?;
        let moved = scenes
            .as_array()
            .and_then(|a| a.iter().find(|s| js::s(s, "id") == scene_id).cloned())
            .unwrap_or(scene);
        return Ok(json!({ "sourceScenes": scenes, "targetScenes": scenes, "movedScene": moved }));
    }

    let mut source_ids = read_id_index(&source_dir.join("scenes.json"))?;
    source_ids.retain(|x| x != scene_id);
    let mut target_ids = read_id_index(&target_dir.join("scenes.json"))?;
    target_ids.retain(|x| x != scene_id);
    let at = clamp(target_ids.len());
    target_ids.insert(at, scene_id.to_string());

    let mut moved = scene;
    moved["chapterId"] = target.into();
    moved["order"] = at.into();
    moved["updatedAt"] = now.clone().into();
    // Write the new copy before removing the old one, so the scene always exists somewhere.
    fsx::write_json(&scene_file(&target_dir, scene_id)?, &moved)?;
    fsx::remove_if_exists(&file)?;

    let source_scenes = reindex(scene_files(&source_dir, &source_ids), &now, false)?;
    fsx::write_ids(&source_dir.join("scenes.json"), &source_ids)?;
    let target_scenes = reindex(scene_files(&target_dir, &target_ids), &now, false)?;
    fsx::write_ids(&target_dir.join("scenes.json"), &target_ids)?;
    touch(project, &now);
    Ok(json!({ "sourceScenes": source_scenes, "targetScenes": target_scenes, "movedScene": moved }))
}

pub fn duplicate_chapter(project: &Path, chapter_id: &str) -> Result<Value, String> {
    let source = chapter_dir(project, chapter_id)?;
    let source_json = source.join("chapter.json");
    if !source_json.exists() {
        return Err(format!("Chapter not found: {chapter_id}"));
    }
    let original = fsx::read_json(&source_json)?;
    let id = js::gen_id("chap");
    let now = js::now();
    let index = manuscript(project).join("chapters.json");
    let mut ids = read_id_index(&index)?;
    let at = ids.iter().position(|x| x == chapter_id).map(|i| i + 1).unwrap_or(ids.len());
    ids.insert(at, id.clone());

    let new_dir = manuscript(project).join(&id);
    let mut chapter = original.clone();
    chapter["id"] = id.clone().into();
    chapter["title"] = format!("{} (Copy)", js::s(&original, "title")).into();
    chapter["order"] = at.into();
    chapter["createdAt"] = now.clone().into();
    chapter["updatedAt"] = now.clone().into();
    fsx::write_json(&new_dir.join("chapter.json"), &chapter)?;

    let source_scenes = source.join("scenes");
    let mut scenes = vec![];
    let mut scene_ids = vec![];
    for old_id in read_id_index(&source_scenes.join("scenes.json"))? {
        let old_file = scene_file(&source_scenes, &old_id)?;
        if !old_file.exists() {
            continue;
        }
        let mut scene = fsx::read_json(&old_file)?;
        let new_id = js::gen_id("scene");
        scene["id"] = new_id.clone().into();
        scene["chapterId"] = id.clone().into();
        scene["createdAt"] = now.clone().into();
        scene["updatedAt"] = now.clone().into();
        fsx::write_json(&new_dir.join("scenes").join(format!("{new_id}.json")), &scene)?;
        scene_ids.push(new_id);
        scenes.push(scene);
    }
    fsx::write_ids(&new_dir.join("scenes").join("scenes.json"), &scene_ids)?;
    reindex(chapter_files(project, &ids), &now, true)?;
    fsx::write_ids(&index, &ids)?;
    touch(project, &now);
    Ok(json!({ "chapter": chapter, "scenes": scenes }))
}

pub fn delete_chapter(project: &Path, chapter_id: &str) -> Result<Value, String> {
    let dir = chapter_dir(project, chapter_id)?;
    if dir.exists() {
        let title = fsx::read_json(&dir.join("chapter.json"))
            .map(|c| js::s(&c, "title").to_string())
            .unwrap_or_else(|_| "Chapter".into());
        let _ = history::create_snapshot(project, &format!("Before deleting chapter \"{title}\""), "auto_deletion");
        fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
    }
    let index = manuscript(project).join("chapters.json");
    let mut ids = read_id_index(&index)?;
    ids.retain(|x| x != chapter_id);
    let now = js::now();
    let remaining = reindex(chapter_files(project, &ids), &now, false)?;
    fsx::write_ids(&index, &ids)?;
    touch(project, &now);
    Ok(Value::Array(remaining))
}
