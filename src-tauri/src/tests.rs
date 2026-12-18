//! Behaviour of the book, settings and export code against real files in throwaway folders.
use crate::{env, export, fsx, history, import, js, manifest, migrate, project, settings, storage, story};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::sync::Once;

/// A fresh folder, removed when dropped.
struct Temp(PathBuf);
impl Temp {
    fn new() -> Temp {
        static ENV: Once = Once::new();
        ENV.call_once(|| {
            let root = std::env::temp_dir().join(format!("vrigo-test-env-{}", js::gen_id("t")));
            env::init(env::Env {
                user_data: root.join("userData"),
                documents: root.join("Documents"),
                downloads: root.join("Downloads"),
            });
        });
        let dir = std::env::temp_dir().join(format!("vrigo-test-{}", js::gen_id("t")));
        fs::create_dir_all(&dir).unwrap();
        Temp(dir)
    }
    fn book(&self, title: &str) -> (PathBuf, Value) {
        let created = project::create(&json!({ "title": title, "author": "Yazar", "parentDirectory": self.0 })).unwrap();
        (PathBuf::from(js::s(&created, "path")), created)
    }
}
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn first_scene(book: &Value) -> (String, Value) {
    let chapter = js::s(&book["chapters"][0], "id").to_string();
    let scene = book["scenes"][&chapter][0].clone();
    (chapter, scene)
}

#[test]
fn a_book_survives_the_whole_manuscript_lifecycle() {
    let temp = Temp::new();
    let (dir, created) = temp.book("Deneme: Kitap?");
    assert!(dir.ends_with("Deneme Kitap"));
    assert!(dir.join("vrigo.json").exists());
    let (second_dir, _) = temp.book("Deneme: Kitap?");
    assert!(second_dir.ends_with("Deneme Kitap (2)"));

    let (chapter, mut scene) = first_scene(&created);
    scene["body"] = "Bir iki üç.\n\nDört.".into();
    let saved = project::update_scene(&dir, &scene).unwrap();
    assert_eq!(saved["content"]["content"].as_array().unwrap().len(), 2);

    let other = project::create_chapter(&dir, "İkinci").unwrap();
    let other_id = js::s(&other, "id").to_string();
    let added = project::create_scene(&dir, &chapter, "Yeni", "", "").unwrap();
    project::duplicate_scene(&dir, &chapter, js::s(&added, "id")).unwrap();
    project::move_scene(&dir, &chapter, &other_id, js::s(&added, "id"), Some(0)).unwrap();
    project::duplicate_chapter(&dir, &other_id).unwrap();

    let loaded = project::load(&dir.to_string_lossy()).unwrap();
    assert_eq!(js::arr(&loaded, "chapters").len(), 3);
    assert_eq!(project::totals(&loaded), (4, 4));

    project::delete_chapter(&dir, &other_id).unwrap();
    let loaded = project::load(&dir.to_string_lossy()).unwrap();
    assert_eq!(js::arr(&loaded, "chapters").len(), 2);
    assert!(history::list_snapshots(&dir).iter().any(|s| s["trigger"] == "auto_deletion"));
}

#[test]
fn books_from_earlier_builds_open_and_keep_unknown_fields() {
    let temp = Temp::new();
    let (dir, created) = temp.book("Eski");
    fs::rename(dir.join("vrigo.json"), dir.join("prigo.json")).unwrap();
    let mut meta = fsx::read_json(&dir.join("prigo.json")).unwrap();
    meta["somethingNew"] = json!({ "kept": true });
    fsx::write_json(&dir.join("prigo.json"), &meta).unwrap();

    let (_, mut scene) = first_scene(&created);
    scene["extraField"] = 7.into();
    project::update_scene(&dir, &scene).unwrap();
    project::create_chapter(&dir, "Yeni bölüm").unwrap();

    let loaded = project::load(&dir.to_string_lossy()).unwrap();
    assert_eq!(loaded["metadata"]["somethingNew"]["kept"], true);
    assert_eq!(first_scene(&loaded).1["extraField"], 7);
    assert!(!dir.join("vrigo.json").exists(), "no second manifest is created");
    assert_eq!(manifest::path_for(&dir), dir.join("prigo.json"));
}

