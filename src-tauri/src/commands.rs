//! The single entry point the interface calls. Channel names match what the screens have always used.
use crate::{history, js, migrate, project, settings, storage, story, update};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

/// Book and library writes run one at a time, so autosaves cannot interleave with each other.
static DATA: Mutex<()> = Mutex::new(());

/// Held while a change is written; taking it also waits for writes in progress.
pub fn data_lock() -> MutexGuard<'static, ()> {
    DATA.lock().unwrap_or_else(|e| e.into_inner())
}

#[tauri::command]
pub async fn ipc(app: AppHandle, channel: String, payload: Value) -> Value {
    let result = match channel.as_str() {
        c if c.starts_with("mcp:") => crate::mcp::handle(app, c, payload).await,
        "export:manuscript" => crate::export::handle(app, payload).await,
        _ => tauri::async_runtime::spawn_blocking(move || handle(&app, &channel, payload))
            .await
            .unwrap_or_else(|e| Err(format!("Internal error: {e}"))),
    };
    match result {
        Ok(data) => json!({ "success": true, "data": data }),
        Err(error) => json!({ "success": false, "error": error }),
    }
}

fn text<'a>(payload: &'a Value) -> &'a str {
    payload.as_str().unwrap_or("")
}

fn picked(path: Option<tauri_plugin_dialog::FilePath>) -> Value {
    path.and_then(|p| p.into_path().ok()).map(|p| Value::from(p.to_string_lossy().into_owned())).unwrap_or(Value::Null)
}

fn extensions(filter: &Value) -> Vec<String> {
    js::strings(&filter["extensions"]).into_iter().filter(|e| e != "*").collect()
}

/// A file dialog owned by the main window, so it stays in front of it.
fn file_dialog(app: &AppHandle) -> tauri_plugin_dialog::FileDialogBuilder<tauri::Wry> {
    let dialog = app.dialog().file();
    match app.get_webview_window("main") {
        Some(window) => dialog.set_parent(&window),
        None => dialog,
    }
}

fn save_dialog(app: &AppHandle, title: &str, default_path: &str, filters: &[Value]) -> Value {
    let mut dialog = file_dialog(app).set_title(title);
    if !default_path.is_empty() {
        let path = Path::new(default_path);
        if let Some(dir) = path.parent().filter(|d| !d.as_os_str().is_empty()) {
            dialog = dialog.set_directory(dir);
        }
        if let Some(name) = path.file_name() {
            dialog = dialog.set_file_name(name.to_string_lossy());
        }
    }
    for filter in filters {
        let ext = extensions(filter);
        if !ext.is_empty() {
            dialog = dialog.add_filter(js::s(filter, "name"), &ext.iter().map(String::as_str).collect::<Vec<_>>());
        }
    }
    picked(dialog.blocking_save_file())
}

fn add_to_library(book: &Value, shelf: String) -> Result<(), String> {
    let meta = &book["metadata"];
    let mut entry = json!({
        "id": meta["id"], "title": meta["title"], "author": meta["author"], "path": book["path"], "bookshelfId": shelf
    });
    for key in ["cover", "projectType"] {
        if !meta[key].is_null() {
            entry[key] = meta[key].clone();
        }
    }
    settings::add_recent(entry).map(|_| ())
}

