use serde::{Deserialize, Serialize};
use scraper::{ElementRef, Html, Selector};
use std::fs;
use std::future::Future;
use std::path::PathBuf;
use std::time::Duration;

#[cfg(desktop)]
use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::Manager;
#[cfg(desktop)]
use tauri::{Emitter, LogicalPosition, LogicalSize, WebviewBuilder, WebviewUrl};

/// Returned when a child-webview command is invoked on Android or iOS.
/// Child webviews, bounds, and show/hide are desktop-only in Tauri 2.
const CHILD_WEBVIEW_REQUIRES_DESKTOP: &str = "child webviews require the desktop app";

#[derive(Serialize, Deserialize, Clone)]
pub struct SearchResult {
    pub title: String,
    pub url: String,
    pub content: String,
    pub engine: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Note {
    pub id: String,
    pub title: String,
    pub body: String,
    pub updated: String,
}

// ---- Command argument validation (pure, testable) ----
// ISS-007: every #[tauri::command] validates its untrusted arguments with these
// pure functions before doing work, so the checks are unit-testable without a
// Tauri AppHandle and every error message names the offending argument.

/// Webview labels must be non-empty and contain no whitespace or control
/// characters: labels are used verbatim as Tauri webview keys and in emitted
/// events, so a stray newline or NUL would break lookups and event payloads.
fn validate_webview_label(label: &str) -> Result<(), String> {
    if label.is_empty() {
        return Err("label must not be empty".to_string());
    }
    if label.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err(format!(
            "label must not contain whitespace or control characters: {:?}",
            label
        ));
    }
    Ok(())
}

/// Coordinates passed to bounds/zoom commands must be finite numbers; NaN or
/// infinity would silently corrupt `Rect`/`LogicalSize` math. The error names
/// the argument so the caller sees exactly which value was rejected.
fn finite_coord(name: &str, value: f64) -> Result<(), String> {
    if !value.is_finite() {
        return Err(format!("{} must be a finite number", name));
    }
    Ok(())
}

/// Filesystem path arguments must be non-empty (after trimming) and free of
/// NUL bytes; a NUL would truncate the path at the OS layer and silently
/// address a different file.
fn validate_path_arg(path: &str) -> Result<(), String> {
    if path.is_empty() || path.trim().is_empty() {
        return Err("path must not be empty".to_string());
    }
    if path.bytes().any(|b| b == 0) {
        return Err("path must not contain NUL bytes".to_string());
    }
    Ok(())
}

fn notes_dir() -> PathBuf {
    let base = dirs::data_dir().unwrap_or_else(|| PathBuf::from("."));
    let d = base.join("topos").join("notes");
    let _ = fs::create_dir_all(&d);
    d
}

// ---- Web search (multi-provider chain: SearXNG -> DuckDuckGo -> Bing) ----

const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

#[derive(Deserialize)]
struct SearxJson {
    results: Option<Vec<SearxJsonResult>>,
}
#[derive(Deserialize)]
struct SearxJsonResult {
    title: Option<String>,
    url: Option<String>,
    content: Option<String>,
    engine: Option<String>,
}

/// Search the internet. The chosen provider (Google by default) is tried first;
/// the remaining providers are used as ordered fallbacks so a blocked or
/// rate-limited engine never leaves the user with no results. The `engine`
/// field on each result identifies which provider actually answered.
#[tauri::command]
async fn web_search(query: String, instance: String, provider: Option<String>, limit: Option<usize>) -> Result<Vec<SearchResult>, String> {
    let limit = limit.unwrap_or(30).min(50);
    let provider = provider.unwrap_or_else(|| "google".into()).trim().to_lowercase();
    let client = reqwest::Client::builder()
        .user_agent(BROWSER_UA)
        .timeout(std::time::Duration::from_secs(12))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .map_err(|e| e.to_string())?;

    let order: Vec<&str> = match provider.as_str() {
        "duckduckgo" | "ddg" => vec!["ddg", "google", "bing", "searxng"],
        "bing" => vec!["bing", "google", "ddg", "searxng"],
        "searxng" | "searx" => vec!["searxng", "google", "ddg", "bing"],
        // "google" and "auto" both start with Google.
        _ => vec!["google", "ddg", "bing", "searxng"],
    };

    // One provider rarely returns every requested result (Google's web-only
    // page tops out around a dozen h3 links). Collect from the ordered chain
    // and merge until the limit is met or every provider is exhausted.
    let mut merged: Vec<SearchResult> = Vec::new();
    for name in &order {
        if merged.len() >= limit { break; }
        let out = match *name {
            "google" => search_google(&client, &query, limit).await,
            "ddg" => search_ddg(&client, &query, limit).await,
            "bing" => search_bing(&client, &query, limit).await,
            "searxng" => search_searx(&client, &query, &instance, limit).await,
            _ => None,
        };
        if let Some(out) = out {
            if !out.is_empty() {
                merge_results(&mut merged, out, limit);
            }
        }
    }

    if merged.is_empty() {
        Err(format!("no search provider returned results (tried {} in order)", order.join(", ")))
    } else {
        Ok(merged)
    }
}

/// Append results while preserving order and de-duplicating destinations.
fn merge_results(target: &mut Vec<SearchResult>, incoming: Vec<SearchResult>, limit: usize) {
    use std::collections::HashSet;
    let mut seen: HashSet<String> = target.iter().map(|r| normalize_result_url(&r.url)).collect();
    for result in incoming {
        if target.len() >= limit { break; }
        if result.url.is_empty() { continue; }
        let key = normalize_result_url(&result.url);
        if key.is_empty() || !seen.insert(key) { continue; }
        target.push(result);
    }
}

