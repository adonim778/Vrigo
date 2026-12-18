//! Story Bible, timeline, warnings and custom name lists.
use crate::{fsx, js, project};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

/// A collection stored as `<folder>/<index>` plus one `<id>.json` per item.
struct Kind {
    folder: &'static str,
    index: &'static str,
    prefix: &'static str,
    label: &'static str,
}

const CHARACTER: Kind = Kind { folder: "characters", index: "characters.json", prefix: "char", label: "Character" };
const LOCATION: Kind = Kind { folder: "locations", index: "locations.json", prefix: "loc", label: "Location" };
const IDEA: Kind = Kind { folder: "ideas", index: "ideas.json", prefix: "idea", label: "Idea" };
const NOTE: Kind = Kind { folder: "notes", index: "notes.json", prefix: "note", label: "Note" };
const WORLD: Kind = Kind { folder: "world", index: "entities.json", prefix: "world", label: "World entity" };
const EVENT: Kind = Kind { folder: "timeline", index: "events.json", prefix: "event", label: "Timeline event" };

impl Kind {
    fn dir(&self, project: &Path) -> PathBuf {
        project.join(self.folder)
    }
    fn file(&self, project: &Path, id: &str) -> Result<PathBuf, String> {
        Ok(self.dir(project).join(format!("{}.json", js::safe_id(id)?)))
    }
    fn index_path(&self, project: &Path) -> PathBuf {
        self.dir(project).join(self.index)
    }

    /// Creates or updates an item. `shape` fills the kind's required fields.
    fn save(&self, project: &Path, item: &Value, shape: impl FnOnce(&mut Value, usize)) -> Result<Value, String> {
        let mut ids = fsx::read_ids(&self.index_path(project));
        let given = js::s(item, "id");
        let id = if given.is_empty() { js::gen_id(self.prefix) } else { given.to_string() };
        let file = self.file(project, &id)?;
        let is_new = !ids.contains(&id);
        let now = js::now();
        let mut saved = Value::Object(js::obj(item.clone()));
        saved["id"] = id.clone().into();
        shape(&mut saved, ids.len());
        js::default_to(&mut saved, "createdAt", now.clone().into());
        saved["updatedAt"] = now.into();
        fsx::write_json(&file, &saved)?;
        if is_new {
            ids.push(id);
            fsx::write_ids(&self.index_path(project), &ids)?;
        }
        Ok(saved)
    }

    /// Removes the item file and its index entry. Returns false when there was no index.
    fn delete(&self, project: &Path, id: &str) -> Result<bool, String> {
        fsx::remove_if_exists(&self.file(project, id)?)?;
        let index = self.index_path(project);
        if !index.exists() {
            return Ok(false);
        }
        let mut ids = fsx::read_ids(&index);
        ids.retain(|x| x != id);
        fsx::write_ids(&index, &ids)?;
        Ok(true)
    }

    fn duplicate(&self, project: &Path, id: &str, name_key: &str) -> Result<Value, String> {
        let source = self.file(project, id)?;
        if !source.exists() {
            return Err(format!("{} not found: {id}", self.label));
        }
        let mut copy = fsx::read_json(&source)?;
        let new_id = js::gen_id(self.prefix);
        let now = js::now();
        let name = format!("{} (Copy)", js::s(&copy, name_key));
        copy["id"] = new_id.clone().into();
        copy[name_key] = name.into();
        copy["createdAt"] = now.clone().into();
        copy["updatedAt"] = now.into();
        fsx::write_json(&self.file(project, &new_id)?, &copy)?;
        let mut ids = fsx::read_ids(&self.index_path(project));
        ids.push(new_id);
        fsx::write_ids(&self.index_path(project), &ids)?;
        Ok(copy)
    }
}

fn text_default(v: &mut Value, key: &str) {
    js::default_to(v, key, "".into());
}

fn name_or(v: &mut Value, key: &str, fallback: &str) {
    v[key] = js::trimmed_or(v, key, fallback).into();
}

pub fn save_character(p: &Path, item: &Value) -> Result<Value, String> {
    let saved = CHARACTER.save(p, item, |c, _| {
        name_or(c, "name", "Unnamed Character");
        js::ensure_array(c, "aliases");
        js::ensure_array(c, "tags");
        text_default(c, "description");
    })?;
    project::touch(p, js::s(&saved, "updatedAt"));
    Ok(saved)
}

