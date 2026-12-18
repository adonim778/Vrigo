//! Vrigo: everything that touches disk, network and the operating system.
mod ai;
mod commands;
mod env;
mod export;
mod fsx;
mod history;
mod import;
mod js;
mod manifest;
mod mcp;
mod migrate;
mod names;
mod project;
mod settings;
mod storage;
mod story;
mod text;
mod update;
#[cfg(test)]
mod tests;
mod webdata;
mod window;

use tauri::Manager;

fn init_environment(app: &tauri::AppHandle) -> tauri::Result<()> {
    let paths = app.path();
    // Debug builds can be pointed at a throwaway folder, so trying things never touches real books.
    let sandbox = std::env::var_os("VRIGO_DATA_DIR").filter(|_| cfg!(debug_assertions)).map(std::path::PathBuf::from);
    let environment = match sandbox {
        Some(dir) => env::Env {
            user_data: env::resolve_user_data(&dir.join("AppData")),
            documents: dir.join("Documents"),
            downloads: dir.join("Downloads"),
        },
        None => env::Env {
            user_data: env::resolve_user_data(&paths.data_dir()?),
            documents: paths.document_dir()?,
            downloads: paths.download_dir()?,
        },
    };
    env::init(environment);
    Ok(())
}

fn mount_books() {
    let chosen = settings::get()["booksDirectory"].as_str().map(String::from);
    let mounted = storage::set_books_dir(chosen.as_deref()).and_then(|_| {
        let (_, shelf) = settings::active_shelf();
        storage::set_books_dir(Some(&shelf.to_string_lossy()))
    });
    if let Err(e) = mounted {
        eprintln!("[startup] could not prepare the books folder: {e}");
    }
}

pub fn run() {
    // MCP clients start Vrigo itself as their stdio bridge; no window in that mode.
    if let Some(dir) = mcp::bridge_dir() {
        mcp::run_bridge(&dir);
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.unminimize();
                let _ = main.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![commands::ipc, ai::ai_fetch, ai::ai_abort])
        .setup(|app| {
            init_environment(app.handle())?;
            mount_books();
            window::create(app.handle())?;
            mcp::start(app.handle().clone());
            Ok(())
        })
        .on_window_event(window::on_event)
        .run(tauri::generate_context!())
        .expect("error while running Vrigo");
}
