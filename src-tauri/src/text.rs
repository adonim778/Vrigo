//! Conversion between plain text and the editor's document format.
use serde_json::{json, Value};

pub fn doc_from_text(text: &str) -> Value {
    let normalized = text.replace("\r\n", "\n");
    let paragraphs: Vec<Value> = normalized
        .split("\n\n")
        .map(str::trim)
        .filter(|p| !p.is_empty())
        .map(|p| json!({ "type": "paragraph", "content": [{ "type": "text", "text": p }] }))
        .collect();
    if paragraphs.is_empty() {
        json!({ "type": "doc", "content": [{ "type": "paragraph" }] })
    } else {
        json!({ "type": "doc", "content": paragraphs })
    }
}

pub fn text_from_doc(doc: &Value) -> String {
    fn walk(node: &Value, out: &mut Vec<String>) -> String {
        match node["type"].as_str() {
            Some("text") => return node["text"].as_str().unwrap_or("").to_string(),
            Some("sceneBreak") => return "\n* * *\n".into(),
            _ => {}
        }
        let Some(children) = node["content"].as_array() else { return String::new() };
        let inner: String = children.iter().map(|c| walk(c, out)).collect();
        if matches!(node["type"].as_str(), Some("paragraph" | "heading" | "blockquote" | "listItem")) {
            out.push(inner);
            return String::new();
        }
        inner
    }
    let Some(nodes) = doc["content"].as_array() else { return String::new() };
    let mut paragraphs = vec![];
    for node in nodes {
        let rest = walk(node, &mut paragraphs);
        if !rest.trim().is_empty() {
            paragraphs.push(rest.trim().to_string());
        }
    }
    paragraphs.join("\n\n")
}

pub fn word_count(text: &str) -> u64 {
    text.split_whitespace().count() as u64
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_paragraphs() {
        let doc = doc_from_text("Bir.\r\n\r\nİki üç.");
        assert_eq!(text_from_doc(&doc), "Bir.\n\nİki üç.");
        assert_eq!(word_count("Bir.  İki üç."), 3);
    }
}