/// The library as the bookshelf screens need it. With `adopt`, books found on disk are added first.
fn bookshelf_snapshot(adopt: bool) -> Result<Value, String> {
    let mut current = settings::get();
    let active = js::s(&current, "activeBookshelfId").to_string();
    let (_, mut books) = settings::active_shelf();
    let mut discovered = 0;
    if adopt {
        books = storage::set_books_dir(Some(&books.to_string_lossy()))?;
        let found = storage::list_project_folders(&books);
        let known: Vec<String> = js::arr(&current, "recentProjects").iter().map(|p| js::s(p, "path").to_string()).collect();
        let fresh: Vec<Value> = found
            .iter()
            .filter(|f| !known.iter().any(|k| k == js::s(f, "path")))
            .map(|f| {
                let mut entry = f.clone();
                entry["bookshelfId"] = active.clone().into();
                entry
            })
            .collect();
        discovered = fresh.len();
        if !fresh.is_empty() {
            settings::upsert_library(fresh)?;
        }
        // Books that physically live inside this shelf belong to it.
        current = settings::get();
        let shelves = js::arr(&current, "bookshelves");
        let mut changed = false;
        for book in current["recentProjects"].as_array_mut().into_iter().flatten() {
            let path = js::s(book, "path").to_string();
            let inside = found.iter().any(|f| js::s(f, "path") == path);
            let owner = settings::shelf_for_path(&path, &shelves);
            if inside && owner == active && js::s(book, "bookshelfId") != owner {
                book["bookshelfId"] = owner.into();
                changed = true;
            }
        }
        if changed {
            settings::save(&current)?;
        }
    }
    Ok(json!({
        "bookshelves": current["bookshelves"], "activeBookshelfId": active,
        "recentProjects": current["recentProjects"], "booksDirectory": books.to_string_lossy(),
        "discoveredCount": discovered
    }))
}

fn system_fonts() -> Value {
    let mut fonts: Vec<String> = [
        "Georgia", "Garamond", "Palatino Linotype", "Book Antiqua", "Cambria", "Times New Roman", "Baskerville",
        "Merriweather", "Lora", "Charter", "Sitka Text", "Bookman Old Style", "Constantia", "Century Schoolbook",
        "Arial", "Calibri", "Segoe UI", "Verdana", "Trebuchet MS", "Candara", "Corbel", "Optima", "Helvetica Neue",
        "Courier New", "Consolas",
    ]
    .map(String::from)
    .to_vec();
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let suffix = regex::Regex::new(r"\s*\([^)]*\)|\s*&.*$").unwrap();
        let skip = regex::Regex::new(r"(?i)^(marlett|webdings|wingdings|symbol|segmdl2|hololens)").unwrap();
        for hive in ["HKLM", "HKCU"] {
            let key = format!(r"{hive}\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts");
            let Ok(out) = std::process::Command::new("reg").args(["query", &key]).creation_flags(0x0800_0000).output() else {
                continue;
            };
            for line in String::from_utf8_lossy(&out.stdout).lines() {
                let Some((name, _)) = line.trim().split_once("    REG_") else { continue };
                let name = suffix.replace_all(name, "").trim().to_string();
                if name.len() >= 2 && !skip.is_match(&name) {
                    fonts.push(name);
                }
            }
        }
    }
    fonts.sort_by_key(|f| f.to_lowercase());
    fonts.dedup();
    json!(fonts)
}

