use serde::{Deserialize, Serialize};
use scraper::{Html, Selector};
use std::fs;
use std::path::PathBuf;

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

/// Search the internet. Tries the configured SearXNG instance first (JSON API,
/// then HTML scrape), then falls back to DuckDuckGo HTML and Bing HTML. The
/// `engine` field on each result identifies which provider produced it.
#[tauri::command]
async fn web_search(query: String, instance: String, limit: Option<usize>) -> Result<Vec<SearchResult>, String> {
    let limit = limit.unwrap_or(20).min(50);
    let client = reqwest::Client::builder()
        .user_agent(BROWSER_UA)
        .timeout(std::time::Duration::from_secs(12))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .map_err(|e| e.to_string())?;

    // 1) Configured SearXNG instance — JSON API first.
    let base = instance.trim_end_matches('/');
    let json_url = format!("{}/search?q={}&format=json", base, urlencode(&query));
    if let Ok(resp) = client.get(&json_url).send().await {
        if resp.status().is_success() {
            if let Some(ct) = resp.headers().get("content-type").and_then(|v| v.to_str().ok()) {
                if ct.contains("json") {
                    if let Ok(data) = resp.json::<SearxJson>().await {
                        let out: Vec<SearchResult> = data.results.unwrap_or_default().into_iter().take(limit).map(|r| SearchResult {
                            title: r.title.unwrap_or_default(),
                            url: r.url.unwrap_or_default(),
                            content: r.content.unwrap_or_default(),
                            engine: r.engine.unwrap_or_else(|| "searxng".into()),
                        }).collect();
                        if !out.is_empty() { return Ok(out); }
                    }
                }
            }
        }
    }

    // 2) SearXNG HTML scrape (many public instances disable JSON).
    let searx_url = format!("{}/search?q={}", base, urlencode(&query));
    if let Ok(resp) = client.get(&searx_url).send().await {
        if let Ok(html) = resp.text().await {
            let out = parse_searx_html(&html, limit);
            if !out.is_empty() { return Ok(out); }
        }
    }

    // 3) DuckDuckGo HTML endpoint.
    let ddg_url = format!("https://html.duckduckgo.com/html/?q={}", urlencode(&query));
    if let Ok(resp) = client.get(&ddg_url).send().await {
        if let Ok(html) = resp.text().await {
            let out = parse_ddg_html(&html, limit);
            if !out.is_empty() { return Ok(out); }
        }
    }

    // 4) Bing HTML — captcha-resistant backstop with no API key.
    let bing_url = format!("https://www.bing.com/search?q={}", urlencode(&query));
    if let Ok(resp) = client.get(&bing_url).send().await {
        if let Ok(html) = resp.text().await {
            let out = parse_bing_html(&html, limit);
            if !out.is_empty() { return Ok(out); }
        }
    }

    Err("no search provider returned results (SearXNG, DuckDuckGo, and Bing were all unavailable or blocked)".into())
}

fn parse_searx_html(html: &str, limit: usize) -> Vec<SearchResult> {
    let doc = Html::parse_document(html);
    let result_sel = Selector::parse("article.result, .result").unwrap();
    let title_sel = Selector::parse("h3 a, a.url_header").unwrap();
    let content_sel = Selector::parse(".content, .result-content").unwrap();
    let url_sel = Selector::parse(".url_wrapper .url, .url, a.url_header").unwrap();
    let mut out = Vec::new();
    for el in doc.select(&result_sel) {
        let title = el.select(&title_sel).next().map(|a| a.text().collect::<String>()).unwrap_or_default().trim().to_string();
        let url = el.select(&url_sel).next()
            .and_then(|a| a.value().attr("href"))
            .map(|s| s.to_string())
            .or_else(|| el.select(&title_sel).next().and_then(|a| a.value().attr("href")).map(|s| s.to_string()))
            .unwrap_or_default();
        let content = el.select(&content_sel).next().map(|c| c.text().collect::<String>()).unwrap_or_default().trim().to_string();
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
        let title = title_el.text().collect::<String>().trim().to_string();
        let href = title_el.value().attr("href").unwrap_or("");
        let url = decode_uddg(href);
        if title.is_empty() || url.is_empty() { continue; }
        let content = el.select(&snippet_sel).next()
            .map(|c| c.text().collect::<String>())
            .unwrap_or_default().trim().to_string();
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
        let title = title_el.text().collect::<String>().trim().to_string();
        let url = decode_bing_url(title_el.value().attr("href").unwrap_or(""));
        if title.is_empty() || url.is_empty() { continue; }
        let content = el.select(&caption_sel).next()
            .map(|c| c.text().collect::<String>())
            .unwrap_or_default().trim().to_string();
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
    fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_file(path: String, content: String) -> Result<(), String> {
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

#[tauri::command]
fn save_note(title: String, body: String) -> Result<String, String> {
    let safe: String = title.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect();
    let name = if safe.is_empty() { "untitled".to_string() } else { safe };
    fs::write(notes_dir().join(format!("{}.md", name)), &body).map_err(|e| e.to_string())?;
    Ok(name)
}

#[tauri::command]
fn load_note(title: String) -> Result<String, String> {
    let safe: String = title.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect();
    fs::read_to_string(notes_dir().join(format!("{}.md", safe))).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_note(title: String) -> Result<(), String> {
    let safe: String = title.chars().map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect();
    let path = notes_dir().join(format!("{}.md", safe));
    if path.exists() { fs::remove_file(&path).map_err(|e| e.to_string())?; }
    Ok(())
}

#[tauri::command]
fn data_dir() -> String {
    notes_dir().parent().unwrap().to_string_lossy().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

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
    fn decodes_encoded_urls() {
        assert_eq!(decode_uddg("//duckduckgo.com/l/?uddg=https%3A%2F%2Fa.b%2Fx%3Fy%3D1&rut=z"), "https://a.b/x?y=1");
        assert_eq!(decode_bing_url("https://www.bing.com/ck/a?u=a1aHR0cHM6Ly9leGFtcGxlLmNvbS8&ntb=1"), "https://example.com/");
        assert_eq!(percent_decode("a%20b%2Bc"), "a b+c");
    }

    /// Live end-to-end verification. Run with: cargo test live_search -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn live_search() {
        let out = web_search("rust programming language".into(), "https://searx.be".into(), Some(5)).await.unwrap();
        assert!(!out.is_empty(), "search returned no results");
        for r in &out { println!("[{}] {} -> {}", r.engine, r.title, r.url); }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            web_search, llm_chat, read_file, write_file,
            list_notes, save_note, load_note, delete_note, data_dir
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
