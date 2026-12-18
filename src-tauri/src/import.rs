//! Manuscript import from .txt, .md and .docx.
use crate::{js, project, text};
use serde_json::{json, Value};
use std::io::Read;
use std::path::Path;

/// (chapter title, [(scene title, body)])
type Parsed = (String, Vec<(String, String)>);

fn lines_of(raw: &str) -> String {
    raw.trim_start_matches('\u{feff}').replace("\r\n", "\n")
}

fn parse_text(raw: &str, name: &str) -> Parsed {
    let raw = lines_of(raw);
    let breaks = regex::Regex::new(r"\n\s*(?:\*\s*\*\s*\*|---|___|###)\s*\n").unwrap();
    let parts: Vec<&str> = breaks.split(&raw).collect();
    let single = parts.len() == 1;
    let mut scenes: Vec<(String, String)> = parts
        .iter()
        .enumerate()
        .filter(|(_, part)| !part.trim().is_empty())
        .map(|(i, part)| {
            let title = if single { name.to_string() } else { format!("Scene {}", i + 1) };
            (title, part.trim().to_string())
        })
        .collect();
    if scenes.is_empty() && !raw.trim().is_empty() {
        scenes.push((name.to_string(), raw.trim().to_string()));
    }
    (name.to_string(), scenes)
}

fn parse_markdown(raw: &str, name: &str) -> Parsed {
    let raw = lines_of(raw);
    let mut chapter = name.to_string();
    let mut scenes: Vec<(String, String)> = vec![];
    let mut title = "Scene 1".to_string();
    let mut body: Vec<&str> = vec![];
    let flush = |scenes: &mut Vec<(String, String)>, title: &str, body: &[&str]| {
        let text = body.join("\n").trim().to_string();
        if !text.is_empty() {
            scenes.push((title.to_string(), text));
        }
    };
    for line in raw.lines() {
        let trimmed = line.trim();
        if let Some(heading) = trimmed.strip_prefix("# ") {
            chapter = heading.trim().to_string();
        } else if trimmed.starts_with("## ") || trimmed == "* * *" || trimmed == "---" {
            flush(&mut scenes, &title, &body);
            body.clear();
            title = match trimmed.strip_prefix("## ") {
                Some(heading) => heading.trim().to_string(),
                None => format!("Scene {}", scenes.len() + 1),
            };
        } else {
            body.push(line);
        }
    }
    flush(&mut scenes, &title, &body);
    if scenes.is_empty() && !raw.trim().is_empty() {
        scenes.push((name.to_string(), raw.trim().to_string()));
    }
    (chapter, scenes)
}

fn parse_document_xml(xml: &str, name: &str) -> Parsed {
    let paragraph = regex::Regex::new(r"(?s)<w:p(?:\s[^>]*)?>.*?</w:p>").unwrap();
    let run = regex::Regex::new(r"(?s)<w:t(?:\s[^>]*)?>(.*?)</w:t>").unwrap();
    let paragraphs: Vec<String> = paragraph
        .find_iter(xml)
        .map(|p| {
            run.captures_iter(p.as_str())
                .map(|c| c[1].to_string())
                .collect::<String>()
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&apos;", "'")
                .replace("&amp;", "&")
                .trim()
                .to_string()
        })
        .filter(|t| !t.is_empty())
        .collect();

    let mut scenes: Vec<(String, String)> = vec![];
    let mut lines: Vec<String> = vec![];
    for p in paragraphs {
        if matches!(p.as_str(), "* * *" | "***" | "---") {
            if !lines.is_empty() {
                scenes.push((format!("Scene {}", scenes.len() + 1), lines.join("\n\n")));
                lines.clear();
            }
        } else {
            lines.push(p);
        }
    }
    if !lines.is_empty() {
        let title = if scenes.is_empty() { name.to_string() } else { format!("Scene {}", scenes.len() + 1) };
        scenes.push((title, lines.join("\n\n")));
    }
    (name.to_string(), scenes)
}

