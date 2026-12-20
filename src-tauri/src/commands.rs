use crate::{proxy, store, ytdlp, HORIZONTAL_COLLAPSED, HORIZONTAL_EXPANDED, VERTICAL_COLLAPSED};
use serde_json::{json, Value};
use tauri::{AppHandle, LogicalSize, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

const VERTICAL_QUEUE: (f64, f64) = (340.0, 650.0);
const VERTICAL_SEARCH: (f64, f64) = (700.0, 650.0);

#[tauri::command]
pub fn resize_window(window: WebviewWindow, arg: Value) {
    let vertical = store::setting_str("layoutMode") == "vertical";
    let (width, height) = match arg.as_str() {
        Some(key) if vertical => match key {
            "queue" => VERTICAL_QUEUE,
            "search" | "both" => VERTICAL_SEARCH,
            _ => VERTICAL_COLLAPSED,
        },
        _ if arg.as_bool().unwrap_or(false) => HORIZONTAL_EXPANDED,
        _ => HORIZONTAL_COLLAPSED,
    };
    let _ = window.set_size(LogicalSize::new(width, height));
}

#[tauri::command]
pub fn change_layout(window: WebviewWindow, mode: String) -> bool {
    crate::apply_layout(&window, &mode);
    true
}

#[tauri::command]
pub fn hide_window(window: WebviewWindow) -> bool {
    if store::setting_bool("closeToTray", true) {
        let _ = window.hide();
    } else {
        let _ = window.close();
    }
    true
}

#[tauri::command]
pub fn get_settings() -> Value {
    store::settings()
}

#[tauri::command]
pub fn save_settings(app: AppHandle, settings: Value) -> bool {
    store::merge_settings(&settings);
    crate::register_shortcut(&app);
    true
}

#[tauri::command]
pub fn get_playlists() -> Value {
    store::playlists()
}

#[tauri::command]
pub fn save_playlist(playlist: Value) -> bool {
    let mut playlists = store::playlists();
    let list = playlists.as_array_mut().unwrap();
    match list.iter().position(|p| p["name"] == playlist["name"]) {
        Some(index) => list[index] = playlist,
        None => list.push(playlist),
    }
    store::save_playlists(&playlists);
    true
}

#[tauri::command]
pub fn delete_playlist(name: String) -> bool {
    let mut playlists = store::playlists();
    playlists
        .as_array_mut()
        .unwrap()
        .retain(|p| p["name"] != json!(name));
    store::save_playlists(&playlists);
    true
}

#[tauri::command]
pub fn get_proxy_url(url: String) -> String {
    format!(
        "http://127.0.0.1:{}/stream?url={}",
        proxy::port(),
        urlencoding::encode(&url)
    )
}

#[tauri::command]
pub async fn get_video_info(input: String) -> Vec<Value> {
    let search = format!("ytsearch30:{input}");
    let args: Vec<&str> = if input.starts_with("http") {
        vec!["--dump-json", "--skip-download", "--no-warnings", &input]
    } else {
        vec!["--dump-json", "--flat-playlist", "--no-warnings", &search]
    };

    let Some(stdout) = ytdlp::output(&args).await else {
        return vec![];
    };
    stdout
        .lines()
        .filter(|line| !line.trim().is_empty())
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .map(|info| to_track(&info, &input))
        .collect()
}

fn to_track(info: &Value, input: &str) -> Value {
    let id = info["id"].as_str().or_else(|| info["display_id"].as_str());
    let extractor = info["extractor"].as_str().unwrap_or_default();
    let ie_key = info["ie_key"].as_str().unwrap_or_default();

    let thumbnail = info["thumbnail"]
        .as_str()
        .map(str::to_string)
        .or_else(|| {
            info["thumbnails"].as_array()?.last()?["url"]
                .as_str()
                .map(str::to_string)
        })
        .or_else(
            || match (id, extractor == "youtube" || ie_key == "Youtube") {
                (Some(id), true) => Some(format!("https://i.ytimg.com/vi/{id}/hqdefault.jpg")),
                _ => None,
            },
        );

    json!({
        "id": id,
        "url": info["webpage_url"].as_str().or_else(|| info["url"].as_str()).unwrap_or(input),
        "title": info["title"],
        "channel": info["uploader"].as_str()
            .or_else(|| info["channel"].as_str())
            .unwrap_or(if extractor.is_empty() { "Unknown" } else { extractor }),
        "thumbnail": thumbnail,
        "duration": info["duration"].as_f64().unwrap_or(0.0),
        "isLive": info["is_live"].as_bool().unwrap_or(false),
        "source": if !extractor.is_empty() { extractor } else if !ie_key.is_empty() { ie_key } else { "universal" },
    })
}

#[tauri::command]
pub fn download_song(app: AppHandle, url: String, title: String) -> bool {
    let format = store::setting_str("downloadFormat");
    let safe_name: String = title
        .chars()
        .map(|c| if r#"/\?%*:|"<>"#.contains(c) { '-' } else { c })
        .collect();

    app.dialog()
        .file()
        .set_parent(&app.get_webview_window("main").unwrap())
        .set_title("Save Audio")
        .set_file_name(format!("{safe_name}.{format}"))
        .add_filter("Audio", &[format.as_str()])
        .save_file(move |path| {
            let Some(path) = path.and_then(|p| p.into_path().ok()) else {
                return;
            };
            ytdlp::run_detached(vec![
                "-f".into(),
                "ba/b".into(),
                "--extract-audio".into(),
                "--audio-format".into(),
                format,
                "-o".into(),
                path.to_string_lossy().into_owned(),
                "--".into(),
                url,
            ]);
        });
    true
}

#[tauri::command]
pub fn log_to_terminal(args: Vec<String>) {
    println!("{}", args.join(" "));
}