/// Removes `id` from `field` of every scene, without touching the prose. Returns how many scenes changed.
fn unlink_from_scenes(p: &Path, field: &str, id: &str) -> u64 {
    let manuscript = project::manuscript(p);
    let mut changed = 0;
    for chapter in fsx::read_ids(&manuscript.join("chapters.json")) {
        if js::safe_id(&chapter).is_err() {
            continue;
        }
        let scenes = manuscript.join(&chapter).join("scenes");
        for scene_id in fsx::read_ids(&scenes.join("scenes.json")) {
            if js::safe_id(&scene_id).is_err() {
                continue;
            }
            let file = scenes.join(format!("{scene_id}.json"));
            let Ok(mut scene) = fsx::read_json(&file) else { continue };
            let mut list = js::arr(&scene, field);
            if !list.iter().any(|x| x.as_str() == Some(id)) {
                continue;
            }
            list.retain(|x| x.as_str() != Some(id));
            scene[field] = Value::Array(list);
            scene["updatedAt"] = js::now().into();
            if fsx::write_json(&file, &scene).is_ok() {
                changed += 1;
            }
        }
    }
    changed
}

pub fn delete_character(p: &Path, id: &str) -> Result<Value, String> {
    CHARACTER.delete(p, id)?;
    let relations = relationships_path(p);
    if relations.exists() {
        let mut list = fsx::read_array(&relations);
        list.retain(|r| js::s(r, "sourceCharacterId") != id && js::s(r, "targetCharacterId") != id);
        fsx::write_json(&relations, &Value::Array(list))?;
    }
    Ok(json!({ "success": true, "unlinkedSceneCount": unlink_from_scenes(p, "characterIds", id) }))
}

pub fn duplicate_character(p: &Path, id: &str) -> Result<Value, String> {
    CHARACTER.duplicate(p, id, "name")
}

fn relationships_path(p: &Path) -> PathBuf {
    p.join("characters").join("relationships.json")
}

pub fn save_relationship(p: &Path, relation: &Value) -> Result<Value, String> {
    let path = relationships_path(p);
    let mut list = fsx::read_array(&path);
    let now = js::now();
    let mut saved = Value::Object(js::obj(relation.clone()));
    js::default_to(&mut saved, "id", js::gen_id("rel").into());
    js::default_to(&mut saved, "createdAt", now.clone().into());
    saved["updatedAt"] = now.into();
    match list.iter().position(|r| r["id"] == saved["id"]) {
        Some(i) => list[i] = saved.clone(),
        None => list.push(saved.clone()),
    }
    fsx::write_json(&path, &Value::Array(list))?;
    Ok(saved)
}

pub fn delete_relationship(p: &Path, id: &str) -> Result<bool, String> {
    let path = relationships_path(p);
    let Ok(Value::Array(mut list)) = fsx::read_json(&path) else { return Ok(false) };
    list.retain(|r| js::s(r, "id") != id);
    fsx::write_json(&path, &Value::Array(list))?;
    Ok(true)
}

pub fn save_location(p: &Path, item: &Value) -> Result<Value, String> {
    let saved = LOCATION.save(p, item, |l, _| {
        name_or(l, "name", "Unnamed Location");
        js::ensure_array(l, "tags");
        text_default(l, "description");
    })?;
    project::touch(p, js::s(&saved, "updatedAt"));
    Ok(saved)
}

pub fn delete_location(p: &Path, id: &str) -> Result<Value, String> {
    LOCATION.delete(p, id)?;
    Ok(json!({ "success": true, "unlinkedSceneCount": unlink_from_scenes(p, "locationIds", id) }))
}

pub fn duplicate_location(p: &Path, id: &str) -> Result<Value, String> {
    LOCATION.duplicate(p, id, "name")
}

pub fn save_idea(p: &Path, item: &Value) -> Result<Value, String> {
    IDEA.save(p, item, |i, _| {
        name_or(i, "title", "Untitled Idea");
        text_default(i, "content");
        js::default_to(i, "status", "inbox".into());
        for key in ["tags", "relatedSceneIds", "relatedCharacterIds"] {
            js::ensure_array(i, key);
        }
    })
}