fn handle(app: &AppHandle, channel: &str, a: Value) -> Result<Value, String> {
    let project_path = js::s(&a, "projectPath").to_string();
    let p: PathBuf = PathBuf::from(&project_path);
    let p = p.as_path();
    // Channels that name a book must actually name one; an empty path would resolve to the current folder.
    let needs_book = matches!(channel.split(':').next(), Some("story" | "timeline" | "snapshot" | "backup" | "wheels"))
        && !matches!(channel, "wheels:selectImportFile" | "wheels:exportFile");
    if needs_book && project_path.trim().is_empty() {
        return Err("Project path cannot be empty.".into());
    }
    let strings = |key: &str| js::strings(&a[key]);
    let id = |key: &str| js::s(&a, key).to_string();

    // Dialogs wait for the user, so they run without the data lock.
    match channel {
        "dialog:selectDirectory" => {
            return Ok(picked(file_dialog(app).set_title("Select Project Directory").blocking_pick_folder()));
        }
        "dialog:selectImportFile" => {
            return Ok(picked(
                file_dialog(app).set_title("Select Manuscript File to Import")
                    .add_filter("Supported Files (*.txt, *.md, *.docx)", &["txt", "md", "markdown", "docx"])
                    .add_filter("Microsoft Word (*.docx)", &["docx"])
                    .add_filter("Markdown (*.md)", &["md", "markdown"])
                    .add_filter("Plain Text (*.txt)", &["txt"])
                    .blocking_pick_file(),
            ));
        }
        "dialog:saveFile" => {
            let title = a["title"].as_str().unwrap_or("Export File");
            return Ok(save_dialog(app, title, js::s(&a, "defaultPath"), &js::arr(&a, "filters")));
        }
        "wheels:selectImportFile" => {
            let chosen = picked(
                file_dialog(app).set_title("İçe Aktarılacak İsim Listesini Seç")
                    .add_filter("İsim Listeleri (*.txt, *.json)", &["txt", "json"])
                    .blocking_pick_file(),
            );
            let Some(path) = chosen.as_str() else { return Ok(Value::Null) };
            let content = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
            let ext = if path.ends_with(".json") { "json" } else { "txt" };
            return Ok(json!({ "filePath": path, "content": content, "ext": ext }));
        }
        "wheels:exportFile" => {
            let ext = if js::s(&a, "ext") == "json" { "json" } else { "txt" };
            let label = if ext == "json" { "JSON Dosyası (*.json)" } else { "Metin Dosyası (*.txt)" };
            let chosen = save_dialog(
                app,
                "İsim Listesini Dışa Aktar",
                &format!("{}.{ext}", js::s(&a, "defaultName")),
                &[json!({ "name": label, "extensions": [ext] })],
            );
            if let Some(path) = chosen.as_str() {
                crate::fsx::write_atomic(Path::new(path), js::s(&a, "content").as_bytes())?;
            }
            return Ok(chosen);
        }
        "system:getFonts" => return Ok(system_fonts()),
        "project:open" if a.as_str().unwrap_or("").is_empty() => {
            let chosen = picked(file_dialog(app).set_title("Open Existing Vrigo Project").blocking_pick_folder());
            return match chosen.as_str() {
                Some(path) => handle(app, "project:open", path.into()),
                None => Ok(Value::Null),
            };
        }
        "app:close-flush-completed" => {
            crate::window::flush_completed(a);
            return Ok(Value::Null);
        }
        _ => {}
    }

    let _guard = data_lock();
    Ok(match channel {
        "project:create" => {
            let current = settings::get();
            let book = project::create(&a)?;
            let shelf = js::s(&current, "activeBookshelfId");
            add_to_library(&book, if shelf.is_empty() { settings::DEFAULT_BOOKSHELF } else { shelf }.to_string())?;
            book
        }
        "project:open" => {
            let current = settings::get();
            let book = project::load(text(&a))?;
            let shelf = settings::shelf_for_path(js::s(&book, "path"), &js::arr(&current, "bookshelves"));
            add_to_library(&book, shelf)?;
            book
        }
        "project:createChapter" => project::create_chapter(p, &id("title"))?,
        "project:updateChapter" => project::update_chapter(p, &id("chapterId"), &id("title"))?,
        "project:createScene" => project::create_scene(p, &id("chapterId"), &id("title"), &id("synopsis"), &id("status"))?,
        "project:updateScene" => project::update_scene(p, &a["scene"])?,
        "project:reorderChapters" => project::reorder_chapters(p, &strings("chapterIds"))?,
        "project:reorderScenes" => project::reorder_scenes(p, &id("chapterId"), &strings("sceneIds"))?,
        "project:moveScene" => project::move_scene(
            p,
            &id("sourceChapterId"),
            &id("targetChapterId"),
            &id("sceneId"),
            a["targetIndex"].as_i64(),
        )?,
        "project:duplicateScene" => project::duplicate_scene(p, &id("chapterId"), &id("sceneId"))?,
        "project:deleteScene" => project::delete_scene(p, &id("chapterId"), &id("sceneId"))?,
        "project:duplicateChapter" => project::duplicate_chapter(p, &id("chapterId"))?,
        "project:deleteChapter" => project::delete_chapter(p, &id("chapterId"))?,
        "project:rename" => {
            let author = a["author"].as_str();
            let metadata = history::rename(p, &id("title"), author)?;
            settings::patch_recent(&project_path, |entry| {
                entry["title"] = id("title").into();
                if let Some(author) = author {
                    entry["author"] = author.into();
                }
            })?;
            metadata
        }
        "project:updateCover" => history::update_cover(p, &a["cover"])?,
        "project:updateArchiveStatus" => history::set_archived(p, js::truthy(&a["isArchived"]))?,
        "project:delete" => {
            history::delete_project(text(&a))?;
            settings::remove_recent(text(&a))?;
            Value::Null
        }
        "project:getWarnings" => Value::Array(story::get_warnings(Path::new(text(&a)))),
        "project:saveWarnings" => story::save_warnings(p, &js::arr(&a, "warnings"))?,
        "project:dismissWarning" => {
            story::dismiss_warning(p, &id("warningId"))?;
            Value::Null
        }

        "story:saveCharacter" => story::save_character(p, &a["character"])?,
        "story:deleteCharacter" => story::delete_character(p, &id("characterId"))?,
        "story:duplicateCharacter" => story::duplicate_character(p, &id("characterId"))?,
        "story:saveRelationship" => story::save_relationship(p, &a["relationship"])?,
        "story:deleteRelationship" => story::delete_relationship(p, &id("relationshipId"))?.into(),
        "story:saveLocation" => story::save_location(p, &a["location"])?,
        "story:deleteLocation" => story::delete_location(p, &id("locationId"))?,
        "story:duplicateLocation" => story::duplicate_location(p, &id("locationId"))?,
        "story:saveIdea" => story::save_idea(p, &a["idea"])?,
        "story:deleteIdea" => story::delete_idea(p, &id("ideaId"))?.into(),
        "story:saveNote" => story::save_note(p, &a["note"])?,
        "story:deleteNote" => story::delete_note(p, &id("noteId"))?.into(),
        "story:saveWorldEntity" => story::save_world(p, &a["entity"])?,
        "story:deleteWorldEntity" => story::delete_world(p, &id("entityId"))?.into(),
        "story:duplicateWorldEntity" => story::duplicate_world(p, &id("entityId"))?,
        "timeline:saveEvent" => story::save_event(p, &a["event"])?,
        "timeline:deleteEvent" => story::delete_event(p, &id("eventId"))?,
        "timeline:duplicateEvent" => story::duplicate_event(p, &id("eventId"))?,
        "timeline:reorderEvents" => story::reorder_events(p, &strings("eventIds"))?,

        "wheels:saveList" => story::save_name_list(p, &a["list"])?,
        "wheels:deleteList" => story::delete_name_list(p, &id("listId"))?.into(),
        "wheels:loadLists" => Value::Array(story::load_name_lists(p)),
        "wheels:loadDeletedBuiltin" => Value::Array(story::load_deleted_builtin(p)),
        "wheels:saveDeletedBuiltin" => story::save_deleted_builtin(p, &strings("deletedIds"))?.into(),

        "snapshot:create" => history::create_snapshot(p, &id("label"), &id("trigger"))?,
        "snapshot:list" => Value::Array(history::list_snapshots(p)),
        "snapshot:get" => history::get_snapshot(p, &id("snapshotId"))?,
        "snapshot:restore" => history::restore_snapshot(p, &id("snapshotId"))?,
        "snapshot:delete" => history::delete_snapshot(p, &id("snapshotId"))?,
        "backup:create" => history::create_backup(p, &id("trigger"), 10)?,
        "backup:list" => Value::Array(history::list_backups(p)),
        "backup:restore" => history::restore_backup(p, &id("backupId"))?,
        "backup:delete" => history::delete_backup(p, &id("backupId"))?,
        "import:file" => crate::import::import_file(p, &a["options"])?,

        "settings:get" => settings::get(),
        "settings:save" => {
            settings::save(&a)?;
            Value::Null
        }
        "settings:updateRecentSession" => settings::update_recent_session(&project_path, &a["sessionData"])?,
        "settings:removeRecent" => settings::remove_recent(text(&a))?,
        "settings:setLanguage" => {
            settings::set_field("language", a)?;
            Value::Null
        }
        "settings:setTheme" => {
            let theme = settings::normalize_theme(&a);
            settings::set_field("theme", theme.into())?;
            Value::Null
        }
        "settings:setTutorialCompleted" => {
            settings::set_field("tutorialCompleted", js::truthy(&a).into())?;
            Value::Null
        }
        "settings:updateEditorPreferences" => settings::merge_section("editorPreferences", &a)?,
        "settings:updateAi" => settings::merge_section("ai", &a)?,
        "settings:updateBackupPreferences" => settings::merge_section("backupPreferences", &a)?,

        "storage:getBooksDirectory" => {
            let dir = storage::books_dir();
            storage::ensure_dir(&dir)?;
            dir.to_string_lossy().into_owned().into()
        }
        "storage:getDefaultBooksDirectory" => storage::default_books_dir().to_string_lossy().into_owned().into(),
        "storage:setBooksDirectory" | "storage:resetBooksDirectory" => {
            // The chosen folder is the default shelf's root; the active shelf is then mounted again.
            let chosen = if channel == "storage:setBooksDirectory" { Some(text(&a)) } else { None };
            let dir = storage::set_books_dir(chosen)?;
            let stored = chosen.map(|_| Value::from(dir.to_string_lossy().into_owned())).unwrap_or(Value::Null);
            settings::set_field("booksDirectory", stored)?;
            let (_, active) = settings::active_shelf();
            storage::set_books_dir(Some(&active.to_string_lossy()))?.to_string_lossy().into_owned().into()
        }
        "storage:openBooksDirectory" => {
            let dir = match text(&a) {
                "" => storage::books_dir(),
                custom => PathBuf::from(custom),
            };
            storage::ensure_dir(&dir)?;
            app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(|e| e.to_string())?;
            true.into()
        }
        "shell:showItemInFolder" => {
            let target = Path::new(text(&a));
            if text(&a).trim().is_empty() || !target.exists() {
                return Err("File not found".into());
            }
            app.opener().reveal_item_in_dir(target).map_err(|e| e.to_string())?;
            true.into()
        }

        "bookshelf:list" => bookshelf_snapshot(false)?,
        "bookshelf:add" => {
            settings::add_shelf(&id("name"), &id("path"))?;
            bookshelf_snapshot(false)?
        }
        "bookshelf:remove" => {
            let was_active = settings::active_shelf().0["id"] == a;
            settings::remove_shelf(text(&a))?;
            if was_active {
                let (_, dir) = settings::active_shelf();
                storage::set_books_dir(Some(&dir.to_string_lossy()))?;
            }
            bookshelf_snapshot(false)?
        }
        "bookshelf:switch" => {
            settings::set_active_shelf(text(&a))?;
            bookshelf_snapshot(true)?
        }
        "bookshelf:scan" => {
            if !text(&a).is_empty() {
                settings::set_active_shelf(text(&a))?;
            }
            bookshelf_snapshot(true)?
        }

        "migration:check" => {
            if project_path.is_empty() {
                let needs = js::arr(&update::detect(), "projects").iter().any(|x| js::truthy(&x["needsMigration"]));
                json!({ "needsMigration": needs })
            } else {
                json!({ "needsMigration": migrate::is_needed(p), "projectPath": project_path })
            }
        }
        "migration:migrateProject" => migrate::migrate_project(Path::new(text(&a))),
        "migration:migrateAll" => Value::Array(migrate::migrate_all()),
        "update:detectInstallation" => update::detect(),
        "update:performUpdate" => update::perform()?,
        "update:rollbackUpdate" => update::restore_system_backup(text(&a))?.into(),

        other => return Err(format!("Unknown request: {other}")),
    })
}
