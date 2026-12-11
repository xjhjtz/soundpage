use serde_json::Value;

pub fn brief(value: &Value) -> String {
    let message = value
        .pointer("/error/message")
        .or_else(|| value.pointer("/message"))
        .or_else(|| value.pointer("/msg"))
        .or_else(|| value.pointer("/base_resp/status_msg"))
        .and_then(|v| v.as_str());
    if let Some(message) = message {
        return message.chars().take(320).collect();
    }
    value.to_string().chars().take(320).collect::<String>()
}

pub async fn read_audio_response(
    resp: reqwest::Response,
    provider: &str,
) -> Result<Vec<u8>, String> {
    let status = resp.status();
    let content_type = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("{provider} 读取音频失败：{e}"))?;
    if !status.is_success() {
        let text = String::from_utf8_lossy(&bytes);
        let parsed = serde_json::from_str::<Value>(&text).ok();
        let detail = parsed
            .as_ref()
            .map(brief)
            .unwrap_or_else(|| text.chars().take(320).collect());
        return Err(format!("{provider} 请求失败 {status}: {detail}"));
    }
    if bytes.is_empty() {
        return Err(format!("{provider} 返回空音频"));
    }
    if content_type.contains("application/json") || content_type.contains("text/") {
        let text = String::from_utf8_lossy(&bytes);
        let parsed = serde_json::from_str::<Value>(&text).ok();
        let detail = parsed
            .as_ref()
            .map(brief)
            .unwrap_or_else(|| text.chars().take(320).collect());
        return Err(format!("{provider} 未返回音频：{detail}"));
    }
    Ok(bytes.to_vec())
}

pub fn join_url(base: &str, path: &str) -> String {
    let base = base.trim().trim_end_matches('/');
    let path = path.trim_start_matches('/');
    if base.is_empty() {
        path.to_string()
    } else {
        format!("{base}/{path}")
    }
}
