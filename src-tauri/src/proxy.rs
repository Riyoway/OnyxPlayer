use crate::ytdlp;
use axum::{
    body::Body,
    extract::Query,
    http::{header, HeaderMap, StatusCode},
    response::Response,
    routing::get,
    Router,
};
use futures_core::Stream;
use std::{
    collections::HashMap,
    pin::Pin,
    process::Stdio,
    sync::{Mutex, OnceLock},
    task::{Context, Poll},
    time::{Duration, Instant},
};
use tokio::process::{Child, ChildStdout};
use tokio_util::io::ReaderStream;

static PORT: OnceLock<u16> = OnceLock::new();
static HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
static STREAM_CACHE: Mutex<Option<HashMap<String, (String, Instant)>>> = Mutex::new(None);

const CACHE_TTL: Duration = Duration::from_secs(60 * 30);

pub fn port() -> u16 {
    *PORT.get().unwrap_or(&0)
}

pub fn start() {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").expect("proxy bind failed");
    let _ = PORT.set(listener.local_addr().unwrap().port());
    listener.set_nonblocking(true).unwrap();

    tauri::async_runtime::spawn(async move {
        let listener = tokio::net::TcpListener::from_std(listener).unwrap();
        let app = Router::new().route("/stream", get(stream));
        if let Err(e) = axum::serve(listener, app).await {
            eprintln!("[proxy] {e}");
        }
    });
}

fn error(status: StatusCode) -> Response {
    Response::builder()
        .status(status)
        .body(Body::empty())
        .unwrap()
}

async fn stream(Query(query): Query<HashMap<String, String>>, headers: HeaderMap) -> Response {
    let Some(target) = query.get("url") else {
        return error(StatusCode::NOT_FOUND);
    };
    let Some(direct_url) = resolve(target).await else {
        return error(StatusCode::INTERNAL_SERVER_ERROR);
    };

    if direct_url.contains(".m3u8") {
        return transcode(&direct_url);
    }

    let client = HTTP_CLIENT.get_or_init(reqwest::Client::new);
    let mut request = client.get(&direct_url);
    if let Some(range) = headers.get(header::RANGE) {
        request = request.header(header::RANGE, range);
    }
    let Ok(upstream) = request.send().await else {
        return error(StatusCode::BAD_GATEWAY);
    };

    let mut response = Response::builder().status(upstream.status());
    for name in [
        header::CONTENT_TYPE,
        header::CONTENT_LENGTH,
        header::CONTENT_RANGE,
        header::ACCEPT_RANGES,
    ] {
        if let Some(value) = upstream.headers().get(&name) {
            response = response.header(name, value);
        }
    }
    // Web Audio silences media from a tainted (non-CORS) origin, so the stream must be CORS-clean.
    response
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(Body::from_stream(upstream.bytes_stream()))
        .unwrap()
}

/// HLS can't be fed to <audio> directly, so remux it to mp3 on the fly.
fn transcode(url: &str) -> Response {
    let mut command = tokio::process::Command::new("ffmpeg");
    ytdlp::hide_console(&mut command);
    let child = command
        .args([
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            url,
            "-vn",
            "-f",
            "mp3",
            "pipe:1",
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn();

    let Ok(mut child) = child else {
        return error(StatusCode::INTERNAL_SERVER_ERROR);
    };
    let stdout = child.stdout.take().unwrap();

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "audio/mpeg")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(Body::from_stream(ChildStream {
            _child: child,
            inner: ReaderStream::new(stdout),
        }))
        .unwrap()
}

/// Holds the ffmpeg process alongside its stdout so `kill_on_drop` fires when the client goes away.
struct ChildStream {
    _child: Child,
    inner: ReaderStream<ChildStdout>,
}

impl Stream for ChildStream {
    type Item = std::io::Result<axum::body::Bytes>;

    fn poll_next(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        Pin::new(&mut self.get_mut().inner).poll_next(cx)
    }
}

async fn resolve(url: &str) -> Option<String> {
    {
        let cache = STREAM_CACHE.lock().unwrap();
        if let Some((direct_url, at)) = cache.as_ref().and_then(|c| c.get(url)) {
            if at.elapsed() < CACHE_TTL {
                return Some(direct_url.clone());
            }
        }
    }

    let stdout = ytdlp::output(&["--get-url", "-f", "ba/b", "--no-playlist", "--", url]).await?;
    let direct_url = stdout.trim().lines().last()?.trim().to_string();
    if direct_url.is_empty() {
        return None;
    }

    let mut cache = STREAM_CACHE.lock().unwrap();
    let cache = cache.get_or_insert_with(HashMap::new);
    cache.retain(|_, (_, at)| at.elapsed() < CACHE_TTL);
    cache.insert(url.to_string(), (direct_url.clone(), Instant::now()));
    Some(direct_url)
}
