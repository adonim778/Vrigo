//! The main window: saved size, external links, and closing without losing unsaved text.
use crate::{commands, env, js, settings, webdata};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, Window, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

static CLOSING: AtomicBool = AtomicBool::new(false);
static FLUSH: Mutex<Option<(String, Sender<Value>)>> = Mutex::new(None);

/// The interface reports that it has (or has not) saved everything.
pub fn flush_completed(result: Value) {
    if let Some((id, sender)) = FLUSH.lock().unwrap().as_ref() {
        let given = js::s(&result, "closeRequestId");
        if given.is_empty() || given == id {
            let _ = sender.send(result.clone());
        }
    }
}

fn internal(url: &tauri::Url) -> bool {
    match url.scheme() {
        "tauri" => true,
        "http" | "https" => matches!(url.host_str(), Some("tauri.localhost" | "localhost" | "127.0.0.1")),
        _ => false,
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let current = settings::get();
    let bounds = &current["windowBounds"];
    let size = |key: &str, min: f64, fallback: f64| bounds[key].as_f64().filter(|v| *v >= min).unwrap_or(fallback);
    let (width, height) = (size("width", 960.0, 1280.0), size("height", 640.0, 800.0));

    let theme = settings::normalize_theme(&current["theme"]);
    let background = settings::themes().into_iter().find(|(id, _)| *id == theme).map(|(_, bg)| bg);
    let background = background.unwrap_or_else(|| "#121211".into());
    let channel_of = |i: usize| u8::from_str_radix(&background[i..i + 2], 16).unwrap_or(18);

    let links = app.clone();
    let new_windows = app.clone();
    let mut builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
        .title("Vrigo")
        .inner_size(width, height)
        .min_inner_size(960.0, 640.0)
        .background_color(tauri::window::Color(channel_of(1), channel_of(3), channel_of(5), 255))
        .data_directory(env::get().user_data.join("WebView2"))
        .zoom_hotkeys_enabled(true)
        .disable_drag_drop_handler() // the library and manuscript use the page's own drag and drop
        .on_new_window(move |url, _| {
            if matches!(url.scheme(), "http" | "https" | "mailto") {
                let _ = new_windows.opener().open_url(url.as_str(), None::<&str>);
            }
            tauri::webview::NewWindowResponse::Deny
        })
        .on_navigation(move |url| {
            if internal(url) {
                return true;
            }
            if matches!(url.scheme(), "http" | "https" | "mailto") {
                let _ = links.opener().open_url(url.as_str(), None::<&str>);
            }
            false
        });
    if let Some(script) = webdata::import_script(&env::get().user_data) {
        builder = builder.initialization_script(&script);
    }
    let window = builder.build()?;

    // Restore the position only if it still lands on a connected screen.
    if let (Some(x), Some(y)) = (bounds["x"].as_i64(), bounds["y"].as_i64()) {
        let visible = window.available_monitors()?.iter().any(|m| {
            let scale = m.scale_factor();
            let (mx, my) = (m.position().x as f64 / scale, m.position().y as f64 / scale);
            let (mw, mh) = (m.size().width as f64 / scale, m.size().height as f64 / scale);
            let (x, y) = (x as f64, y as f64);
            x + 100.0 > mx && x < mx + mw - 100.0 && y + 100.0 > my && y < my + mh - 100.0
        });
        if visible {
            window.set_position(tauri::LogicalPosition::new(x as f64, y as f64))?;
        }
    }
    if js::truthy(&bounds["isMaximized"]) {
        window.maximize()?;
    }
    Ok(())
}

fn save_bounds(window: &Window) {
    let (Ok(maximized), Ok(minimized), Ok(scale)) = (window.is_maximized(), window.is_minimized(), window.scale_factor()) else {
        return;
    };
    if minimized {
        return;
    }
    let _ = settings::update(|s| {
        // While maximised, keep the size to return to.
        if maximized && s["windowBounds"].is_object() {
            s["windowBounds"]["isMaximized"] = true.into();
            return Ok(());
        }
        let (Ok(position), Ok(size)) = (window.outer_position(), window.inner_size()) else { return Ok(()) };
        let position = position.to_logical::<i32>(scale);
        let size = size.to_logical::<u32>(scale);
        s["windowBounds"] = json!({
            "x": position.x, "y": position.y, "width": size.width, "height": size.height, "isMaximized": maximized
        });
        Ok(())
    });
}

/// Asks the interface to save, waits for it and for pending disk writes, then closes.
pub fn on_event(window: &Window, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else { return };
    api.prevent_close();
    if CLOSING.swap(true, Ordering::SeqCst) {
        return;
    }
    save_bounds(window);
    let window = window.clone();
    std::thread::spawn(move || {
        let id = js::gen_id("close");
        let (sender, receiver) = channel();
        *FLUSH.lock().unwrap() = Some((id.clone(), sender));
        let app = window.app_handle().clone();
        let error = if app.emit("app:prepare-to-close", json!({ "closeRequestId": id })).is_err() {
            None
        } else {
            match receiver.recv_timeout(Duration::from_secs(4)) {
                Ok(r) if js::truthy(&r["success"]) => None,
                Ok(r) => Some(js::s(&r, "error").to_string()),
                Err(_) => Some("Editör kaydetme isteğine 4 saniye içinde yanıt vermedi (zaman aşımı).".to_string()),
            }
        };
        *FLUSH.lock().unwrap() = None;
        drop(commands::data_lock()); // wait for writes in progress

        let close = match error {
            None => true,
            Some(error) => app
                .dialog()
                .message(format!(
                    "Son değişiklikler diske güvenli biçimde yazılamadı.\n\nHata: {error}\n\nPencereyi şimdi kapatırsanız son yazdıklarınız kaybolabilir. Yine de kapatmak istiyor musunuz?"
                ))
                .title("Kaydedilmemiş Değişiklikler")
                .kind(MessageDialogKind::Warning)
                .parent(&window)
                .buttons(MessageDialogButtons::OkCancelCustom("Yine de Kapat".into(), "İptal".into()))
                .blocking_show(),
        };
        if close {
            let _ = window.destroy();
        } else {
            CLOSING.store(false, Ordering::SeqCst);
        }
    });
}
