// Keeps a console window from opening beside the app in release builds on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    vrigo_lib::run()
}