/// Canonical form used only for de-duplication, never for display or opening.
fn normalize_result_url(url: &str) -> String {
    let Ok(mut parsed) = reqwest::Url::parse(url) else {
        return url.trim().trim_end_matches('/').to_lowercase();
    };
    parsed.set_fragment(None);
    let scheme = parsed.scheme().to_lowercase();
    let host = parsed.host_str().unwrap_or("").trim_start_matches("www.").to_lowercase();
    let path = parsed.path().trim_end_matches('/').to_string();
    let path = if path.is_empty() { "/".to_string() } else { path };
    match parsed.query() {
        Some(query) if !query.is_empty() => format!("{}://{}{}?{}", scheme, host, path, query),
        _ => format!("{}://{}{}", scheme, host, path),
    }
}

/// Google web results. Uses the `udm=14` web-only filter (no AI overview) and a
/// desktop UA. Google sometimes returns a consent/JS shell with no <h3>; in
/// that case we return None so the fallback chain continues.
async fn search_google(client: &reqwest::Client, query: &str, limit: usize) -> Option<Vec<SearchResult>> {
    let mut out: Vec<SearchResult> = Vec::new();
    // Google's web-only page returns roughly ten h3 results per request even
    // when `num` is larger. Walk a small number of start offsets so a single
    // provider can still satisfy a 30-50 result request.
    for start in (0..limit.min(30)).step_by(10) {
        if out.len() >= limit { break; }
        let url = format!(
            "https://www.google.com/search?q={}&udm=14&num=10&start={}&hl=en",
            urlencode(query), start
        );
        let Ok(resp) = client.get(&url)
            .header("Accept-Language", "en-US,en;q=0.9")
            .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
            .send().await else { break };
        if !resp.status().is_success() { break; }
        let Ok(html) = resp.text().await else { break };
        let page = parse_google_html(&html, limit - out.len());
        let before = out.len();
        merge_results(&mut out, page, limit);
        if out.len() == before { break; }
    }
    if out.is_empty() { None } else { Some(out) }
}

fn parse_google_html(html: &str, limit: usize) -> Vec<SearchResult> {
    let doc = Html::parse_document(html);
    let Ok(h3_sel) = Selector::parse("h3") else { return Vec::new() };
    let Ok(snip_sel) = Selector::parse("div.VwiC3b, span.aCOpRe, div.IsZvec, div.TryZSa, div.yDYNvb") else { return Vec::new() };
    let mut out = Vec::new();
    for h3 in doc.select(&h3_sel) {
        let title = tidy_text(&h3.text().collect::<String>());
        if title.is_empty() { continue; }
        let href = href_above(h3);
        let url = decode_google_url(&href);
        if url.is_empty() { continue; }
        let content = snippet_in_result(h3, &h3_sel, &snip_sel);
        out.push(SearchResult { title, url, content, engine: "google".into() });
        if out.len() >= limit { break; }
    }
    out
}

fn href_above(h3: ElementRef) -> String {
    let mut node = h3.parent();
    while let Some(n) = node {
        if let Some(el) = n.value().as_element() {
            if let Some(h) = el.attr("href") {
                if h.starts_with("/url?") || h.starts_with("http") {
                    return h.to_string();
                }
            }
        }
        node = n.parent();
    }
    String::new()
}

/// Snippet that belongs to this hit. Stop walking once the ancestor contains
/// another title, so a later result does not inherit the first snippet.
fn snippet_in_result(h3: ElementRef, h3_sel: &Selector, snip_sel: &Selector) -> String {
    let mut node = h3.parent();
    let mut block = None;
    for _ in 0..8 {
        let Some(n) = node else { break };
        let Some(el) = ElementRef::wrap(n) else { break };
        if el.select(h3_sel).count() > 1 { break; }
        block = Some(el);
        node = n.parent();
    }
    let Some(el) = block else { return String::new() };
    el.select(snip_sel).next()
        .map(|hit| tidy_text(&hit.text().collect::<String>()))
        .unwrap_or_default()
}

/// Extract the destination from Google's /url?q=<encoded> links, or pass
/// through a direct http(s) href.
fn decode_google_url(href: &str) -> String {
    if href.is_empty() { return String::new(); }
    let is_direct = href.starts_with("http");
    let full = if is_direct { href.to_string() } else { format!("https://www.google.com{}", href) };
    let Ok(parsed) = reqwest::Url::parse(&full) else { return String::new() };
    if !is_direct {
        if let Some((_, value)) = parsed.query_pairs().find(|(k, _)| k == "q" || k == "url") {
            let value = value.into_owned();
            if value.starts_with("http") { return value; }
        }
        return String::new();
    }
    if !full.contains("google.com/url") { return full; }
    String::new()
}

async fn search_ddg(client: &reqwest::Client, query: &str, limit: usize) -> Option<Vec<SearchResult>> {
    let url = format!("https://html.duckduckgo.com/html/?q={}", urlencode(query));
    let html = client.get(&url).send().await.ok()?.text().await.ok()?;
    let out = parse_ddg_html(&html, limit);
    if out.is_empty() { None } else { Some(out) }
}

async fn search_bing(client: &reqwest::Client, query: &str, limit: usize) -> Option<Vec<SearchResult>> {
    let url = format!("https://www.bing.com/search?q={}", urlencode(query));
    let html = client.get(&url).send().await.ok()?.text().await.ok()?;
    let out = parse_bing_html(&html, limit);
    if out.is_empty() { None } else { Some(out) }
}

async fn search_searx(client: &reqwest::Client, query: &str, instance: &str, limit: usize) -> Option<Vec<SearchResult>> {
    let base = instance.trim_end_matches('/');

    // JSON API first.
    let json_url = format!("{}/search?q={}&format=json", base, urlencode(query));
    if let Ok(resp) = client.get(&json_url).send().await {
        if resp.status().is_success() {
            if let Some(ct) = resp.headers().get("content-type").and_then(|v| v.to_str().ok()) {
                if ct.contains("json") {
                    if let Ok(data) = resp.json::<SearxJson>().await {
                        let out: Vec<SearchResult> = data.results.unwrap_or_default().into_iter().filter_map(|r| {
                            let title = tidy_text(&r.title.unwrap_or_default());
                            let url = r.url.unwrap_or_default();
                            if title.is_empty() || !url.starts_with("http") { return None; }
                            Some(SearchResult {
                                title,
                                url,
                                content: tidy_text(&r.content.unwrap_or_default()),
                                engine: r.engine.unwrap_or_else(|| "searxng".into()),
                            })
                        }).take(limit).collect();
                        if !out.is_empty() { return Some(out); }
                    }
                }
            }
        }
    }

    // HTML scrape (many public instances disable JSON).
    let searx_url = format!("{}/search?q={}", base, urlencode(query));
    if let Ok(resp) = client.get(&searx_url).send().await {
        if let Ok(html) = resp.text().await {
            let out = parse_searx_html(&html, limit);
            if !out.is_empty() { return Some(out); }
        }
    }
    None
}