#[test]
fn older_schema_is_upgraded_with_a_safety_copy() {
    let temp = Temp::new();
    let (dir, _) = temp.book("Göç");
    let mut meta = fsx::read_json(&dir.join("vrigo.json")).unwrap();
    meta["schemaVersion"] = 2.into();
    fsx::write_json(&dir.join("vrigo.json"), &meta).unwrap();
    fsx::write_json(
        &dir.join("characters").join("char_a.json"),
        &json!({ "id": "char_a", "name": "Ayşe", "relationships": [{ "targetCharacterId": "char_b", "type": "Kardeş" }] }),
    )
    .unwrap();
    assert!(migrate::is_needed(&dir));

    let loaded = project::load(&dir.to_string_lossy()).unwrap();
    assert_eq!(loaded["metadata"]["schemaVersion"], 3);
    assert_eq!(loaded["characterRelationships"][0]["type"], "Kardeş");
    assert!(loaded["characters"][0].get("relationships").is_none());
    assert!(!migrate::is_needed(&dir));
    assert!(project::entries(&dir.join("backups")).iter().any(|(n, _)| n.starts_with("pre_migration_v2")));
}

#[test]
fn deleting_a_character_unlinks_it_without_touching_prose() {
    let temp = Temp::new();
    let (dir, created) = temp.book("Kişiler");
    let hero = story::save_character(&dir, &json!({ "name": "  Ali  " })).unwrap();
    assert_eq!(hero["name"], "Ali");
    let (_, mut scene) = first_scene(&created);
    scene["body"] = "Ali geldi.".into();
    scene["characterIds"] = json!([hero["id"]]);
    project::update_scene(&dir, &scene).unwrap();

    let result = story::delete_character(&dir, js::s(&hero, "id")).unwrap();
    assert_eq!(result["unlinkedSceneCount"], 1);
    let loaded = project::load(&dir.to_string_lossy()).unwrap();
    assert_eq!(first_scene(&loaded).1["body"], "Ali geldi.");
    assert!(js::arr(&first_scene(&loaded).1, "characterIds").is_empty());
}

#[test]
fn snapshots_and_backups_bring_text_back() {
    let temp = Temp::new();
    let (dir, created) = temp.book("Yedek");
    let (_, mut scene) = first_scene(&created);
    scene["body"] = "ilk hali".into();
    project::update_scene(&dir, &scene).unwrap();
    let snapshot = history::create_snapshot(&dir, "v1", "manual").unwrap();
    let backup = history::create_backup(&dir, "manual", 10).unwrap();

    scene["body"] = "bozuk".into();
    project::update_scene(&dir, &scene).unwrap();
    let restored = history::restore_snapshot(&dir, js::s(&snapshot, "id")).unwrap();
    assert_eq!(first_scene(&restored).1["body"], "ilk hali");

    project::update_scene(&dir, &scene).unwrap();
    let restored = history::restore_backup(&dir, js::s(&backup, "id")).unwrap();
    assert_eq!(first_scene(&restored).1["body"], "ilk hali");
}

#[test]
fn ids_cannot_leave_the_book_folder() {
    let temp = Temp::new();
    let (dir, _) = temp.book("Sınır");
    assert!(project::delete_chapter(&dir, "../..").is_err());
    assert!(story::delete_note(&dir, "..\\..\\x").is_err());
    assert!(history::get_snapshot(&dir, "../vrigo").is_err());
    assert!(history::delete_project(&temp.0.to_string_lossy()).is_err(), "not a book folder");
}

