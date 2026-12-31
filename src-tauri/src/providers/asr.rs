use crate::models::ProviderConfig;
use crate::providers::http::{brief, join_url};
use base64::Engine;
use reqwest::multipart::{Form, Part};
use reqwest::StatusCode;
use serde_json::Value;
use std::path::Path;

/// Maximum decoded recording size accepted by the base64 JSON ASR routes.
/// Base64 expands bytes by roughly 4/3; keep a small margin below the 10 MB
/// provider limit (MiMo and Qwen both document that ceiling).
const MAX_INLINE_AUDIO_BYTES: u64 = 7_200_000;

pub async fn transcribe(
    client: &reqwest::Client,
    provider_id: &str,
    config: &ProviderConfig,
    file_path: &str,
) -> Result<String, String> {
    let path = Path::new(file_path);
    if !path.exists() {
        return Err("找不到录音文件".into());
    }
    let bytes = tokio::fs::read(path)
        .await
        .map_err(|e| format!("读取录音失败：{e}"))?;
    let filename = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("audio.wav")
        .to_string();
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("wav")
        .to_ascii_lowercase();
    let mime = match ext.as_str() {
        "mp3" => "audio/mpeg",
        "m4a" => "audio/mp4",
        "flac" => "audio/flac",
        "ogg" => "audio/ogg",
        "webm" => "audio/webm",
        _ => "audio/wav",
    };

    match provider_id {
        "qwen" => qwen_transcribe(client, config, &bytes, mime).await,
        "mimo" => mimo_transcribe(client, config, &bytes, &ext, mime).await,
        "openai" => {
            let endpoint = transcription_endpoint(&config.base_url);
            openai_transcribe(
                client,
                config,
                endpoint,
                &bytes,
                &filename,
                mime,
                &config.api_key,
            )
            .await
        }
        id => Err(format!("供应商 {id} 不支持录音转写")),
    }
}

fn inline_audio_error(bytes_len: usize) -> Option<String> {
    if bytes_len as u64 > MAX_INLINE_AUDIO_BYTES {
        Some(format!(
            "录音过大（{:.1} MB）。Qwen / MiMo 的转写接口要求 Base64 音频低于 10 MB，请先裁剪到约 7 MB 以内。",
            bytes_len as f64 / 1_048_576.0
        ))
    } else {
        None
    }
}

fn data_url(bytes: &[u8], mime: &str) -> String {
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    format!("data:{mime};base64,{encoded}")
}

fn asr_error(provider: &str, status: StatusCode, value: &Value) -> String {
    let raw = brief(value);
    let lower = raw.to_ascii_lowercase();
    let detail = if lower.contains("insufficient")
        || lower.contains("balance")
        || lower.contains("quota")
        || lower.contains("arrear")
        || lower.contains("欠费")
        || lower.contains("余额不足")
    {
        format!("{raw}（账户余额或额度不足，请充值或切换其他 ASR 供应商）")
    } else if status == StatusCode::UNAUTHORIZED {
        format!("{raw}（API Key 无效或已过期）")
    } else if status == StatusCode::FORBIDDEN {
        format!("{raw}（没有调用该模型的权限，请检查模型是否已开通）")
    } else {
        raw
    };
    format!("{provider} 请求失败 {status}: {detail}")
}

async fn read_asr_response(
    response: reqwest::Response,
    provider: &str,
) -> Result<(StatusCode, Value), String> {
    let status = response.status();
    let text = response.text().await.map_err(|e| e.to_string())?;
    let value = serde_json::from_str::<Value>(&text).unwrap_or_else(|_| {
        serde_json::json!({
            "message": text.chars().take(500).collect::<String>()
        })
    });
    if !status.is_success() {
        return Err(asr_error(provider, status, &value));
    }
    Ok((status, value))
}