fn parse_searx_html(html: &str, limit: usize) -> Vec<SearchResult> {
    let doc = Html::parse_document(html);
    let result_sel = Selector::parse("article.result, .result").unwrap();
    let title_sel = Selector::parse("h3 a, a.url_header").unwrap();
    let content_sel = Selector::parse(".content, .result-content").unwrap();
    let url_sel = Selector::parse(".url_wrapper .url, .url, a.url_header").unwrap();
    let mut out = Vec::new();
    for el in doc.select(&result_sel) {
        let title = tidy_text(&el.select(&title_sel).next().map(|a| a.text().collect::<String>()).unwrap_or_default());
        let url = el.select(&url_sel).next()
            .and_then(|a| a.value().attr("href"))
            .map(|s| s.to_string())
            .or_else(|| el.select(&title_sel).next().and_then(|a| a.value().attr("href")).map(|s| s.to_string()))
            .unwrap_or_default();
        let content = tidy_text(&el.select(&content_sel).next().map(|c| c.text().collect::<String>()).unwrap_or_default());
        if title.is_empty() || url.is_empty() { continue; }
        out.push(SearchResult { title, url, content, engine: "searxng-html".into() });
        if out.len() >= limit { break; }
    }
    out
}

fn parse_ddg_html(html: &str, limit: usize) -> Vec<SearchResult> {
    let doc = Html::parse_document(html);
    let result_sel = Selector::parse("div.result, div.web-result").unwrap();
    let title_sel = Selector::parse("a.result__a").unwrap();
    let snippet_sel = Selector::parse("a.result__snippet, .result__snippet, .result__excerpt").unwrap();
    let mut out = Vec::new();
    for el in doc.select(&result_sel) {
        let title_el = match el.select(&title_sel).next() { Some(a) => a, None => continue };
        let title = tidy_text(&title_el.text().collect::<String>());
        let href = title_el.value().attr("href").unwrap_or("");
        let url = decode_uddg(href);
        if title.is_empty() || url.is_empty() { continue; }
        let content = tidy_text(&el.select(&snippet_sel).next()
            .map(|c| c.text().collect::<String>())
            .unwrap_or_default());
        out.push(SearchResult { title, url, content, engine: "duckduckgo".into() });
        if out.len() >= limit { break; }
    }
    out
}

fn parse_bing_html(html: &str, limit: usize) -> Vec<SearchResult> {
    let doc = Html::parse_document(html);
    let result_sel = Selector::parse("li.b_algo").unwrap();
    let title_sel = Selector::parse("h2 a").unwrap();
    let caption_sel = Selector::parse(".b_caption p, .b_lineclamp2").unwrap();
    let mut out = Vec::new();
    for el in doc.select(&result_sel) {
        let title_el = match el.select(&title_sel).next() { Some(a) => a, None => continue };
        let title = tidy_text(&title_el.text().collect::<String>());
        let url = decode_bing_url(title_el.value().attr("href").unwrap_or(""));
        if title.is_empty() || url.is_empty() { continue; }
        let content = tidy_text(&el.select(&caption_sel).next()
            .map(|c| c.text().collect::<String>())
            .unwrap_or_default());
        out.push(SearchResult { title, url, content, engine: "bing".into() });
        if out.len() >= limit { break; }
    }
    out
}

/// DuckDuckGo wraps result links as //duckduckgo.com/l/?uddg=<encoded-url>&rut=...
fn decode_uddg(href: &str) -> String {
    if let Some(qs) = href.split('?').nth(1) {
        for pair in qs.split('&') {
            if let Some(v) = pair.strip_prefix("uddg=") {
                return percent_decode(v);
            }
        }
    }
    if href.starts_with("http") { return href.to_string(); }
    String::new()
}

/// Bing wraps result links as /ck/a?...&u=a1<base64url(url)>&ntb=1
fn decode_bing_url(href: &str) -> String {
    use base64::Engine;
    let href = href.replace("&amp;", "&");
    if let Some(pos) = href.find("u=a1") {
        let encoded = href[pos + 4..].split('&').next().unwrap_or("").trim_end_matches('=');
        if let Ok(bytes) = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(encoded) {
            if let Ok(url) = String::from_utf8(bytes) {
                if url.starts_with("http") { return url; }
            }
        }
    }
    String::new()
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push(h * 16 + l);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

fn tidy_text(s: &str) -> String {
    let mut out = String::new();
    let mut space = false;
    for ch in s.chars() {
        if ch.is_whitespace() {
            space = true;
            continue;
        }
        if space && !out.is_empty() { out.push(' '); }
        space = false;
        out.push(ch);
        if out.chars().count() >= 180 { break; }
    }
    if out.chars().count() >= 180 {
        if let Some(i) = out.rfind(' ') {
            if i > 90 { out.truncate(i); }
        }
        out.push('…');
    }
    out
}

fn urlencode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

// ---- LLM proxy (OpenAI-compatible, avoids webview CORS) ----

#[tauri::command]
async fn llm_chat(base: String, key: String, body: serde_json::Value) -> Result<String, String> {
    let url = format!("{}/chat/completions", base.trim_end_matches('/'));
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client.post(&url)
        .header("Authorization", format!("Bearer {}", key))
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("HTTP {}: {}", status.as_u16(), &text.chars().take(400).collect::<String>()));
    }
    Ok(text)
}