#[test]
fn every_export_format_and_import_round_trips() {
    let temp = Temp::new();
    let (dir, created) = temp.book("Dışa <Aktar> & Al");
    let (_, mut scene) = first_scene(&created);
    scene["body"] = "Rüzgâr <sert> esti.".into();
    scene["content"] = Value::Null;
    project::update_scene(&dir, &scene).unwrap();
    let loaded = project::load(&dir.to_string_lossy()).unwrap();

    for format in ["epub", "docx", "fountain"] {
        let out = temp.0.join(format!("kitap.{format}"));
        let html = export::write_book(&loaded, &json!({ "format": format, "includeAllChapters": true }), &out).unwrap();
        assert!(html.is_none());
        assert!(fs::metadata(&out).unwrap().len() > 0, "{format}");
    }
    let pdf = export::write_book(&loaded, &json!({ "format": "pdf" }), &temp.0.join("kitap.pdf")).unwrap().unwrap();
    assert!(pdf.contains("Rüzgâr &lt;sert&gt; esti.") && pdf.contains("Dışa &lt;Aktar&gt; &amp; Al"));
    assert!(export::write_book(&loaded, &json!({ "format": "epub", "includeAllChapters": false }), &temp.0.join("x.epub")).is_err());

    // The exported Word file can be read back in.
    let result = import::import_file(&dir, &json!({ "filePath": temp.0.join("kitap.docx") })).unwrap();
    assert!(result["wordCount"].as_u64().unwrap() >= 3);
}

#[test]
fn the_library_keeps_an_earlier_builds_folders() {
    let temp = Temp::new();
    let documents = temp.0.join("Documents");
    fs::create_dir_all(&documents).unwrap();
    assert!(storage::default_books_dir_in(&documents).ends_with("VRIGO"));
    fs::create_dir_all(documents.join("PRIGO")).unwrap();
    assert!(storage::default_books_dir_in(&documents).ends_with("PRIGO"));

    let app_data = temp.0.join("AppData");
    assert!(env::resolve_user_data(&app_data).ends_with("Vrigo"));
    fs::create_dir_all(app_data.join("Prigo")).unwrap();
    fs::write(app_data.join("Prigo").join("settings.json"), "{}").unwrap();
    assert!(env::resolve_user_data(&app_data).ends_with("Prigo"));
}

/// Settings live at one path per process, so everything about them is checked in one test.
#[test]
fn settings_keep_unknown_fields_and_manage_the_library() {
    let temp = Temp::new();
    let (dir, created) = temp.book("Kitaplık");
    let path = settings::path();
    fsx::write_json(&path, &json!({ "theme": "light", "custom": 1, "ai": { "apiKey": "k" } })).unwrap();
    let current = settings::get();
    assert_eq!(current["theme"], "porcelain");
    assert_eq!(current["custom"], 1);
    assert_eq!(current["ai"]["apiKey"], "k");
    assert_eq!(current["ai"]["provider"], "ollama");
    assert_eq!(current["bookshelves"][0]["id"], "default");

    let book_path = dir.to_string_lossy().into_owned();
    settings::add_recent(json!({ "id": created["metadata"]["id"], "title": "Kitaplık", "author": "Y", "path": book_path })).unwrap();
    settings::update_recent_session(&book_path, &json!({ "totalWordCount": 9, "lastSceneTitle": null })).unwrap();
    // Opening it again must not forget what was stored about it.
    settings::add_recent(json!({ "id": created["metadata"]["id"], "title": "Kitaplık", "author": "Y", "path": book_path })).unwrap();
    assert_eq!(settings::get()["recentProjects"][0]["totalWordCount"], 9);

    settings::add_shelf("Raf", &temp.0.to_string_lossy()).unwrap();
    let shelf = settings::get()["recentProjects"][0]["bookshelfId"].as_str().unwrap().to_string();
    assert!(shelf.starts_with("shelf_"));
    settings::remove_shelf(&shelf).unwrap();
    assert_eq!(settings::get()["recentProjects"][0]["bookshelfId"], "default");
    assert!(settings::remove_shelf("default").is_err());
    assert_eq!(fsx::read_json(&path).unwrap()["custom"], 1);
}
