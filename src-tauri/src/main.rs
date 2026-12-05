#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio_capture;
mod text_insert;
mod win32_hook;

use std::sync::mpsc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager,
};

#[tauri::command]
fn get_foreground_app() -> text_insert::ForegroundAppInfo {
    text_insert::get_foreground_app()
}

#[tauri::command]
fn insert_text_to_active_window(text: String, method: String) -> Result<(), String> {
    text_insert::insert_text(&text, &method)
}

#[tauri::command]
fn undo_last_insertion(char_count: usize) {
    text_insert::undo_chars(char_count);
}

#[tauri::command]
fn list_native_microphones() -> Vec<audio_capture::AudioInputInfo> {
    audio_capture::list_input_devices()
}

fn main() {
    let (hook_tx, hook_rx) = mpsc::channel::<win32_hook::HookEvent>();
    win32_hook::start_keyboard_hook(hook_tx);

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_foreground_app,
            insert_text_to_active_window,
            undo_last_insertion,
            list_native_microphones
        ])
        .setup(|app| {
            #[cfg(windows)]
            if let Some(overlay) = app.get_webview_window("overlay") {
                if let Ok(hwnd) = overlay.hwnd() {
                    text_insert::set_overlay_non_focusable(hwnd.0 as isize);
                }
            }

            let show_item = MenuItem::with_id(app, "show", "Open VoiceFlow Local", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("VoiceFlow Local — Offline Voice Dictation");
            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _tray = tray_builder
                .on_menu_event(|app_handle, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "quit" => {
                        app_handle.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            let app_handle = app.handle().clone();
            std::thread::spawn(move || {
                while let Ok(evt) = hook_rx.recv() {
                    let _ = app_handle.emit("vf-global-hotkey", evt);
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running VoiceFlow Local");
}