// ---- File read/write for code files ----

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    validate_path_arg(&path)?;
    fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_file(path: String, content: String) -> Result<(), String> {
    validate_path_arg(&path)?;
    if let Some(parent) = PathBuf::from(&path).parent() {
        let _ = fs::create_dir_all(parent);
    }
    fs::write(&path, content).map_err(|e| e.to_string())
}

// ---- Notes file persistence (fallback / import-export) ----

#[tauri::command]
fn list_notes() -> Vec<Note> {
    let d = notes_dir();
    let mut out = Vec::new();
    if let Ok(entries) = fs::read_dir(&d) {
        for e in entries.flatten() {
            let p = e.path();
            if p.extension().and_then(|s| s.to_str()) == Some("md") {
                if let Ok(body) = fs::read_to_string(&p) {
                    let title = p.file_stem().and_then(|s| s.to_str()).unwrap_or("untitled").to_string();
                    let updated = e.metadata().ok().and_then(|m| m.modified().ok()).map(|t| format!("{:?}", t)).unwrap_or_default();
                    out.push(Note { id: title.clone(), title, body, updated });
                }
            }
        }
    }
    out.sort_by(|a, b| b.updated.cmp(&a.updated));
    out
}

fn safe_note_name(title: &str) -> String {
    let safe: String = title.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect();
    if safe.is_empty() { "untitled".to_string() } else { safe }
}

#[tauri::command]
fn save_note(title: String, body: String) -> Result<String, String> {
    let name = safe_note_name(&title);
    fs::write(notes_dir().join(format!("{}.md", name)), &body).map_err(|e| e.to_string())?;
    Ok(name)
}