/// Qwen3-ASR-Flash speaks the OpenAI-compatible chat protocol with an
/// `input_audio` content part and a top-level `asr_options` object. The old
/// DashScope multimodal route now uses `{ "audio": dataUrl }` instead of the
/// previous `input_audio` part, so both request shapes are kept as fallbacks.
async fn qwen_transcribe(
    client: &reqwest::Client,
    config: &ProviderConfig,
    bytes: &[u8],
    mime: &str,
) -> Result<String, String> {
    if let Some(error) = inline_audio_error(bytes.len()) {
        return Err(error);
    }
    let model = if config.asr_model.trim().is_empty() {
        "qwen3-asr-flash"
    } else {
        config.asr_model.trim()
    };
    let data = data_url(bytes, mime);
    let compatible = qwen_compatible_chat_endpoint(&config.base_url);
    let compatible_body = serde_json::json!({
        "model": model,
        "messages": [{
            "role": "user",
            "content": [{"type": "input_audio", "input_audio": {"data": data.clone()}}]
        }],
        "asr_options": {"language": "en", "enable_itn": false},
        "stream": false
    });
    let first = async {
        let response = client
            .post(&compatible)
            .bearer_auth(&config.api_key)
            .json(&compatible_body)
            .send()
            .await
            .map_err(|e| format!("Qwen ASR 网络错误：{e}"))?;
        let (_, value) = read_asr_response(response, "Qwen ASR").await?;
        extract_text(&value)
            .ok_or_else(|| format!("Qwen ASR 未返回文本：{}", brief(&value)))
    }
    .await;
    if let Ok(text) = first {
        return Ok(text);
    }

    let native = qwen_native_asr_endpoint(&config.base_url);
    let native_body = serde_json::json!({
        "model": model,
        "input": {
            "messages": [{
                "role": "user",
                "content": [{"audio": data.clone()}]
            }]
        },
        "parameters": {"asr_options": {"language": "en", "enable_itn": false}}
    });
    let second = async {
        let response = client
            .post(&native)
            .bearer_auth(&config.api_key)
            .json(&native_body)
            .send()
            .await
            .map_err(|e| format!("Qwen ASR 原生接口网络错误：{e}"))?;
        let (_, value) = read_asr_response(response, "Qwen ASR").await?;
        extract_text(&value)
            .ok_or_else(|| format!("Qwen ASR 未返回文本：{}", brief(&value)))
    }
    .await;
    match second {
        Ok(text) => Ok(text),
        Err(second_error) => Err(format!(
            "Qwen ASR 兼容接口失败：{}；原生接口失败：{}",
            first.err().unwrap_or_default(),
            second_error
        )),
    }
}

/// MiMo-V2.5-ASR is a chat-completions model, not an OpenAI
/// `/audio/transcriptions` model. The audio is an inline data URL and the
/// language hint lives under the top-level `asr_options` object.
async fn mimo_transcribe(
    client: &reqwest::Client,
    config: &ProviderConfig,
    bytes: &[u8],
    ext: &str,
    mime: &str,
) -> Result<String, String> {
    if let Some(error) = inline_audio_error(bytes.len()) {
        return Err(error);
    }
    if !matches!(ext, "wav" | "mp3") {
        return Err("MiMo ASR 目前仅支持 WAV 和 MP3，请先转换录音格式。".into());
    }
    let model = if config.asr_model.trim().is_empty() {
        "mimo-v2.5-asr"
    } else {
        config.asr_model.trim()
    };
    let endpoint = mimo_chat_endpoint(&config.base_url);
    let body = serde_json::json!({
        "model": model,
        "messages": [{
            "role": "user",
            "content": [{
                "type": "input_audio",
                "input_audio": {"data": data_url(bytes, mime)}
            }]
        }],
        "asr_options": {"language": "en"}
    });
    let response = client
        .post(endpoint)
        .header("api-key", &config.api_key)
        .bearer_auth(&config.api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("MiMo ASR 网络错误：{e}"))?;
    let (_, value) = read_asr_response(response, "MiMo ASR").await?;
    extract_text(&value).ok_or_else(|| format!("MiMo ASR 未返回文本：{}", brief(&value)))
}

async fn openai_transcribe(
    client: &reqwest::Client,
    config: &ProviderConfig,
    endpoint: String,
    bytes: &[u8],
    filename: &str,
    mime: &str,
    api_key: &str,
) -> Result<String, String> {
    let model = if config.asr_model.trim().is_empty() {
        "whisper-1"
    } else {
        config.asr_model.trim()
    };
    let part = Part::bytes(bytes.to_vec())
        .file_name(filename.to_string())
        .mime_str(mime)
        .map_err(|e| e.to_string())?;
    let form = Form::new()
        .part("file", part)
        .text("model", model.to_string())
        .text("language", "en")
        .text("response_format", "json");
    let response = client
        .post(endpoint)
        .bearer_auth(api_key)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("录音转写网络错误：{e}"))?;
    let (_, value) = read_asr_response(response, "OpenAI ASR").await?;
    value
        .get("text")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| extract_text(&value))
        .ok_or_else(|| format!("录音转写未返回文本：{}", brief(&value)))
}

fn origin_of(base: &str) -> Option<&str> {
    let scheme = base.find("://")?;
    let host_start = scheme + 3;
    let rest = &base[host_start..];
    let slash = rest.find('/').map(|index| host_start + index);
    Some(match slash {
        Some(index) => &base[..index],
        None => base.trim_end_matches('/'),
    })
}

fn is_aliyun_host(base: &str) -> bool {
    let lower = base.to_ascii_lowercase();
    lower.contains("aliyuncs.com") || lower.contains("qianwenaiapi.com") || lower.contains("dashscope")
}

