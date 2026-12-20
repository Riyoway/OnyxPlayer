use serde_json::{json, Value};
use std::{
    fs,
    path::PathBuf,
    sync::{Mutex, OnceLock},
};

static DIR: OnceLock<PathBuf> = OnceLock::new();
static SETTINGS: OnceLock<Mutex<Value>> = OnceLock::new();

const SETTINGS_FILE: &str = "settings.json";
const PLAYLISTS_FILE: &str = "playlists.json";
const BOUNDS_FILE: &str = "window-state.json";

fn defaults() -> Value {
    json!({
        "shortcut": "CommandOrControl+Q",
        "closeToTray": true,
        "downloadQuality": "best",
        "downloadFormat": "m4a",
        "volume": 0.5,
        "layoutMode": "horizontal",
        "opacity": 0.85
    })
}

pub fn init(dir: PathBuf) {
    let _ = fs::create_dir_all(&dir);
    import_electron_data(&dir);
    let _ = DIR.set(dir);
    let mut settings = defaults();
    if let Some(saved) = read(SETTINGS_FILE) {
        merge(&mut settings, &saved);
    }
    let _ = SETTINGS.set(Mutex::new(settings));
}

pub fn path(name: &str) -> PathBuf {
    DIR.get().expect("store not initialized").join(name)
}

fn read(name: &str) -> Option<Value> {
    serde_json::from_str(&fs::read_to_string(path(name)).ok()?).ok()
}

fn write(name: &str, value: &Value) {
    let _ = fs::write(path(name), value.to_string());
}

fn merge(base: &mut Value, patch: &Value) {
    if let (Some(base), Some(patch)) = (base.as_object_mut(), patch.as_object()) {
        for (key, value) in patch {
            base.insert(key.clone(), value.clone());
        }
    }
}

pub fn settings() -> Value {
    SETTINGS.get().unwrap().lock().unwrap().clone()
}

pub fn merge_settings(patch: &Value) {
    let mut settings = SETTINGS.get().unwrap().lock().unwrap();
    merge(&mut settings, patch);
    write(SETTINGS_FILE, &settings);
}

pub fn setting_str(key: &str) -> String {
    settings()[key].as_str().unwrap_or_default().to_string()
}

pub fn setting_bool(key: &str, default: bool) -> bool {
    settings()[key].as_bool().unwrap_or(default)
}

pub fn playlists() -> Value {
    read(PLAYLISTS_FILE)
        .filter(Value::is_array)
        .unwrap_or(json!([]))
}

pub fn save_playlists(playlists: &Value) {
    write(PLAYLISTS_FILE, playlists);
}

pub fn saved_bounds() -> Option<(f64, f64)> {
    let bounds = read(BOUNDS_FILE)?;
    Some((bounds["x"].as_f64()?, bounds["y"].as_f64()?))
}

pub fn save_bounds(x: f64, y: f64) {
    write(BOUNDS_FILE, &json!({ "x": x, "y": y }));
}

/// One-time carry-over of settings/playlists from the Electron build's userData dir.
fn import_electron_data(dir: &PathBuf) {
    if dir.join(SETTINGS_FILE).exists() {
        return;
    }
    let Some(old_dir) = dir.parent().map(|p| p.join("onyx-player")) else {
        return;
    };
    for name in [SETTINGS_FILE, PLAYLISTS_FILE, BOUNDS_FILE] {
        let _ = fs::copy(old_dir.join(name), dir.join(name));
    }
}
