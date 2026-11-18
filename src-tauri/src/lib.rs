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

// ---- Web search (SearXNG, JSON first, HTML fallback) ----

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

#[tauri::command]
async fn web_search(query: String, instance: String, limit: Option<usize>) -> Result<Vec<SearchResult>, String> {
    let limit = limit.unwrap_or(20).min(50);
    let base = instance.trim_end_matches('/');
    let client = reqwest::Client::builder()
        .user_agent(concat!("topos/", env!("CARGO_PKG_VERSION")))
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| e.to_string())?;

    // Try JSON API first.
    let json_url = format!("{}/search?q={}&format=json", base, urlencode(&query));
    if let Ok(resp) = client.get(&json_url).send().await {
        if resp.status().is_success() {
            if let Some(ct) = resp.headers().get("content-type").map(|v| v.to_str().unwrap_or("").to_string()) {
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

    // Fallback: parse the HTML results page.
    let html_url = format!("{}/search?q={}", base, urlencode(&query));
    let resp = client.get(&html_url).send().await.map_err(|e| e.to_string())?;
    let html = resp.text().await.map_err(|e| e.to_string())?;
    Ok(parse_searx_html(&html, limit))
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
            .unwrap_or_default();
        let content = el.select(&content_sel).next().map(|c| c.text().collect::<String>()).unwrap_or_default().trim().to_string();
        if title.is_empty() || url.is_empty() { continue; }
        out.push(SearchResult { title, url, content, engine: "searxng-html".into() });
        if out.len() >= limit { break; }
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
