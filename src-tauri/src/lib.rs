use serde::{Deserialize, Serialize};
use scraper::{ElementRef, Html, Selector};
use std::fs;
use std::future::Future;
use std::path::PathBuf;
use std::time::Duration;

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

/// Chosen provider, one alternate raced with it, then a single fallback.
/// First non-empty answer wins so a slow engine does not block the page.
fn search_plan(provider: &str) -> [&'static str; 3] {
    match provider {
        "duckduckgo" | "ddg" => ["ddg", "google", "bing"],
        "bing" => ["bing", "ddg", "google"],
        "searxng" | "searx" => ["searxng", "ddg", "google"],
        _ => ["google", "ddg", "bing"],
    }
}

/// Search the internet. The chosen provider is raced against one alternate.
/// The `engine` field on each result identifies which provider answered.
#[tauri::command]
async fn web_search(query: String, instance: String, provider: Option<String>, limit: Option<usize>) -> Result<Vec<SearchResult>, String> {
    let limit = limit.unwrap_or(8).clamp(1, 12);
    let provider = provider.unwrap_or_else(|| "google".into()).trim().to_lowercase();
    let plan = search_plan(&provider);
    let client = reqwest::Client::builder()
        .user_agent(BROWSER_UA)
        .connect_timeout(Duration::from_secs(2))
        .timeout(Duration::from_secs(4))
        .redirect(reqwest::redirect::Policy::limited(3))
        .build()
        .map_err(|e| e.to_string())?;

    let raced = race_two(
        run_named(&client, plan[0], &query, &instance, limit),
        run_named(&client, plan[1], &query, &instance, limit),
    ).await;
    if let Some(out) = raced {
        if !out.is_empty() { return Ok(out); }
    }
    if let Some(out) = run_named(&client, plan[2], &query, &instance, limit).await {
        if !out.is_empty() { return Ok(out); }
    }

    Err(format!("no search provider returned results (tried {})", plan.join(", ")))
}

async fn run_named(client: &reqwest::Client, name: &str, query: &str, instance: &str, limit: usize) -> Option<Vec<SearchResult>> {
    match name {
        "google" => search_google(client, query, limit).await,
        "ddg" => search_ddg(client, query, limit).await,
        "bing" => search_bing(client, query, limit).await,
        "searxng" => search_searx(client, query, instance, limit).await,
        _ => None,
    }
}

/// Return whichever future yields a non-empty list first. If both are ready,
/// the first one wins. An empty answer keeps waiting for the other.
async fn race_two<A, B>(first: A, second: B) -> Option<Vec<SearchResult>>
where
    A: Future<Output = Option<Vec<SearchResult>>>,
    B: Future<Output = Option<Vec<SearchResult>>>,
{
    let mut first = std::pin::pin!(first);
    let mut second = std::pin::pin!(second);
    let mut first_done = false;
    let mut second_done = false;
    loop {
        tokio::select! {
            biased;
            res = &mut first, if !first_done => {
                first_done = true;
                if let Some(out) = res {
                    if !out.is_empty() { return Some(out); }
                }
            }
            res = &mut second, if !second_done => {
                second_done = true;
                if let Some(out) = res {
                    if !out.is_empty() { return Some(out); }
                }
            }
        }
        if first_done && second_done { return None; }
    }
}

/// Google web results. Uses the `udm=14` web-only filter (no AI overview) and a
/// desktop UA. Google sometimes returns a consent/JS shell with no <h3>; in
/// that case we return None so the fallback chain continues.
async fn search_google(client: &reqwest::Client, query: &str, limit: usize) -> Option<Vec<SearchResult>> {
    let url = format!("https://www.google.com/search?q={}&udm=14&num={}&hl=en", urlencode(query), limit);
    let resp = client.get(&url)
        .header("Accept-Language", "en-US,en;q=0.9")
        .header("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
        .send().await.ok()?;
    if !resp.status().is_success() { return None; }
    let html = resp.text().await.ok()?;
    let out = parse_google_html(&html, limit);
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
    fn search_plan_races_the_chosen_provider() {
        assert_eq!(search_plan("google"), ["google", "ddg", "bing"]);
        assert_eq!(search_plan("auto"), ["google", "ddg", "bing"]);
        assert_eq!(search_plan("duckduckgo"), ["ddg", "google", "bing"]);
        assert_eq!(search_plan("bing"), ["bing", "ddg", "google"]);
        assert_eq!(search_plan("searxng"), ["searxng", "ddg", "google"]);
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

fn emit_menu_id(app: &tauri::AppHandle, id: &str) {
    use tauri::Emitter;
    let _ = app.emit("topos:native-menu", serde_json::json!({ "id": id }));
}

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
        &cmd("note.new", "New note from selection", Some("Ctrl+N"))?,
        &cmd("canvas.run", "Open canvas", None)?,
        &PredefinedMenuItem::separator(app)?,
        &cmd("settings.open", "Settings…", Some("Ctrl+Shift+A"))?,
        &cmd("extensions.open", "Extensions & grants", None)?,
    ])?;

    let view_menu = Submenu::with_items(app, "View", true, &[
        &cmd("theme.toggle", "Cycle theme", Some("Ctrl+Shift+E"))?,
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
            list_notes, save_note, load_note, delete_note, data_dir
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            build_native_menus(&handle)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
