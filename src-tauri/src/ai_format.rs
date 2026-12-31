use crate::providers::asr::qwen_compatible_chat_endpoint;
use crate::providers::http::{brief, join_url};
use serde_json::Value;

const SYSTEM_PROMPT: &str = "You are a careful copy editor for English listening scripts. Fix only capitalization, punctuation, spacing, and obvious typos such as fused words (for example 'astudent' becomes 'a student'). Preserve the original wording, names, numbers, spelling variants and meaning. Do not paraphrase, explain, translate or add content. Return only the corrected English text on one line.";

pub fn default_model(provider_id: &str) -> &'static str {
    match provider_id {
        "deepseek" => "deepseek-chat",
        "qwen" => "qwen-plus",
        "openai" => "gpt-4o-mini",
        "glm" => "glm-4-flash",
        "mimo" => "mimo-v2.5",
        _ => "",
    }
}

pub fn chat_endpoint(provider_id: &str, base_url: &str) -> Result<String, String> {
    let base = base_url.trim().trim_end_matches('/');
    if base.ends_with("/chat/completions") {
        return Ok(base.to_string());
    }
    match provider_id {
        "deepseek" => {
            if base.ends_with("/v1") || base.contains("/v1/") {
                Ok(format!("{base}/chat/completions"))
            } else {
                Ok(format!("{base}/chat/completions"))
            }
        }
        "qwen" => Ok(qwen_compatible_chat_endpoint(base)),
        "glm" => {
            if base.ends_with("/api/paas/v4") {
                Ok(format!("{base}/chat/completions"))
            } else if base.contains("/api/paas/v4/") {
                Ok(join_url(base, "chat/completions"))
            } else {
                Ok(format!("{base}/api/paas/v4/chat/completions"))
            }
        }
        "openai" | "mimo" => {
            if base.ends_with("/v1") || base.contains("/v1/") {
                Ok(format!("{base}/chat/completions"))
            } else {
                Ok(format!("{base}/v1/chat/completions"))
            }
        }
        _ => Err("该供应商暂未提供可用的对话接口，无法执行 AI 兜底。".into()),
    }
}

fn extract_content(value: &Value) -> Option<String> {
    let content = value.pointer("/choices/0/message/content")?;
    if let Some(text) = content.as_str() {
        return Some(text.to_string());
    }
    if let Some(items) = content.as_array() {
        let text = items
            .iter()
            .filter_map(|item| {
                item.get("text")
                    .or_else(|| item.get("content"))
                    .and_then(Value::as_str)
            })
            .collect::<Vec<_>>()
            .join("");
        return Some(text);
    }
    None
}

fn clean_output(raw: &str) -> String {
    let mut text = raw.trim();
    if let Some(rest) = text.strip_prefix("```") {
        let body = rest.split_once('\n').map(|(_, body)| body).unwrap_or(rest);
        text = body.trim().strip_suffix("```").unwrap_or(body.trim()).trim();
    }
    for prefix in ["Corrected:", "Corrected text:", "Output:"] {
        if let Some(rest) = text.strip_prefix(prefix) {
            text = rest.trim();
        }
    }
    let text = text
        .trim_matches(|ch| matches!(ch, '"' | '\'' | '`' | '“' | '”'))
        .trim();
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Optional fallback used only when the local formatter flags a word it cannot
/// confidently explain. The caller still keeps the local output if this fails.
pub async fn improve_text(
    client: &reqwest::Client,
    provider_id: &str,
    base_url: &str,
    api_key: &str,
    model: &str,
    text: &str,
) -> Result<String, String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("没有可整理的文本。".into());
    }
    if text.chars().count() > 4000 {
        return Err("单句超过 4000 个字符，AI 兜底已跳过，请拆成更短的台词。".into());
    }
    if !matches!(provider_id, "deepseek" | "qwen" | "openai" | "glm" | "mimo") {
        return Err("当前选择的 AI 供应商不支持文本整理，请改用 DeepSeek、Qwen、OpenAI 或 GLM。".into());
    }
    if api_key.trim().is_empty() {
        return Err(format!(
            "AI 兜底需要先为 {provider_id} 配置 API Key。"
        ));
    }
    let model = if model.trim().is_empty() {
        default_model(provider_id)
    } else {
        model.trim()
    };
    if model.is_empty() {
        return Err("未指定 AI 模型。".into());
    }
    let endpoint = chat_endpoint(provider_id, base_url)?;
    let max_tokens = ((text.chars().count() as u64) * 2).clamp(128, 2048) as u32;
    let body = serde_json::json!({
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": text}
        ],
        "temperature": 0,
        "max_tokens": max_tokens,
        "stream": false
    });
    let mut request = client.post(&endpoint).bearer_auth(api_key.trim()).json(&body);
    if provider_id == "mimo" {
        request = request.header("api-key", api_key.trim());
    }
    let response = request
        .send()
        .await
        .map_err(|e| format!("AI 兜底网络错误：{e}"))?;
    let status = response.status();
    let raw = response.text().await.map_err(|e| e.to_string())?;
    let value: Value = serde_json::from_str(&raw).unwrap_or_else(|_| {
        serde_json::json!({"message": raw.chars().take(500).collect::<String>()})
    });
    if !status.is_success() {
        return Err(format!("AI 兜底请求失败 {status}: {}", brief(&value)));
    }
    let content = extract_content(&value)
        .ok_or_else(|| format!("AI 未返回整理结果：{}", brief(&value)))?;
    let cleaned = clean_output(&content);
    if cleaned.is_empty() {
        return Err("AI 返回了空文本，已保留本地整理结果。".into());
    }
    let max_len = (text.chars().count() * 3).max(160) + 32;
    if cleaned.chars().count() > max_len {
        return Err("AI 返回的内容明显变长，已保留本地整理结果。".into());
    }
    Ok(cleaned)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chat_endpoints_handle_base_and_full_urls() {
        assert_eq!(
            chat_endpoint("deepseek", "https://api.deepseek.com").unwrap(),
            "https://api.deepseek.com/chat/completions"
        );
        assert_eq!(
            chat_endpoint("deepseek", "https://api.deepseek.com/v1").unwrap(),
            "https://api.deepseek.com/v1/chat/completions"
        );
        assert_eq!(
            chat_endpoint("qwen", "https://dashscope.aliyuncs.com/api/v1").unwrap(),
            "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions"
        );
        assert_eq!(
            chat_endpoint("glm", "https://open.bigmodel.cn").unwrap(),
            "https://open.bigmodel.cn/api/paas/v4/chat/completions"
        );
        assert_eq!(
            chat_endpoint("openai", "https://gateway.example/v1").unwrap(),
            "https://gateway.example/v1/chat/completions"
        );
    }

    #[test]
    fn strips_wrapping_quotes_and_labels() {
        assert_eq!(clean_output("  ```text\nI am a student.\n```\n"), "I am a student.");
        assert_eq!(clean_output("Corrected: \"I am a student.\""), "I am a student.");
        assert_eq!(clean_output("I am   a student.\n"), "I am a student.");
    }
}
