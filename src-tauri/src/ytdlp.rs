use crate::store;
use std::path::PathBuf;
use std::process::Stdio;
use tokio::sync::Mutex;

static DOWNLOAD_LOCK: Mutex<()> = Mutex::const_new(());

const RELEASE_URL: &str = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe";

pub fn exe_path() -> PathBuf {
    store::path("yt-dlp.exe")
}

/// Windows: keep spawned console apps from flashing a terminal window.
pub fn hide_console(cmd: &mut tokio::process::Command) {
    #[cfg(windows)]
    cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    let _ = cmd;
}

fn is_installed() -> bool {
    std::fs::metadata(exe_path())
        .map(|m| m.len() > 1_000_000)
        .unwrap_or(false)
}

pub async fn ensure() {
    if is_installed() {
        return;
    }
    let _guard = DOWNLOAD_LOCK.lock().await;
    if is_installed() {
        return;
    }
    if let Err(error) = download().await {
        eprintln!("[yt-dlp] install failed: {error}");
    }
}

async fn download() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let bytes = reqwest::get(RELEASE_URL)
        .await?
        .error_for_status()?
        .bytes()
        .await?;
    if bytes.len() <= 1_000_000 || !bytes.starts_with(b"MZ") {
        return Err("the download is not a Windows executable".into());
    }

    let temporary = exe_path().with_extension("tmp");
    std::fs::write(&temporary, bytes)?;
    std::fs::rename(temporary, exe_path())?;
    Ok(())
}

pub fn command() -> tokio::process::Command {
    let mut cmd = tokio::process::Command::new(exe_path());
    hide_console(&mut cmd);
    cmd
}

/// Runs yt-dlp and returns stdout, or None if it failed.
pub async fn output(args: &[&str]) -> Option<String> {
    ensure().await;
    let out = command()
        .args(args)
        .stdin(Stdio::null())
        .output()
        .await
        .ok()?;
    if !out.status.success() {
        return None;
    }
    String::from_utf8(out.stdout).ok()
}

/// Fire-and-forget yt-dlp run (downloads), reaped on the async runtime.
pub fn run_detached(args: Vec<String>) {
    tauri::async_runtime::spawn(async move {
        ensure().await;
        if let Err(e) = command().args(&args).stdin(Stdio::null()).status().await {
            eprintln!("[yt-dlp] {e}");
        }
    });
}
