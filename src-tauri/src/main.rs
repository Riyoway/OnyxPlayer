#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod proxy;
mod store;
mod ytdlp;

use serde_json::json;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, LogicalPosition, LogicalSize, Manager, WebviewWindow, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

pub const HORIZONTAL_COLLAPSED: (f64, f64) = (600.0, 80.0);
pub const HORIZONTAL_EXPANDED: (f64, f64) = (600.0, 500.0);
pub const VERTICAL_COLLAPSED: (f64, f64) = (340.0, 350.0);

static QUITTING: AtomicBool = AtomicBool::new(false);

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            commands::resize_window,
            commands::change_layout,
            commands::hide_window,
            commands::get_settings,
            commands::save_settings,
            commands::get_playlists,
            commands::save_playlist,
            commands::delete_playlist,
            commands::get_proxy_url,
            commands::get_video_info,
            commands::download_song,
            commands::log_to_terminal,
        ])
        .setup(|app| {
            store::init(app.path().app_data_dir()?);
            proxy::start();
            tauri::async_runtime::spawn(ytdlp::ensure());

            let window = app.get_webview_window("main").unwrap();
            restore_window(&window);
            window.show()?;

            create_tray(app.handle())?;
            register_shortcut(app.handle());

            let handle = window.clone();
            window.on_window_event(move |event| match event {
                WindowEvent::CloseRequested { api, .. } => {
                    if !QUITTING.load(Ordering::SeqCst) && store::setting_bool("closeToTray", true)
                    {
                        api.prevent_close();
                        let _ = handle.hide();
                    }
                }
                WindowEvent::Moved(position) => {
                    let scale = handle.scale_factor().unwrap_or(1.0);
                    let position = position.to_logical::<f64>(scale);
                    store::save_bounds(position.x, position.y);
                }
                _ => {}
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running ONYX Player");
}

fn restore_window(window: &WebviewWindow) {
    let (width, height) = if store::setting_str("layoutMode") == "vertical" {
        VERTICAL_COLLAPSED
    } else {
        HORIZONTAL_COLLAPSED
    };
    let _ = window.set_size(LogicalSize::new(width, height));

    let position = store::saved_bounds().or_else(|| {
        let screen = screen_size(window)?;
        Some((
            ((screen.0 - width) / 2.0).floor(),
            ((screen.1 - height) / 6.0).floor(),
        ))
    });
    if let Some((x, y)) = position {
        let _ = window.set_position(LogicalPosition::new(x, y));
    }
}

fn screen_size(window: &WebviewWindow) -> Option<(f64, f64)> {
    let scale = window.scale_factor().unwrap_or(1.0);
    let monitor = window.current_monitor().ok().flatten()?;
    let size = monitor.size().to_logical::<f64>(scale);
    Some((size.width, size.height))
}

pub fn apply_layout(window: &WebviewWindow, mode: &str) {
    store::merge_settings(&json!({ "layoutMode": mode }));
    let (width, height) = if mode == "vertical" {
        VERTICAL_COLLAPSED
    } else {
        HORIZONTAL_COLLAPSED
    };
    let _ = window.set_size(LogicalSize::new(width, height));

    // Keep the resized window on screen.
    let (Some((screen_width, screen_height)), Ok(position)) =
        (screen_size(window), window.outer_position())
    else {
        return;
    };
    let scale = window.scale_factor().unwrap_or(1.0);
    let position = position.to_logical::<f64>(scale);
    let x = position.x.min(screen_width - width).max(0.0);
    let y = position.y.min(screen_height - height).max(0.0);
    let _ = window.set_position(LogicalPosition::new(x, y));
}

pub fn register_shortcut(app: &AppHandle) {
    let manager = app.global_shortcut();
    let _ = manager.unregister_all();

    // Resolve the platform-neutral modifier used by saved shortcuts.
    let shortcut = store::setting_str("shortcut").replace(
        "CommandOrControl",
        if cfg!(target_os = "macos") {
            "Command"
        } else {
            "Control"
        },
    );
    if shortcut.is_empty() {
        return;
    }
    if let Err(e) = manager.on_shortcut(shortcut.as_str(), |app, _shortcut, event| {
        if event.state == ShortcutState::Pressed {
            toggle_window(app);
        }
    }) {
        eprintln!("[shortcut] {shortcut}: {e}");
    }
}

fn toggle_window(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if window.is_visible().unwrap_or(false) {
        let _ = window.hide();
    } else {
        let _ = window.show();
        let _ = window.set_always_on_top(true);
        let _ = window.set_focus();
    }
}

fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItemBuilder::with_id("show", "Show Player").build(app)?;
    let quit = MenuItemBuilder::with_id("quit", "Quit").build(app)?;
    let menu = MenuBuilder::new(app)
        .items(&[&show])
        .separator()
        .items(&[&quit])
        .build()?;

    TrayIconBuilder::with_id("main")
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("ONYX Player")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            "quit" => {
                QUITTING.store(true, Ordering::SeqCst);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_window(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}