/// OpenAI-compatible chat endpoint for Qwen ASR / AI text cleanup. Accepts the
/// public DashScope host, a workspace-specific `*.maas.aliyuncs.com` host, or
/// an already complete `/compatible-mode/v1` endpoint.
pub fn qwen_compatible_chat_endpoint(base: &str) -> String {
    let base = base.trim().trim_end_matches('/');
    if base.ends_with("/chat/completions") {
        return base.to_string();
    }
    if base.ends_with("/compatible-mode/v1") {
        return format!("{base}/chat/completions");
    }
    if is_aliyun_host(base) {
        if let Some(origin) = origin_of(base) {
            return format!("{origin}/compatible-mode/v1/chat/completions");
        }
    }
    if base.ends_with("/v1") {
        return format!("{base}/chat/completions");
    }
    join_url(base, "chat/completions")
}

pub fn qwen_native_asr_endpoint(base: &str) -> String {
    let base = base.trim().trim_end_matches('/');
    if base.ends_with("/generation") {
        return base.to_string();
    }
    if let Some(origin) = origin_of(base).filter(|_| is_aliyun_host(base)) {
        return format!("{origin}/api/v1/services/aigc/multimodal-generation/generation");
    }
    if base.ends_with("/api/v1") {
        return format!("{base}/services/aigc/multimodal-generation/generation");
    }
    if base.contains("/api/v1/") {
        return join_url(base, "services/aigc/multimodal-generation/generation");
    }
    format!("{base}/api/v1/services/aigc/multimodal-generation/generation")
}

fn mimo_chat_endpoint(base: &str) -> String {
    let base = base.trim().trim_end_matches('/');
    if base.ends_with("/chat/completions") {
        base.to_string()
    } else if base.ends_with("/v1") {
        format!("{base}/chat/completions")
    } else {
        format!("{base}/v1/chat/completions")
    }
}

fn transcription_endpoint(base: &str) -> String {
    let base = base.trim().trim_end_matches('/');
    if base.ends_with("/audio/transcriptions") {
        base.to_string()
    } else {
        join_url(base, "audio/transcriptions")
    }
}

fn extract_text(value: &Value) -> Option<String> {
    let direct = value
        .pointer("/output/text")
        .or_else(|| value.pointer("/text"))
        .and_then(|v| v.as_str());
    if let Some(text) = direct {
        if !text.trim().is_empty() {
            return Some(text.trim().to_string());
        }
    }

    let content = value
        .pointer("/output/choices/0/message/content")
        .or_else(|| value.pointer("/choices/0/message/content"))?;
    if let Some(text) = content.as_str() {
        let text = text.trim();
        return if text.is_empty() {
            None
        } else {
            Some(text.to_string())
        };
    }
    if let Some(items) = content.as_array() {
        let joined = items
            .iter()
            .filter_map(|item| {
                item.get("text")
                    .or_else(|| item.get("content"))
                    .and_then(|v| v.as_str())
            })
            .collect::<Vec<_>>()
            .join(" ");
        if !joined.trim().is_empty() {
            return Some(joined.trim().to_string());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn qwen_endpoints_keep_the_host_and_normalize_paths() {
        assert_eq!(
            qwen_compatible_chat_endpoint("https://dashscope.aliyuncs.com"),
            "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions"
        );
        assert_eq!(
            qwen_compatible_chat_endpoint("https://dashscope.aliyuncs.com/api/v1"),
            "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions"
        );
        assert_eq!(
            qwen_native_asr_endpoint("https://ws123.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1"),
            "https://ws123.ap-southeast-1.maas.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation"
        );
        assert_eq!(
            qwen_compatible_chat_endpoint("https://ws123.ap-southeast-1.maas.aliyuncs.com/api/v1"),
            "https://ws123.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions"
        );
    }

    #[test]
    fn mimo_uses_chat_completions() {
        assert_eq!(
            mimo_chat_endpoint("https://api.xiaomimimo.com/v1"),
            "https://api.xiaomimimo.com/v1/chat/completions"
        );
        assert_eq!(
            mimo_chat_endpoint("https://api.xiaomimimo.com"),
            "https://api.xiaomimimo.com/v1/chat/completions"
        );
    }

    #[test]
    fn extracts_openai_and_native_qwen_shapes() {
        let openai = json!({"choices":[{"message":{"content":"Listen again."}}]});
        assert_eq!(extract_text(&openai).as_deref(), Some("Listen again."));
        let native = json!({"output":{"choices":[{"message":{"content":[{"text":"Listen again."}]}}]}});
        assert_eq!(extract_text(&native).as_deref(), Some("Listen again."));
        let empty = json!({"choices":[{"message":{"content":""}}]});
        assert!(extract_text(&empty).is_none());
    }

    #[test]
    fn explains_insufficient_balance() {
        let value = json!({"error":{"message":"Insufficient account balance"}});
        let message = asr_error("MiMo ASR", StatusCode::PAYMENT_REQUIRED, &value);
        assert!(message.contains("余额或额度不足"));
        assert!(message.contains("MiMo ASR"));
    }
}
