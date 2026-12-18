//! Small helpers for working with JSON documents the way the earlier JavaScript code did, so that files
//! on disk keep the same shape and unknown fields are never dropped.
use rand::RngCore;
use serde_json::{Map, Value};

pub fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

pub fn now_millis() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

pub fn gen_id(prefix: &str) -> String {
    let mut bytes = [0u8; 8];
    rand::thread_rng().fill_bytes(&mut bytes);
    let hex: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    format!("{prefix}_{hex}")
}

pub fn truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().map(|f| f != 0.0).unwrap_or(false),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

pub fn s<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}

pub fn arr(v: &Value, key: &str) -> Vec<Value> {
    v.get(key).and_then(Value::as_array).cloned().unwrap_or_default()
}

pub fn strings(v: &Value) -> Vec<String> {
    v.as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default()
}

pub fn obj(v: Value) -> Map<String, Value> {
    match v {
        Value::Object(m) => m,
        _ => Map::new(),
    }
}

/// `{ ...base, ...patch }`
pub fn merged(base: &Value, patch: &Value) -> Value {
    let mut out = obj(base.clone());
    if let Value::Object(p) = patch {
        for (k, v) in p {
            out.insert(k.clone(), v.clone());
        }
    }
    Value::Object(out)
}

/// `v[key] = v[key] || fallback`
pub fn default_to(v: &mut Value, key: &str, fallback: Value) {
    if !v.get(key).map(truthy).unwrap_or(false) {
        v[key] = fallback;
    }
}

/// `v[key] = Array.isArray(v[key]) ? v[key] : []`
pub fn ensure_array(v: &mut Value, key: &str) {
    if !v.get(key).map(Value::is_array).unwrap_or(false) {
        v[key] = Value::Array(vec![]);
    }
}

pub fn trimmed_or(v: &Value, key: &str, fallback: &str) -> String {
    let t = s(v, key).trim();
    if t.is_empty() { fallback.to_string() } else { t.to_string() }
}

pub fn clip(text: &str, max: usize) -> String {
    text.chars().take(max).collect()
}

/// Ids arrive from the webview and become file names; anything that could leave the folder is refused.
pub fn safe_id(id: &str) -> Result<&str, String> {
    if id.is_empty() || id.contains('/') || id.contains('\\') || id.contains("..") || id.contains(':') {
        return Err(format!("Invalid identifier: {id}"));
    }
    Ok(id)
}