fn parse_docx(path: &Path, name: &str) -> Result<Parsed, String> {
    let file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut zip = zip::ZipArchive::new(file).map_err(|_| "Invalid DOCX format.".to_string())?;
    let entry = zip.by_name("word/document.xml").map_err(|_| "Invalid DOCX format: word/document.xml missing.")?;
    let mut xml = String::new();
    // A manuscript is far below this; it only stops a crafted archive from filling memory.
    entry.take(256 * 1024 * 1024).read_to_string(&mut xml).map_err(|e| e.to_string())?;
    Ok(parse_document_xml(&xml, name))
}

pub fn import_file(project_path: &Path, options: &Value) -> Result<Value, String> {
    let file = Path::new(js::s(options, "filePath"));
    if !file.is_file() {
        return Err(format!("Import source file not found: {}", file.display()));
    }
    let extension = file.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    let name = file.file_stem().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let read = || std::fs::read_to_string(file).map_err(|e| format!("Failed to read the file as UTF-8 text: {e}"));
    let (parsed_title, scenes) = match extension.as_str() {
        "txt" => parse_text(&read()?, &name),
        "md" | "markdown" => parse_markdown(&read()?, &name),
        "docx" => parse_docx(file, &name)?,
        other => {
            return Err(format!("Unsupported import format: \".{other}\". Supported formats are .txt, .md, and .docx."))
        }
    };
    if scenes.is_empty() {
        return Err("The selected file contains no readable text content to import.".into());
    }

    let mut chapter_title = [parsed_title.as_str(), name.as_str()]
        .into_iter()
        .find(|t| !t.is_empty())
        .unwrap_or("Imported Chapter")
        .to_string();
    let mut chapter_id = js::s(options, "targetChapterId").to_string();
    if chapter_id.is_empty() {
        let chapter = project::create_chapter(project_path, &chapter_title)?;
        chapter_id = js::s(&chapter, "id").to_string();
        chapter_title = js::s(&chapter, "title").to_string();
    } else {
        let loaded = project::load(&project_path.to_string_lossy())?;
        if let Some(existing) = js::arr(&loaded, "chapters").iter().find(|c| js::s(c, "id") == chapter_id) {
            chapter_title = js::s(existing, "title").to_string();
        }
    }

    let mut words = 0;
    for (title, body) in &scenes {
        let title = if title.is_empty() { "Imported Scene" } else { title };
        let mut scene = project::create_scene(project_path, &chapter_id, title, "", "draft")?;
        scene["body"] = body.clone().into();
        scene["content"] = text::doc_from_text(body);
        project::update_scene(project_path, &scene)?;
        words += text::word_count(body);
    }
    Ok(json!({ "chapterTitle": chapter_title, "sceneCount": scenes.len(), "wordCount": words }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_text_on_scene_breaks() {
        let (title, scenes) = parse_text("bir\r\n* * *\r\niki", "Ad");
        assert_eq!(title, "Ad");
        assert_eq!(scenes, vec![("Scene 1".into(), "bir".into()), ("Scene 2".into(), "iki".into())]);
    }

    #[test]
    fn markdown_headings_become_chapter_and_scenes() {
        let (title, scenes) = parse_markdown("# Bölüm\n## Giriş\nmetin\n## Son\nbitti", "Ad");
        assert_eq!(title, "Bölüm");
        assert_eq!(scenes[0], ("Giriş".into(), "metin".into()));
        assert_eq!(scenes[1], ("Son".into(), "bitti".into()));
    }

    #[test]
    fn reads_word_paragraphs() {
        let xml = r#"<w:p><w:r><w:t xml:space="preserve">A &amp; </w:t></w:r><w:r><w:t>B</w:t></w:r></w:p><w:p/><w:p><w:r><w:t>***</w:t></w:r></w:p><w:p><w:r><w:t>C</w:t></w:r></w:p>"#;
        let (_, scenes) = parse_document_xml(xml, "Ad");
        assert_eq!(scenes.iter().map(|s| s.1.as_str()).collect::<Vec<_>>(), vec!["A & B", "C"]);
    }
}