pub fn delete_idea(p: &Path, id: &str) -> Result<bool, String> {
    IDEA.delete(p, id)
}

pub fn save_note(p: &Path, item: &Value) -> Result<Value, String> {
    NOTE.save(p, item, |n, _| {
        name_or(n, "title", "Untitled Note");
        text_default(n, "content");
        js::ensure_array(n, "tags");
    })
}

pub fn delete_note(p: &Path, id: &str) -> Result<bool, String> {
    NOTE.delete(p, id)
}

pub fn save_world(p: &Path, item: &Value) -> Result<Value, String> {
    WORLD.save(p, item, |w, _| {
        name_or(w, "name", "Unnamed Entry");
        name_or(w, "category", "General");
        text_default(w, "description");
        text_default(w, "content");
        js::ensure_array(w, "tags");
        js::ensure_array(w, "relatedEntityIds");
    })
}

pub fn delete_world(p: &Path, id: &str) -> Result<bool, String> {
    WORLD.delete(p, id)
}

pub fn duplicate_world(p: &Path, id: &str) -> Result<Value, String> {
    WORLD.duplicate(p, id, "name")
}

pub fn save_event(p: &Path, item: &Value) -> Result<Value, String> {
    EVENT.save(p, item, |e, count| {
        name_or(e, "title", "Untitled Event");
        text_default(e, "description");
        e["dateText"] = js::trimmed_or(e, "dateText", "Unknown").into();
        let end = js::s(e, "endDateText").trim().to_string();
        if end.is_empty() {
            if let Some(map) = e.as_object_mut() {
                map.shift_remove("endDateText");
            }
        } else {
            e["endDateText"] = end.into();
        }
        js::default_to(e, "precision", "unknown".into());
        if !e["year"].is_number() {
            e["year"] = Value::Null;
        }
        if !e["order"].is_number() {
            e["order"] = count.into();
        }
        js::default_to(e, "relativeToEventId", Value::Null);
        js::default_to(e, "relativeRelation", Value::Null);
        for key in ["characterIds", "locationIds", "sceneIds", "tags"] {
            js::ensure_array(e, key);
        }
    })
}

/// Never deletes scenes, characters or locations, and never touches the manuscript.
pub fn delete_event(p: &Path, id: &str) -> Result<Value, String> {
    let linked = fsx::read_json(&EVENT.file(p, id)?)
        .map(|e| ["characterIds", "locationIds", "sceneIds"].iter().map(|k| js::arr(&e, k).len()).sum::<usize>())
        .unwrap_or(0);
    let had_index = EVENT.delete(p, id)?;
    Ok(json!({ "success": had_index, "relationshipCount": linked }))
}

pub fn duplicate_event(p: &Path, id: &str) -> Result<Value, String> {
    EVENT.duplicate(p, id, "title")
}

pub fn reorder_events(p: &Path, ids: &[String]) -> Result<Value, String> {
    fsx::write_ids(&EVENT.index_path(p), ids)?;
    let mut updated = vec![];
    for (i, id) in ids.iter().enumerate() {
        let Ok(file) = EVENT.file(p, id) else { continue };
        let Ok(mut event) = fsx::read_json(&file) else { continue };
        event["order"] = i.into();
        fsx::write_json(&file, &event)?;
        updated.push(event);
    }
    Ok(Value::Array(updated))
}

// ── Warnings ────────────────────────────────────────────────────────────────

fn warnings_path(p: &Path) -> PathBuf {
    p.join("warnings.json")
}

pub fn get_warnings(p: &Path) -> Vec<Value> {
    fsx::read_array(&warnings_path(p))
}

fn dismissed(w: &Value) -> bool {
    js::truthy(&w["dismissed"]) || js::s(w, "status") == "dismissed"
}

/// Merges new warnings into the stored ones; a dismissed warning stays dismissed.
pub fn save_warnings(p: &Path, incoming: &[Value]) -> Result<Value, String> {
    let mut merged = get_warnings(p);
    for warning in incoming {
        match merged.iter().position(|w| w["id"] == warning["id"]) {
            Some(i) => {
                if dismissed(&merged[i]) {
                    continue;
                }
                let previous = merged[i].clone();
                let mut next = js::merged(&previous, warning);
                for key in ["timestamp", "evidence"] {
                    if !js::truthy(&warning[key]) && !previous[key].is_null() {
                        next[key] = previous[key].clone();
                    }
                }
                merged[i] = next;
            }
            None => merged.push(warning.clone()),
        }
    }
    let merged = Value::Array(merged);
    fsx::write_json(&warnings_path(p), &merged)?;
    Ok(merged)
}