#[tauri::command]
fn load_note(title: String) -> Result<String, String> {
    fs::read_to_string(notes_dir().join(format!("{}.md", safe_note_name(&title)))).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_note(title: String) -> Result<(), String> {
    let path = notes_dir().join(format!("{}.md", safe_note_name(&title)));
    if path.exists() { fs::remove_file(&path).map_err(|e| e.to_string())?; }
    Ok(())
}

#[tauri::command]
fn data_dir() -> String {
    notes_dir().parent().map(|p| p.to_string_lossy().to_string()).unwrap_or_default()
}

// ---- Native child webviews (real browser pages per tab) ----
// Tabs must not be iframes: many sites refuse framing with X-Frame-Options or
// a frame-ancestors CSP. Each web tab owns a child webview that is positioned
// over the content area and kept alive while the tab exists.

#[cfg(desktop)]
fn logical_rect(x: f64, y: f64, width: f64, height: f64) -> tauri::Rect {
    tauri::Rect {
        position: tauri::Position::Logical(LogicalPosition::new(x.max(0.0), y.max(0.0))),
        size: tauri::Size::Logical(LogicalSize::new(width.max(1.0), height.max(1.0))),
    }
}

fn find_webview(app: &tauri::AppHandle, label: &str) -> Result<tauri::Webview, String> {
    app.get_webview(label).ok_or_else(|| format!("webview {label} not found"))
}

fn parse_webview_url(url: &str) -> Result<tauri::Url, String> {
    let parsed = tauri::Url::parse(url).map_err(|e| e.to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err(format!("unsupported url scheme: {}", parsed.scheme()));
    }
    Ok(parsed)
}

#[tauri::command]
async fn webview_create(
    app: tauri::AppHandle,
    label: String,
    url: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    visible: bool,
) -> Result<(), String> {
    #[cfg(not(desktop))]
    {
        let _ = (app, label, url, x, y, width, height, visible);
        return Err(CHILD_WEBVIEW_REQUIRES_DESKTOP.into());
    }
    #[cfg(desktop)]
    {
        validate_webview_label(&label)?;
        finite_coord("x", x)?;
        finite_coord("y", y)?;
        finite_coord("width", width)?;
        finite_coord("height", height)?;
    let parsed = parse_webview_url(&url)?;

    if let Some(existing) = app.get_webview(&label) {
        let current = existing.url().map(|u| u.to_string()).unwrap_or_default();
        if current != parsed.to_string() {
            let _ = existing.navigate(parsed);
        }
        existing.set_bounds(logical_rect(x, y, width, height)).map_err(|e| e.to_string())?;
        let visibility = if visible { existing.show() } else { existing.hide() };
        visibility.map_err(|e| e.to_string())?;
        return Ok(());
    }

    let window = app.get_window("main").ok_or_else(|| "main window not found".to_string())?;
    let page_app = app.clone();
    let page_label = label.clone();
    let title_app = app.clone();
    let title_label = label.clone();
    let new_window_app = app.clone();
    let download_app = app.clone();

    let builder = WebviewBuilder::new(&label, WebviewUrl::External(parsed))
        .on_page_load(move |_webview, payload| {
            let _ = page_app.emit_to("main", "topos:webview-page", serde_json::json!({
                "label": page_label,
                "url": payload.url().to_string(),
                "phase": format!("{:?}", payload.event()),
            }));
        })
        .on_document_title_changed(move |_webview, title| {
            let _ = title_app.emit_to("main", "topos:webview-title", serde_json::json!({
                "label": title_label,
                "title": title,
            }));
        })
        .on_new_window(move |url, _features| {
            let _ = new_window_app.emit_to("main", "topos:webview-new-window", serde_json::json!({
                "url": url.to_string(),
            }));
            NewWindowResponse::Deny
        })
        .on_download(move |_webview, event| {
            match event {
                DownloadEvent::Requested { url, destination } => {
                    if let Some(dir) = dirs::download_dir() {
                        let _ = fs::create_dir_all(&dir);
                        let name = url.path_segments()
                            .and_then(|mut parts| parts.next_back())
                            .filter(|name| !name.is_empty())
                            .unwrap_or("download");
                        let safe: String = name.chars()
                            .map(|c| if c.is_alphanumeric() || "._- ".contains(c) { c } else { '_' })
                            .collect();
                        *destination = dir.join(if safe.trim().is_empty() { "download".into() } else { safe });
                    }
                    let _ = download_app.emit_to("main", "topos:download", serde_json::json!({
                        "phase": "requested",
                        "url": url.to_string(),
                    }));
                }
                DownloadEvent::Finished { url, path, success } => {
                    let _ = download_app.emit_to("main", "topos:download", serde_json::json!({
                        "phase": "finished",
                        "url": url.to_string(),
                        "path": path.map(|p| p.to_string_lossy().to_string()),
                        "success": success,
                    }));
                }
                _ => {}
            }
            true
        });

    let webview = window
        .add_child(builder, LogicalPosition::new(x.max(0.0), y.max(0.0)), LogicalSize::new(width.max(1.0), height.max(1.0)))
        .map_err(|e| e.to_string())?;
    let visibility = if visible { webview.show() } else { webview.hide() };
    visibility.map_err(|e| e.to_string())?;
    Ok(())
    }
}

#[tauri::command]
fn webview_navigate(app: tauri::AppHandle, label: String, url: String) -> Result<(), String> {
    validate_webview_label(&label)?;
    let webview = find_webview(&app, &label)?;
    webview.navigate(parse_webview_url(&url)?).map_err(|e| e.to_string())
}

#[tauri::command]
fn webview_set_bounds(app: tauri::AppHandle, label: String, x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
    #[cfg(not(desktop))]
    {
        let _ = (app, label, x, y, width, height);
        return Err(CHILD_WEBVIEW_REQUIRES_DESKTOP.into());
    }
    #[cfg(desktop)]
    {
        validate_webview_label(&label)?;
        finite_coord("x", x)?;
        finite_coord("y", y)?;
        finite_coord("width", width)?;
        finite_coord("height", height)?;
        find_webview(&app, &label)?.set_bounds(logical_rect(x, y, width, height)).map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn webview_show(app: tauri::AppHandle, label: String) -> Result<(), String> {
    #[cfg(not(desktop))]
    {
        let _ = (app, label);
        return Err(CHILD_WEBVIEW_REQUIRES_DESKTOP.into());
    }
    #[cfg(desktop)]
    {
        validate_webview_label(&label)?;
        find_webview(&app, &label)?.show().map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn webview_hide(app: tauri::AppHandle, label: String) -> Result<(), String> {
    #[cfg(not(desktop))]
    {
        let _ = (app, label);
        return Err(CHILD_WEBVIEW_REQUIRES_DESKTOP.into());
    }
    #[cfg(desktop)]
    {
        validate_webview_label(&label)?;
        find_webview(&app, &label)?.hide().map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn webview_close(app: tauri::AppHandle, label: String) -> Result<(), String> {
    #[cfg(not(desktop))]
    {
        let _ = (app, label);
        return Err(CHILD_WEBVIEW_REQUIRES_DESKTOP.into());
    }
    #[cfg(desktop)]
    {
        validate_webview_label(&label)?;
        if let Some(webview) = app.get_webview(&label) {
            webview.close().map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[tauri::command]
fn webview_back(app: tauri::AppHandle, label: String) -> Result<(), String> {
    validate_webview_label(&label)?;
    find_webview(&app, &label)?.eval("history.back();").map_err(|e| e.to_string())
}

#[tauri::command]
fn webview_forward(app: tauri::AppHandle, label: String) -> Result<(), String> {
    validate_webview_label(&label)?;
    find_webview(&app, &label)?.eval("history.forward();").map_err(|e| e.to_string())
}

#[tauri::command]
fn webview_reload(app: tauri::AppHandle, label: String) -> Result<(), String> {
    validate_webview_label(&label)?;
    find_webview(&app, &label)?.reload().map_err(|e| e.to_string())
}

#[tauri::command]
fn webview_set_zoom(app: tauri::AppHandle, label: String, scale: f64) -> Result<(), String> {
    validate_webview_label(&label)?;
    finite_coord("scale", scale)?;
    find_webview(&app, &label)?.set_zoom(scale).map_err(|e| e.to_string())
}

fn eval_script_blocking(webview: &tauri::Webview, script: String) -> Result<String, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    webview.eval_with_callback(script, move |result| {
        let _ = tx.send(result);
    }).map_err(|e| e.to_string())?;
    rx.recv_timeout(std::time::Duration::from_secs(3))
        .map_err(|_| "webview script timed out".to_string())
}

fn parse_eval_number(raw: &str) -> f64 {
    raw.trim().trim_matches('"').trim_matches('\'').parse::<f64>().unwrap_or(0.0)
}

fn find_script(query: &str) -> String {
    let quoted = serde_json::to_string(query).unwrap_or_else(|_| "\"\"".into());
    format!(r#"(() => {{
      const q = {quoted};
      document.querySelectorAll('mark[data-topos-find]').forEach((mark) => {{
        const parent = mark.parentNode;
        if (parent) {{ parent.replaceChild(document.createTextNode(mark.textContent || ''), mark); parent.normalize(); }}
      }});
      if (!q) return "0";
      const needle = q.trim().toLowerCase();
      if (!needle) return "0";
      const skip = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION']);
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) {{
        const node = walker.currentNode;
        const tag = node.parentElement && node.parentElement.tagName;
        if (skip.has(tag)) continue;
        if ((node.nodeValue || '').toLowerCase().includes(needle)) nodes.push(node);
      }}
      let count = 0;
      let first = null;
      for (const node of nodes) {{
        const text = node.nodeValue || '';
        const lower = text.toLowerCase();
        let from = 0;
        let at = lower.indexOf(needle, from);
        if (at < 0) continue;
        const fragment = document.createDocumentFragment();
        while (at >= 0 && count < 500) {{
          if (at > from) fragment.appendChild(document.createTextNode(text.slice(from, at)));
          const mark = document.createElement('mark');
          mark.setAttribute('data-topos-find', '1');
          mark.style.cssText = 'background:#ffd76a;color:#111;padding:0 1px;border-radius:2px';
          mark.textContent = text.slice(at, at + needle.length);
          if (!first) first = mark;
          fragment.appendChild(mark);
          count += 1;
          from = at + needle.length;
          at = lower.indexOf(needle, from);
        }}
        if (from < text.length) fragment.appendChild(document.createTextNode(text.slice(from)));
        node.parentNode.replaceChild(fragment, node);
        if (count >= 500) break;
      }}
      if (first) first.scrollIntoView({{ block: 'center', inline: 'nearest' }});
      return String(count);
    }})()"#)
}

#[tauri::command]
async fn webview_find(app: tauri::AppHandle, label: String, query: String) -> Result<usize, String> {
    validate_webview_label(&label)?;
    let webview = find_webview(&app, &label)?;
    let raw = eval_script_blocking(&webview, find_script(&query))?;
    Ok(parse_eval_number(&raw).max(0.0) as usize)
}

#[tauri::command]
async fn webview_get_scroll(app: tauri::AppHandle, label: String) -> Result<f64, String> {
    validate_webview_label(&label)?;
    let webview = find_webview(&app, &label)?;
    let raw = eval_script_blocking(&webview, "String(Math.max(0, window.scrollY || document.documentElement.scrollTop || 0))".into())?;
    Ok(parse_eval_number(&raw))
}

#[tauri::command]
fn webview_set_scroll(app: tauri::AppHandle, label: String, y: f64) -> Result<(), String> {
    validate_webview_label(&label)?;
    finite_coord("y", y)?;
    find_webview(&app, &label)?
        .eval(format!("window.scrollTo(0, {});", y.max(0.0).round()))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn webview_url(app: tauri::AppHandle, label: String) -> Result<String, String> {
    validate_webview_label(&label)?;
    find_webview(&app, &label)?.url().map(|url| url.to_string()).map_err(|e| e.to_string())
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_note_titles() {
        assert_eq!(safe_note_name("../../etc/passwd"), "______etc_passwd");
        assert_eq!(safe_note_name(""), "untitled");
        assert_eq!(safe_note_name("a b/c"), "a_b_c");
        assert_eq!(safe_note_name("release-notes_1"), "release-notes_1");
    }

    #[test]
    fn parses_duckduckgo_html() {
        let html = r#"
            <div class="result results_links web-result">
              <div class="result__body">
                <h2 class="result__title">
                  <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FParis&amp;rut=abc">Paris - Wikipedia</a>
                </h2>
                <a class="result__snippet">Paris is the capital and most populous city of France.</a>
              </div>
            </div>
        "#;
        let out = parse_ddg_html(html, 10);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].title, "Paris - Wikipedia");
        assert_eq!(out[0].url, "https://en.wikipedia.org/wiki/Paris");
        assert_eq!(out[0].engine, "duckduckgo");
        assert!(out[0].content.contains("capital"));
    }

    #[test]
    fn parses_bing_html() {
        let html = r#"
            <li class="b_algo" data-id iid=SERP.5338>
              <h2><a href="https://www.bing.com/ck/a?&amp;&amp;p=x&amp;u=a1aHR0cHM6Ly93d3cuY2FwaXRhbGZtLmNvbS8&amp;ntb=1"><strong>Capital</strong> - Radio</a></h2>
              <div class="b_caption"><p class="b_lineclamp2">The UK's No.1 Hit Music Station.</p></div>
            </li>
        "#;
        let out = parse_bing_html(html, 10);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].title, "Capital - Radio");
        assert_eq!(out[0].url, "https://www.capitalfm.com/");
        assert_eq!(out[0].engine, "bing");
        assert!(out[0].content.contains("Hit Music"));
    }

    #[test]
    fn parses_searx_html() {
        let html = r#"
            <article class="result">
              <h3><a href="https://example.org/page">Example Page</a></h3>
              <p class="content">A useful snippet.</p>
              <div class="url_wrapper"><span class="url">https://example.org/page</span></div>
            </article>
        "#;
        let out = parse_searx_html(html, 10);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].title, "Example Page");
        assert_eq!(out[0].engine, "searxng-html");
    }

    #[test]
    fn parses_google_html_without_crossing_snippets() {
        let html = r#"
            <div>
              <div class="g">
                <a href="/url?q=https%3A%2F%2Fa.example%2F1&amp;sa=U"><h3>First result</h3></a>
                <div class="VwiC3b">Snippet one.</div>
                <div>People also ask junk</div>
              </div>
              <div class="g">
                <a href="/url?q=https%3A%2F%2Fb.example%2F2&amp;sa=U"><h3>Second result</h3></a>
                <div class="VwiC3b">Snippet two.</div>
              </div>
              <h3>Images</h3>
            </div>
        "#;
        let out = parse_google_html(html, 8);
        assert_eq!(out.len(), 2);
        assert_eq!(out[0].title, "First result");
        assert_eq!(out[0].url, "https://a.example/1");
        assert_eq!(out[0].content, "Snippet one.");
        assert_eq!(out[1].title, "Second result");
        assert_eq!(out[1].url, "https://b.example/2");
        assert_eq!(out[1].content, "Snippet two.");
        assert!(!out[0].content.contains("junk"));
        assert!(!out[0].content.contains("Second"));
    }

    #[test]
    fn tidy_text_collapses_space_and_clips() {
        assert_eq!(tidy_text("  hello   world \n"), "hello world");
        let long = tidy_text(&"word ".repeat(80));
        assert!(long.ends_with('…'));
        assert!(long.chars().count() <= 181);
        assert!(!long.contains("  "));
    }

    #[test]
    fn decodes_encoded_urls() {
        assert_eq!(decode_uddg("//duckduckgo.com/l/?uddg=https%3A%2F%2Fa.b%2Fx%3Fy%3D1&rut=z"), "https://a.b/x?y=1");
        assert_eq!(decode_bing_url("https://www.bing.com/ck/a?u=a1aHR0cHM6Ly9leGFtcGxlLmNvbS8&ntb=1"), "https://example.com/");
        assert_eq!(percent_decode("a%20b%2Bc"), "a b+c");
        assert_eq!(decode_google_url("/url?q=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1&sa=U"), "https://example.com/a?b=1");
        assert_eq!(decode_google_url("https://example.com/direct"), "https://example.com/direct");
        assert_eq!(decode_google_url(""), "");
    }

    #[test]
    fn merges_search_results_without_duplicate_destinations() {
        let mut merged = vec![SearchResult {
            title: "Google".into(),
            url: "https://www.example.com/a/".into(),
            content: "one".into(),
            engine: "google".into(),
        }];
        merge_results(&mut merged, vec![
            SearchResult { title: "Duplicate".into(), url: "https://example.com/a".into(), content: "dup".into(), engine: "ddg".into() },
            SearchResult { title: "Second".into(), url: "https://example.com/b?x=1#frag".into(), content: "two".into(), engine: "ddg".into() },
            SearchResult { title: "Empty".into(), url: "".into(), content: "skip".into(), engine: "bing".into() },
        ], 10);
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[1].url, "https://example.com/b?x=1#frag");
        assert_eq!(normalize_result_url("https://WWW.Example.com/a/#x"), "https://example.com/a");
        assert_eq!(normalize_result_url("not a url/"), "not a url");
    }

    #[test]
    fn caps_merged_results_at_the_limit() {
        let mut merged = Vec::new();
        let incoming = (0..5).map(|i| SearchResult {
            title: format!("R{i}"), url: format!("https://example.com/{i}"), content: String::new(), engine: "google".into(),
        }).collect();
        merge_results(&mut merged, incoming, 3);
        assert_eq!(merged.len(), 3);
    }

    #[test]
    fn parses_google_html_pages() {
        let html = r#"
            <div><a href="/url?q=https%3A%2F%2Fexample.com%2Fone&sa=U"><h3>One</h3></a>
            <div class="VwiC3b">First snippet.</div></div>
            <div><a href="https://example.org/two"><h3>Two</h3></a></div>
        "#;
        let out = parse_google_html(html, 10);
        assert_eq!(out.len(), 2);
        assert_eq!(out[0].title, "One");
        assert_eq!(out[0].url, "https://example.com/one");
        assert_eq!(out[0].content, "First snippet.");
        assert_eq!(out[1].url, "https://example.org/two");
        assert_eq!(out[0].engine, "google");
    }

    #[test]
    fn parses_eval_numbers_from_webview_callbacks() {
        assert_eq!(parse_eval_number("42"), 42.0);
        assert_eq!(parse_eval_number("\"17.5\""), 17.5);
        assert_eq!(parse_eval_number("bad"), 0.0);
        assert!(find_script("a \"quoted\" query").contains("a \\\"quoted\\\" query"));
    }

    #[test]
    fn child_webview_commands_name_the_desktop_requirement() {
        assert!(CHILD_WEBVIEW_REQUIRES_DESKTOP.contains("desktop"));
        assert_eq!(cfg!(desktop), cfg!(not(any(target_os = "android", target_os = "ios"))));
    }

    #[test]
    fn rejects_non_http_webview_urls() {
        assert!(parse_webview_url("https://example.com").is_ok());
        assert!(parse_webview_url("file:///etc/passwd").is_err());
        assert!(parse_webview_url("javascript:alert(1)").is_err());
    }

    #[test]
    fn validates_webview_labels() {
        assert!(validate_webview_label("main-content").is_ok());
        assert!(validate_webview_label("tab_0").is_ok());
        assert!(validate_webview_label("").is_err());
        assert!(validate_webview_label("   ").is_err());
        assert!(validate_webview_label("tab\nmain").is_err());
        assert!(validate_webview_label("tab\tmain").is_err());
        assert!(validate_webview_label("tab\u{0}main").is_err());
    }

    #[test]
    fn label_errors_name_the_argument() {
        let err = validate_webview_label("").unwrap_err();
        assert!(err.contains("label"), "error must name the argument: {err}");
        let err = validate_webview_label("a b").unwrap_err();
        assert!(err.contains("label"), "error must name the argument: {err}");
        let err = validate_webview_label("a\u{7}b").unwrap_err();
        assert!(err.contains("label"), "error must name the argument: {err}");
    }

    #[test]
    fn rejects_non_finite_coordinates() {
        assert!(finite_coord("x", 0.0).is_ok());
        assert!(finite_coord("width", 1.5).is_ok());
        assert!(finite_coord("scale", 128.0).is_ok());
        assert!(finite_coord("x", f64::NAN).is_err());
        assert!(finite_coord("y", f64::INFINITY).is_err());
        assert!(finite_coord("height", f64::NEG_INFINITY).is_err());
    }

    #[test]
    fn coordinate_errors_name_the_argument() {
        let err = finite_coord("width", f64::NAN).unwrap_err();
        assert!(err.contains("width"), "error must name the argument: {err}");
        let err = finite_coord("scale", f64::INFINITY).unwrap_err();
        assert!(err.contains("scale"), "error must name the argument: {err}");
        let err = finite_coord("y", f64::NEG_INFINITY).unwrap_err();
        assert!(err.contains("y"), "error must name the argument: {err}");
    }

    #[test]
    fn validates_path_arguments() {
        assert!(validate_path_arg("C:\\notes\\a.md").is_ok());
        assert!(validate_path_arg("relative/path.md").is_ok());
        assert!(validate_path_arg("").is_err());
        assert!(validate_path_arg("   ").is_err());
        assert!(validate_path_arg("a\u{0}b").is_err());
    }

    #[test]
    fn path_errors_name_the_argument() {
        let err = validate_path_arg("").unwrap_err();
        assert!(err.contains("path"), "error must name the argument: {err}");
        let err = validate_path_arg("a\u{0}b").unwrap_err();
        assert!(err.contains("path"), "error must name the argument: {err}");
        let err = validate_path_arg("  ").unwrap_err();
        assert!(err.contains("path"), "error must name the argument: {err}");
    }

    /// Live end-to-end verification. Run with: cargo test live_search -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn live_search() {
        let out = web_search("rust programming language".into(), "https://searx.be".into(), Some("google".into()), Some(5)).await.unwrap();
        assert!(!out.is_empty(), "search returned no results");
        for r in &out { println!("[{}] {} -> {}", r.engine, r.title, r.url); }
    }
}

