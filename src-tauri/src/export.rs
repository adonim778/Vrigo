//! Manuscript export: EPUB 3, DOCX, PDF and Fountain.
use crate::{commands, fsx, history, js, project};
use serde_json::{json, Value};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

type Chapters = Vec<(Value, Vec<Value>)>;

const BREAK_DIV: &str = r#"<div class="scene-break" style="text-align: center; margin: 2em 0; letter-spacing: 0.5em; color: #555;">* * *</div>"#;
const PARAGRAPH: &str = r#"<p style="margin: 0 0 1em 0; text-indent: 1.5em; line-height: 1.8;">"#;

fn esc(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            // Control characters are not allowed in XML documents.
            c if c < ' ' && !matches!(c, '\n' | '\r' | '\t') => {}
            c => out.push(c),
        }
    }
    out
}

fn is_break(line: &str) -> bool {
    matches!(line, "* * *" | "***" | "---")
}

fn paragraphs_of(body: &str) -> Vec<String> {
    body.replace("\r\n", "\n").split("\n\n").map(|p| p.trim().to_string()).collect()
}

fn marks(node: &Value) -> Vec<String> {
    js::arr(node, "marks").iter().map(|m| js::s(m, "type").to_string()).collect()
}

fn node_html(node: &Value) -> String {
    if node["type"] == "text" {
        let mut text = esc(js::s(node, "text"));
        for mark in marks(node) {
            let tag = match mark.as_str() {
                "bold" => "strong",
                "italic" => "em",
                "underline" => "u",
                "strike" => "s",
                "code" => "code",
                _ => continue,
            };
            text = format!("<{tag}>{text}</{tag}>");
        }
        return text;
    }
    if node["type"] == "sceneBreak" {
        return BREAK_DIV.into();
    }
    let inner: String = js::arr(node, "content").iter().map(node_html).collect();
    match js::s(node, "type") {
        "paragraph" => format!("{PARAGRAPH}{}</p>", if inner.is_empty() { "&#160;".into() } else { inner }),
        "heading" => {
            let level = node["attrs"]["level"].as_u64().unwrap_or(2).clamp(1, 6);
            format!(r#"<h{level} style="margin-top: 1.5em; margin-bottom: 0.8em; font-weight: bold;">{inner}</h{level}>"#)
        }
        "blockquote" => format!(
            r#"<blockquote style="margin: 1.5em 2em; font-style: italic; border-left: 3px solid #ccc; padding-left: 1em;">{inner}</blockquote>"#
        ),
        "bulletList" => format!(r#"<ul style="margin: 1em 0; padding-left: 2em;">{inner}</ul>"#),
        "orderedList" => format!(r#"<ol style="margin: 1em 0; padding-left: 2em;">{inner}</ol>"#),
        "listItem" => format!(r#"<li style="margin-bottom: 0.4em;">{inner}</li>"#),
        _ => inner,
    }
}

fn scene_html(scene: &Value) -> String {
    if scene["content"]["type"] == "doc" {
        return node_html(&scene["content"]);
    }
    let body = js::s(scene, "body");
    if body.trim().is_empty() {
        return String::new();
    }
    paragraphs_of(body)
        .iter()
        .map(|p| if is_break(p) { BREAK_DIV.to_string() } else { format!("{PARAGRAPH}{}</p>", esc(p)) })
        .collect::<Vec<_>>()
        .join("\n")
}

const DOCX_BREAK: &str = r#"<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="240" w:after="240"/></w:pPr><w:r><w:t>* * *</w:t></w:r></w:p>"#;
const PAGE_BREAK: &str = r#"<w:p><w:r><w:br w:type="page"/></w:r></w:p>"#;

fn scene_docx(scene: &Value) -> String {
    let mut xml = String::new();
    if scene["content"]["type"] == "doc" && scene["content"]["content"].is_array() {
        for block in js::arr(&scene["content"], "content") {
            let kind = js::s(&block, "type");
            if kind == "sceneBreak" {
                xml.push_str(DOCX_BREAK);
                continue;
            }
            if !matches!(kind, "paragraph" | "heading" | "blockquote") {
                continue;
            }
            let runs: String = js::arr(&block, "content")
                .iter()
                .filter(|item| item["type"] == "text")
                .map(|item| {
                    let marks = marks(item);
                    let has = |m: &str| marks.iter().any(|x| x == m);
                    let mut style = String::new();
                    if has("bold") {
                        style.push_str("<w:b/>");
                    }
                    if has("italic") {
                        style.push_str("<w:i/>");
                    }
                    if has("underline") {
                        style.push_str(r#"<w:u w:val="single"/>"#);
                    }
                    let style = if style.is_empty() { style } else { format!("<w:rPr>{style}</w:rPr>") };
                    format!(r#"<w:r>{style}<w:t xml:space="preserve">{}</w:t></w:r>"#, esc(js::s(item, "text")))
                })
                .collect();
            let properties = match kind {
                "heading" => r#"<w:pStyle w:val="Heading2"/><w:spacing w:before="240" w:after="160"/>"#,
                "blockquote" => r#"<w:ind w:left="720" w:right="720"/><w:spacing w:before="120" w:after="120"/>"#,
                _ => r#"<w:spacing w:after="160" w:line="360" w:lineRule="auto"/><w:ind w:firstLine="360"/>"#,
            };
            xml.push_str(&format!("<w:p><w:pPr>{properties}</w:pPr>{runs}</w:p>\n"));
        }
        return xml;
    }
    for p in paragraphs_of(js::s(scene, "body")).iter().filter(|p| !p.is_empty()) {
        if is_break(p) {
            xml.push_str(DOCX_BREAK);
        } else {
            xml.push_str(&format!(
                "<w:p><w:pPr><w:ind w:firstLine=\"360\"/><w:spacing w:after=\"160\" w:line=\"360\" w:lineRule=\"auto\"/></w:pPr><w:r><w:t xml:space=\"preserve\">{}</w:t></w:r></w:p>\n",
                esc(p)
            ));
        }
    }
    xml
}

struct Book {
    title: String,
    author: String,
    id: String,
}

fn write_zip(path: &Path, files: &[(&str, String)]) -> Result<(), String> {
    let file = fs::File::create(path).map_err(|e| format!("Failed to write {}: {e}", path.display()))?;
    let mut zip = zip::ZipWriter::new(file);
    for (name, content) in files {
        // EPUB requires its `mimetype` entry to be first and uncompressed.
        let options = if *name == "mimetype" {
            zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored)
        } else {
            history::zip_options()
        };
        zip.start_file(*name, options).map_err(|e| e.to_string())?;
        zip.write_all(content.as_bytes()).map_err(|e| e.to_string())?;
    }
    zip.finish().map_err(|e| e.to_string())?;
    Ok(())
}

fn number(options: &Value, key: &str, fallback: f64) -> f64 {
    options[key].as_f64().filter(|v| *v > 0.0).unwrap_or(fallback)
}

fn titles(options: &Value) -> bool {
    options["includeChapterTitles"] != false
}

fn epub(book: &Book, chapters: &Chapters, options: &Value, path: &Path) -> Result<(), String> {
    let family = if js::s(options, "fontFamily") == "sans" { "sans-serif" } else { "serif" };
    let spacing = number(options, "lineSpacing", 1.8);
    let css = format!(
        "body {{ font-family: {family}; line-height: {spacing}; margin: 5%; color: #1a1a1a; }}\n\
         h1.book-title {{ text-align: center; margin-top: 30%; font-size: 2.2em; font-weight: bold; }}\n\
         h2.book-author {{ text-align: center; margin-top: 1em; font-size: 1.3em; font-weight: normal; color: #555; }}\n\
         h2.chapter-title {{ text-align: center; margin-top: 2em; margin-bottom: 1.5em; font-size: 1.6em; page-break-before: always; }}\n\
         p {{ margin: 0 0 1em 0; text-indent: 1.5em; }}\n\
         .scene-break {{ text-align: center; margin: 2em 0; letter-spacing: 0.5em; color: #666; }}\n"
    );
    let page = |title: &str, body: &str| {
        format!(
            "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\" xmlns:epub=\"http://www.idpf.org/2007/ops\">\n<head>\n  <title>{}</title>\n  <link rel=\"stylesheet\" href=\"styles.css\" type=\"text/css\"/>\n</head>\n<body>\n{body}\n</body>\n</html>",
            esc(title)
        )
    };
    let (title, author) = (esc(&book.title), esc(&book.author));
    let title_page = page(
        &book.title,
        &format!("<div style=\"text-align: center; padding-top: 25%;\"><h1 class=\"book-title\">{title}</h1><h2 class=\"book-author\">{author}</h2></div>"),
    );

    let mut pages: Vec<(String, String)> = vec![];
    let (mut manifest, mut spine, mut navigation) = (String::new(), String::new(), String::new());
    for (i, (chapter, scenes)) in chapters.iter().enumerate() {
        let id = format!("chapter_{}", i + 1);
        let name = js::s(chapter, "title");
        let mut body = String::new();
        if titles(options) {
            body.push_str(&format!("<h2 class=\"chapter-title\">{}</h2>\n", esc(name)));
        }
        body.push_str(&scenes.iter().map(scene_html).collect::<Vec<_>>().join("<div class=\"scene-break\">* * *</div>\n"));
        manifest.push_str(&format!("    <item id=\"{id}\" href=\"{id}.xhtml\" media-type=\"application/xhtml+xml\"/>\n"));
        spine.push_str(&format!("    <itemref idref=\"{id}\"/>\n"));
        navigation.push_str(&format!("      <li><a href=\"{id}.xhtml\">{}</a></li>\n", esc(name)));
        pages.push((format!("OEBPS/{id}.xhtml"), page(name, &body)));
    }
    let nav = page(
        "Table of Contents",
        &format!("<nav epub:type=\"toc\" id=\"toc\">\n<h1>Table of Contents</h1>\n<ol>\n{navigation}</ol>\n</nav>"),
    );
    let now = js::now();
    let package = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"pub-id\">\n  <metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\">\n    <dc:identifier id=\"pub-id\">urn:uuid:{}</dc:identifier>\n    <dc:title>{title}</dc:title>\n    <dc:creator>{author}</dc:creator>\n    <dc:language>tr</dc:language>\n    <dc:date>{now}</dc:date>\n    <meta property=\"dcterms:modified\">{}Z</meta>\n  </metadata>\n  <manifest>\n    <item id=\"styles\" href=\"styles.css\" media-type=\"text/css\"/>\n    <item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/>\n    <item id=\"title\" href=\"title.xhtml\" media-type=\"application/xhtml+xml\"/>\n{manifest}  </manifest>\n  <spine>\n    <itemref idref=\"title\"/>\n{spine}  </spine>\n</package>",
        esc(&book.id),
        &now[..19]
    );
    let container = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">\n  <rootfiles>\n    <rootfile full-path=\"OEBPS/content.opf\" media-type=\"application/oebps-package+xml\"/>\n  </rootfiles>\n</container>";

    let mut files: Vec<(&str, String)> = vec![
        ("mimetype", "application/epub+zip".into()),
        ("META-INF/container.xml", container.into()),
        ("OEBPS/styles.css", css),
        ("OEBPS/title.xhtml", title_page),
    ];
    files.extend(pages.iter().map(|(n, c)| (n.as_str(), c.clone())));
    files.push(("OEBPS/nav.xhtml", nav));
    files.push(("OEBPS/content.opf", package));
    write_zip(path, &files)
}

fn docx(book: &Book, chapters: &Chapters, options: &Value, path: &Path) -> Result<(), String> {
    const XML: &str = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n";
    let (title, author) = (esc(&book.title), esc(&book.author));
    let mut body = format!(
        "<w:p><w:pPr><w:jc w:val=\"center\"/><w:spacing w:before=\"1200\" w:after=\"300\"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val=\"56\"/><w:szCs w:val=\"56\"/></w:rPr><w:t>{title}</w:t></w:r></w:p>\
         <w:p><w:pPr><w:jc w:val=\"center\"/><w:spacing w:after=\"1600\"/></w:pPr><w:r><w:rPr><w:sz w:val=\"28\"/><w:szCs w:val=\"28\"/></w:rPr><w:t>{author}</w:t></w:r></w:p>{PAGE_BREAK}"
    );
    for (i, (chapter, scenes)) in chapters.iter().enumerate() {
        if titles(options) {
            body.push_str(&format!(
                "<w:p><w:pPr><w:jc w:val=\"center\"/><w:spacing w:before=\"600\" w:after=\"400\"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val=\"36\"/><w:szCs w:val=\"36\"/></w:rPr><w:t>{}</w:t></w:r></w:p>",
                esc(js::s(chapter, "title"))
            ));
        }
        body.push_str(&scenes.iter().map(scene_docx).collect::<Vec<_>>().join(DOCX_BREAK));
        if i + 1 < chapters.len() {
            body.push_str(PAGE_BREAK);
        }
    }
    let now = js::now();
    let word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    let office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    let relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
    let heading = |id: &str, name: &str, size: u32| {
        format!("<w:style w:type=\"paragraph\" w:styleId=\"{id}\"><w:name w:val=\"{name}\"/><w:rPr><w:b/><w:sz w:val=\"{size}\"/><w:szCs w:val=\"{size}\"/></w:rPr></w:style>")
    };
    write_zip(
        path,
        &[
            ("[Content_Types].xml", format!("{XML}<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/><Override PartName=\"/word/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml\"/><Override PartName=\"/docProps/core.xml\" ContentType=\"application/vnd.openxmlformats-package.core-properties+xml\"/><Override PartName=\"/docProps/app.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.extended-properties+xml\"/></Types>")),
            ("_rels/.rels", format!("{XML}<Relationships xmlns=\"{relationships}\"><Relationship Id=\"rId1\" Type=\"{office}/officeDocument\" Target=\"word/document.xml\"/><Relationship Id=\"rId2\" Type=\"{relationships}/metadata/core-properties\" Target=\"docProps/core.xml\"/><Relationship Id=\"rId3\" Type=\"{office}/extended-properties\" Target=\"docProps/app.xml\"/></Relationships>")),
            ("word/_rels/document.xml.rels", format!("{XML}<Relationships xmlns=\"{relationships}\"><Relationship Id=\"rId1\" Type=\"{office}/styles\" Target=\"styles.xml\"/></Relationships>")),
            ("word/styles.xml", format!("{XML}<w:styles xmlns:w=\"{word}\"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii=\"Georgia\" w:hAnsi=\"Georgia\" w:cs=\"Georgia\"/><w:sz w:val=\"24\"/><w:szCs w:val=\"24\"/><w:lang w:val=\"tr-TR\"/></w:rPr></w:rPrDefault></w:docDefaults>{}{}</w:styles>", heading("Heading1", "heading 1", 40), heading("Heading2", "heading 2", 32))),
            ("docProps/core.xml", format!("{XML}<cp:coreProperties xmlns:cp=\"http://schemas.openxmlformats.org/package/2006/metadata/core-properties\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:dcterms=\"http://purl.org/dc/terms/\" xmlns:dcmitype=\"http://purl.org/dc/dcmitype/\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\"><dc:title>{title}</dc:title><dc:creator>{author}</dc:creator><cp:lastModifiedBy>Vrigo</cp:lastModifiedBy><dcterms:created xsi:type=\"dcterms:W3CDTF\">{now}</dcterms:created><dcterms:modified xsi:type=\"dcterms:W3CDTF\">{now}</dcterms:modified></cp:coreProperties>")),
            ("docProps/app.xml", format!("{XML}<Properties xmlns=\"http://schemas.openxmlformats.org/officeDocument/2006/extended-properties\" xmlns:vt=\"http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes\"><Application>Vrigo Literary Studio</Application></Properties>")),
            ("word/document.xml", format!("{XML}<w:document xmlns:w=\"{word}\"><w:body>{body}<w:sectPr><w:pgSz w:w=\"12240\" w:h=\"15840\"/><w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"1440\"/></w:sectPr></w:body></w:document>")),
        ],
    )
}

fn print_html(book: &Book, chapters: &Chapters, options: &Value) -> String {
    let mut sections = String::new();
    for (chapter, scenes) in chapters {
        sections.push_str("<section class=\"chapter\">\n");
        if titles(options) {
            sections.push_str(&format!("  <h2 class=\"chapter-title\">{}</h2>\n", esc(js::s(chapter, "title"))));
        }
        sections.push_str(&scenes.iter().map(scene_html).collect::<Vec<_>>().join("  <div class=\"scene-break\">* * *</div>\n"));
        sections.push_str("</section>\n");
    }
    let font = if js::s(options, "fontFamily") == "sans" {
        "system-ui, -apple-system, sans-serif"
    } else {
        "Georgia, \"Sitka Text\", Charter, serif"
    };
    let (size, spacing) = (number(options, "fontSizePt", 11.0), number(options, "lineSpacing", 1.8));
    let (title, author) = (esc(&book.title), esc(&book.author));
    format!(
        "<!DOCTYPE html>\n<html lang=\"tr\">\n<head>\n<meta charset=\"UTF-8\">\n<title>{title}</title>\n<style>\n\
         @page {{ size: A4; margin: 25mm 20mm; @bottom-center {{ content: counter(page); font-family: Georgia, serif; font-size: 10pt; }} }}\n\
         body {{ font-family: {font}; font-size: {size}pt; line-height: {spacing}; color: #111; margin: 0; padding: 0; }}\n\
         .title-page {{ page-break-after: always; text-align: center; padding-top: 35%; min-height: 80vh; }}\n\
         .title-page h1 {{ font-size: 28pt; margin-bottom: 12pt; font-weight: 700; letter-spacing: -0.02em; }}\n\
         .title-page h2 {{ font-size: 14pt; font-weight: 400; color: #555; }}\n\
         .chapter {{ page-break-before: always; }}\n\
         .chapter-title {{ font-size: 18pt; font-weight: 700; text-align: center; margin-top: 40pt; margin-bottom: 30pt; }}\n\
         p {{ margin: 0 0 0.8em 0; text-indent: 1.5em; text-align: justify; hyphens: auto; }}\n\
         .scene-break {{ text-align: center; margin: 2em 0; letter-spacing: 0.5em; color: #555; }}\n\
         @media print {{ body {{ margin: 0; }} }}\n</style>\n</head>\n<body>\n\
         <div class=\"title-page\"><h1 class=\"book-title\">{title}</h1><h2 class=\"book-author\">{author}</h2></div>\n{sections}</body>\n</html>"
    )
}

fn node_text(node: &Value) -> String {
    if let Some(text) = node["text"].as_str() {
        return text.to_string();
    }
    js::arr(node, "content")
        .iter()
        .map(|c| if c["type"] == "hardBreak" { "\n".to_string() } else { node_text(c) })
        .collect()
}

/// Fountain, the plain-text screenplay format that Final Draft, Highland and Fade In import.
fn fountain(book: &Book, chapters: &Chapters) -> String {
    let scene_prefix = regex::Regex::new(r"(?i)^(INT|EXT|EST|INT\./EXT|I/E)[. ]").unwrap();
    let mut out = vec![
        format!("Title: {}", book.title),
        format!("Author: {}", book.author),
        format!("Draft date: {}", &js::now()[..10]),
        String::new(),
        "===".into(),
        String::new(),
    ];
    for (chapter, scenes) in chapters {
        out.push(format!("# {}", js::s(chapter, "title")));
        out.push(String::new());
        for scene in scenes {
            let paragraphs = js::arr(&scene["content"], "content");
            if paragraphs.is_empty() {
                for line in js::s(scene, "body").lines().map(str::trim).filter(|l| !l.is_empty()) {
                    out.push(line.to_string());
                    out.push(String::new());
                }
                continue;
            }
            for paragraph in paragraphs {
                let text = node_text(&paragraph).trim().to_string();
                if text.is_empty() {
                    continue;
                }
                // (line, followed by a blank line)
                let (line, gap) = match paragraph["attrs"]["sp"].as_str().unwrap_or("") {
                    "scene_heading" => {
                        let upper = text.to_uppercase();
                        (if scene_prefix.is_match(&text) { upper } else { format!(".{upper}") }, true)
                    }
                    "character" => {
                        let mixed = text.chars().any(|c| c.is_ascii_lowercase());
                        (if mixed { format!("@{text}") } else { text.to_uppercase() }, false)
                    }
                    "parenthetical" => {
                        let wrapped = text.starts_with('(') && text.ends_with(')');
                        (if wrapped { text.clone() } else { format!("({text})") }, false)
                    }
                    "transition" => {
                        let upper = text.to_uppercase();
                        (if upper.ends_with("TO:") { upper } else { format!("> {upper}") }, true)
                    }
                    _ => (text.clone(), true),
                };
                out.push(line);
                if gap {
                    out.push(String::new());
                }
            }
        }
    }
    let blank_runs = regex::Regex::new(r"\n{3,}").unwrap();
    format!("{}\n", blank_runs.replace_all(&out.join("\n"), "\n\n"))
}

/// Renders the print HTML in a hidden window and saves it with the webview's own PDF printer.
#[cfg(windows)]
fn pdf(app: &AppHandle, html: &str, output: &Path) -> Result<(), String> {
    use std::sync::mpsc;
    use std::time::Duration;
    use tauri::{WebviewUrl, WebviewWindowBuilder};
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Environment6, ICoreWebView2_2, ICoreWebView2_7};
    use webview2_com::{NavigationCompletedEventHandler, PrintToPdfCompletedHandler};
    use windows_core::{Interface, HSTRING};

    let page = std::env::temp_dir().join(format!("vrigo-print-{}.html", js::now_millis()));
    fs::write(&page, html).map_err(|e| e.to_string())?;
    let url = tauri::Url::from_file_path(&page).map_err(|()| "Could not prepare the print page".to_string())?;

    let label = format!("print-{}", js::now_millis());
    let window = WebviewWindowBuilder::new(app, label, WebviewUrl::External("about:blank".parse().unwrap()))
        .visible(false)
        .data_directory(crate::env::get().user_data.join("WebView2"))
        .build()
        .map_err(|e| e.to_string())?;

    let (done, finished) = mpsc::channel::<Result<(), String>>();
    let target = HSTRING::from(output.as_os_str());
    let address = HSTRING::from(url.as_str());
    let report = done.clone();
    window
        .with_webview(move |webview| unsafe {
            let start = || -> windows_core::Result<()> {
                let core = webview.controller().CoreWebView2()?;
                let settings = core
                    .cast::<ICoreWebView2_2>()?
                    .Environment()?
                    .cast::<ICoreWebView2Environment6>()?
                    .CreatePrintSettings()?;
                // A5 with half-inch margins, matching earlier releases.
                settings.SetPageWidth(5.83)?;
                settings.SetPageHeight(8.27)?;
                settings.SetMarginTop(0.5)?;
                settings.SetMarginBottom(0.5)?;
                settings.SetMarginLeft(0.5)?;
                settings.SetMarginRight(0.5)?;
                settings.SetShouldPrintBackgrounds(true)?;
                settings.SetShouldPrintHeaderAndFooter(false)?;
                let printer = core.cast::<ICoreWebView2_7>()?;
                let report = report.clone();
                let loaded = NavigationCompletedEventHandler::create(Box::new(move |_, _| {
                    let report_done = report.clone();
                    let completed = PrintToPdfCompletedHandler::create(Box::new(move |result, ok| {
                        let _ = report_done.send(match result {
                            Ok(()) if ok => Ok(()),
                            _ => Err("The PDF could not be written".to_string()),
                        });
                        Ok(())
                    }));
                    if let Err(e) = printer.PrintToPdf(&target, &settings, &completed) {
                        let _ = report.send(Err(e.message()));
                    }
                    Ok(())
                }));
                let mut token = 0i64;
                core.add_NavigationCompleted(&loaded, &mut token)?;
                core.Navigate(&address)
            };
            if let Err(e) = start() {
                let _ = done.send(Err(e.message()));
            }
        })
        .map_err(|e| e.to_string())?;

    let result = finished
        .recv_timeout(Duration::from_secs(120))
        .unwrap_or_else(|_| Err("Timed out while creating the PDF".into()));
    let _ = window.destroy();
    let _ = fs::remove_file(page);
    result
}

#[cfg(not(windows))]
fn pdf(_app: &AppHandle, _html: &str, _output: &Path) -> Result<(), String> {
    Err("PDF export is currently available on Windows only.".into())
}

/// Builds the file for every format except PDF, which needs a window.
pub fn write_book(loaded: &Value, options: &Value, output: &Path) -> Result<Option<String>, String> {
    let selected = js::strings(&options["selectedChapterIds"]);
    let all = options["includeAllChapters"] != false;
    let mut chapters: Chapters = project::ordered(loaded)
        .into_iter()
        .filter(|(c, _)| all || selected.iter().any(|id| id == js::s(c, "id")))
        .collect();
    if chapters.is_empty() {
        return Err("No chapters were selected for export.".into());
    }
    chapters.sort_by(|a, b| project::order_of(&a.0).total_cmp(&project::order_of(&b.0)));
    for (_, scenes) in &mut chapters {
        scenes.sort_by(|a, b| project::order_of(a).total_cmp(&project::order_of(b)));
    }
    let meta = &loaded["metadata"];
    let book = Book {
        title: js::trimmed_or(meta, "title", "Untitled Book"),
        author: js::trimmed_or(meta, "author", "Anonymous"),
        id: js::s(meta, "id").to_string(),
    };
    if let Some(dir) = output.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    match js::s(options, "format") {
        "epub" => epub(&book, &chapters, options, output)?,
        "docx" => docx(&book, &chapters, options, output)?,
        "fountain" => fsx::write_atomic(output, fountain(&book, &chapters).as_bytes())?,
        "pdf" => {
            let html = print_html(&book, &chapters, options);
            let is_pdf = output.extension().is_some_and(|e| e.eq_ignore_ascii_case("pdf"));
            if is_pdf {
                return Ok(Some(html));
            }
            fsx::write_atomic(output, html.as_bytes())?;
        }
        other => return Err(format!("Unsupported export format: {other}")),
    }
    Ok(None)
}

pub async fn handle(app: AppHandle, args: Value) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let output = PathBuf::from(js::s(&args["options"], "outputPath"));
        if output.as_os_str().is_empty() {
            return Err("No output file was chosen.".to_string());
        }
        let loaded = {
            let _guard = commands::data_lock();
            project::load(js::s(&args, "projectPath"))?
        };
        if let Some(html) = write_book(&loaded, &args["options"], &output)? {
            pdf(&app, &html, &output)?;
        }
        let size = fs::metadata(&output).map_err(|e| e.to_string())?.len();
        Ok(json!({ "success": true, "outputPath": output.to_string_lossy(), "sizeBytes": size }))
    })
    .await
    .map_err(|e| format!("Internal error: {e}"))?
}