pub fn dismiss_warning(p: &Path, id: &str) -> Result<(), String> {
    let mut list = get_warnings(p);
    let mut found = false;
    for warning in list.iter_mut().filter(|w| js::s(w, "id") == id) {
        warning["dismissed"] = true.into();
        warning["status"] = "dismissed".into();
        found = true;
    }
    if !found {
        list.push(json!({
            "id": id, "type": "unregistered_character", "title": "", "message": "", "sceneId": "",
            "sceneTitle": "", "timestamp": js::now(), "dismissed": true, "status": "dismissed"
        }));
    }
    fsx::write_json(&warnings_path(p), &Value::Array(list))
}

// ── Custom name lists (the wheels) ──────────────────────────────────────────

fn wheels(p: &Path) -> PathBuf {
    p.join("wheels")
}

pub fn save_name_list(p: &Path, list: &Value) -> Result<Value, String> {
    let index = wheels(p).join("lists.json");
    let mut ids = fsx::read_ids(&index);
    let given = js::s(list, "id");
    let id = if given.is_empty() { js::gen_id("wheel") } else { given.to_string() };
    let file = wheels(p).join(format!("{}.json", js::safe_id(&id)?));
    let is_new = !ids.contains(&id);
    let now = js::now();
    let mut saved = Value::Object(js::obj(list.clone()));
    saved["id"] = id.clone().into();
    text_default(&mut saved, "projectId");
    name_or(&mut saved, "title", "Untitled List");
    if js::s(&saved, "type") == "surname" {
        if let Some(map) = saved.as_object_mut() {
            map.shift_remove("gender");
        }
    } else {
        if js::s(&saved, "type") == "name" {
            js::default_to(&mut saved, "gender", "unspecified".into());
        } else if let Some(map) = saved.as_object_mut() {
            map.shift_remove("gender");
        }
        saved["type"] = "name".into();
    }
    js::ensure_array(&mut saved, "items");
    js::default_to(&mut saved, "createdAt", now.clone().into());
    saved["updatedAt"] = now.into();
    fsx::write_json(&file, &saved)?;
    if is_new {
        ids.push(id);
        fsx::write_ids(&index, &ids)?;
    }
    Ok(saved)
}

pub fn delete_name_list(p: &Path, id: &str) -> Result<bool, String> {
    fsx::remove_if_exists(&wheels(p).join(format!("{}.json", js::safe_id(id)?)))?;
    let index = wheels(p).join("lists.json");
    if index.exists() {
        let mut ids = fsx::read_ids(&index);
        ids.retain(|x| x != id);
        fsx::write_ids(&index, &ids)?;
    }
    Ok(true)
}

pub fn load_name_lists(p: &Path) -> Vec<Value> {
    let dir = wheels(p);
    let mut ids = fsx::read_ids(&dir.join("lists.json"));
    if ids.is_empty() {
        ids = project::entries(&dir)
            .into_iter()
            .filter(|(n, d)| !d && n.starts_with("wheel_") && n.ends_with(".json"))
            .map(|(n, _)| n.trim_end_matches(".json").to_string())
            .collect();
    }
    ids.iter()
        .filter(|id| js::safe_id(id).is_ok())
        .filter_map(|id| fsx::read_json(&dir.join(format!("{id}.json"))).ok())
        .map(|mut list| {
            js::ensure_array(&mut list, "items");
            list
        })
        .collect()
}

pub fn load_deleted_builtin(p: &Path) -> Vec<Value> {
    fsx::read_array(&wheels(p).join("deleted_builtin.json"))
}

pub fn save_deleted_builtin(p: &Path, ids: &[String]) -> Result<bool, String> {
    let mut unique: Vec<&String> = vec![];
    for id in ids {
        if !unique.contains(&id) {
            unique.push(id);
        }
    }
    fsx::write_json(&wheels(p).join("deleted_builtin.json"), &json!(unique))?;
    Ok(true)
}