// ---- Native app + tray menus ----
// Native menus are intentionally generic: they forward stable command ids to
// the frontend, where the DOM menu, palette and native menu share one runner.
// The styled DOM menu remains the primary menu for Borders fidelity.

#[cfg(desktop)]
fn emit_menu_id(app: &tauri::AppHandle, id: &str) {
    use tauri::Emitter;
    let _ = app.emit("topos:native-menu", serde_json::json!({ "id": id }));
}

#[cfg(desktop)]
fn build_native_menus(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::menu::{IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
    use tauri::Manager;

    let cmd = |id: &'static str, text: &'static str, key: Option<&'static str>| {
        MenuItem::with_id(app, id, text, true, key)
    };

    let app_menu = Submenu::with_items(app, "Topos", true, &[
        &PredefinedMenuItem::about(app, Some("About Topos"), None)? as &dyn IsMenuItem<_>,
        &PredefinedMenuItem::separator(app)?,
        &PredefinedMenuItem::quit(app, Some("Quit"))?,
    ])?;

    let file_menu = Submenu::with_items(app, "File", true, &[
        &cmd("tab.new", "New tab", Some("Ctrl+T"))?,
        &cmd("ide.new-page", "New page", Some("Ctrl+Alt+N"))?,
        &cmd("note.new", "New note from selection", Some("Ctrl+N"))?,
        &cmd("canvas.run", "Open canvas", None)?,
        &PredefinedMenuItem::separator(app)?,
        &cmd("settings.open", "Settings…", Some("Ctrl+Shift+A"))?,
        &cmd("extensions.open", "Extensions & grants", None)?,
    ])?;

    let view_menu = Submenu::with_items(app, "View", true, &[
        &cmd("theme.toggle", "Cycle theme", Some("Ctrl+Shift+E"))?,
        &cmd("summary.toggle", "AI summary", Some("Ctrl+Shift+I"))?,
        &cmd("window.snap.left", "Snap window left", Some("Ctrl+Alt+Left"))?,
        &cmd("window.snap.right", "Snap window right", Some("Ctrl+Alt+Right"))?,
        &cmd("omnibox.focus", "Focus address bar", Some("Ctrl+L"))?,
        &cmd("find.in.page", "Find in page", Some("Ctrl+F"))?,
        &cmd("shell.sidebar.toggle", "Toggle sidebar", Some("Ctrl+Shift+B"))?,
        &cmd("shell.bottombar.toggle", "Toggle bottom bar", Some("Ctrl+B"))?,
        &cmd("contrast.toggle", "High contrast", Some("Ctrl+Shift+H"))?,
        &cmd("motion.toggle", "Reduce motion", Some("Ctrl+Shift+M"))?,
    ])?;

    let nav_menu = Submenu::with_items(app, "Navigate", true, &[
        &cmd("nav.back", "Back", Some("Alt+Left"))?,
        &cmd("nav.forward", "Forward", Some("Alt+Right"))?,
        &cmd("nav.reload", "Reload", Some("Ctrl+R"))?,
        &cmd("nav.home", "Home", Some("Alt+Home"))?,
        &cmd("bookmark.toggle", "Bookmark this page", Some("Ctrl+D"))?,
        &PredefinedMenuItem::separator(app)?,
        &cmd("overlay.close", "Close overlay", None)?,
    ])?;

    let design_menu = Submenu::with_items(app, "Design", true, &[
        &cmd("design.open", "Design settings…", Some("Ctrl+Shift+D"))?,
        &cmd("palette.open", "Command palette", Some("Ctrl+K"))?,
    ])?;

    let menu = Menu::with_items(app, &[
        &app_menu as &dyn IsMenuItem<_>,
        &file_menu,
        &view_menu,
        &nav_menu,
        &design_menu,
    ])?;
    app.set_menu(menu)?;

    app.on_menu_event(|handle, event| {
        emit_menu_id(handle, event.id().as_ref());
    });

    // Tray uses the bundled window icon; no extra image asset or feature.
    if let Some(icon) = app.default_window_icon().cloned() {
        use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
        let tray_menu = Menu::with_items(app, &[
            &cmd("theme.toggle", "Cycle theme", None)? as &dyn IsMenuItem<_>,
            &cmd("omnibox.focus", "Search", None)?,
            &cmd("settings.open", "Settings", None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, Some("Quit Topos"))?,
        ])?;
        let _tray = TrayIconBuilder::new()
            .icon(icon)
            .tooltip("Topos")
            .menu(&tray_menu)
            .on_menu_event(|handle, event| {
                emit_menu_id(handle, event.id().as_ref());
            })
            .on_tray_icon_event(|tray, event| {
                if let TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } = event
                {
                    if let Some(window) = tray.app_handle().get_webview_window("main") {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
            })
            .build(app)?;
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            web_search, llm_chat, read_file, write_file,
            list_notes, save_note, load_note, delete_note, data_dir,
            webview_create, webview_navigate, webview_set_bounds, webview_show,
            webview_hide, webview_close, webview_back, webview_forward, webview_reload,
            webview_set_zoom, webview_find, webview_get_scroll, webview_set_scroll, webview_url
        ])
        .setup(|app| {
            #[cfg(desktop)]
            {
                let handle = app.handle().clone();
                build_native_menus(&handle)?;
            }
            #[cfg(not(desktop))]
            {
                let _ = app;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
