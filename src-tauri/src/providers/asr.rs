use crate::models::ProviderConfig;
use crate::providers::http::{brief, join_url};
use base64::Engine;
use reqwest::multipart::{Form, Part};
use serde_json::Value;
use std::path::Path;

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
        "qwen" => qwen_transcribe(client, config, &bytes, &filename, mime, &ext).await,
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
        "mimo" => {
            let endpoint = format!(
                "{}/audio/transcriptions",
                config.base_url.trim().trim_end_matches('/')
            );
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

async fn qwen_transcribe(
    client: &reqwest::Client,
    config: &ProviderConfig,
    bytes: &[u8],
    filename: &str,
    mime: &str,
    _ext: &str,
) -> Result<String, String> {
    let native = async {
        let base = config.base_url.trim().trim_end_matches('/');
        let endpoint = if base.ends_with("/api/v1") {
            format!("{base}/services/aigc/multimodal-generation/generation")
        } else {
            format!("{base}/api/v1/services/aigc/multimodal-generation/generation")
        };
        let data = base64::engine::general_purpose::STANDARD.encode(bytes);
        let data_url = format!("data:{mime};base64,{data}");
        let body = serde_json::json!({
            "model": if config.asr_model.is_empty() { "qwen3-asr-flash" } else { &config.asr_model },
            "input": {
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "input_audio", "input_audio": {"data": data_url}}
                        ]
                    }
                ]
            }
        });
        let resp = client
            .post(endpoint)
            .bearer_auth(&config.api_key)
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("Qwen ASR 网络错误：{e}"))?;
        let status = resp.status();
        let value: Value = resp
            .json()
            .await
            .map_err(|e| format!("Qwen ASR 返回无法解析：{e}"))?;
        if !status.is_success() {
            return Err(format!("Qwen ASR 请求失败 {status}: {}", brief(&value)));
        }
        extract_text(&value).ok_or_else(|| format!("Qwen ASR 未返回文本：{}", brief(&value)))
    }
    .await;

    if native.is_ok() {
        return native;
    }

    // Fallback: DashScope's OpenAI-compatible transcription route.
    let endpoint = if config.base_url.contains("compatible-mode") {
        join_url(&config.base_url, "audio/transcriptions")
    } else {
        format!(
            "{}/compatible-mode/v1/audio/transcriptions",
            config.base_url.trim().trim_end_matches('/')
        )
    };
    match openai_transcribe(
        client,
        config,
        endpoint,
        bytes,
        filename,
        mime,
        &config.api_key,
    )
    .await
    {
        Ok(text) => Ok(text),
        Err(fallback) => Err(format!(
            "Qwen ASR 两种接口均失败：{}；转写回退：{fallback}",
            native.err().unwrap_or_default()
        )),
    }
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
    let model = if config.asr_model.is_empty() {
        if config.id == "openai" {
            "whisper-1"
        } else {
            "mimo-v2.5-asr"
        }
    } else {
        &config.asr_model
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
    let mut request = client.post(endpoint).multipart(form);
    if config.id == "mimo" {
        request = request.header("api-key", api_key).bearer_auth(api_key);
    } else {
        request = request.bearer_auth(api_key);
    }
    let resp = request
        .send()
        .await
        .map_err(|e| format!("录音转写网络错误：{e}"))?;
    let status = resp.status();
    let value: Value = resp
        .json()
        .await
        .map_err(|e| format!("录音转写返回无法解析：{e}"))?;
    if !status.is_success() {
        return Err(format!("录音转写失败 {status}: {}", brief(&value)));
    }
    value
        .get("text")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| extract_text(&value))
        .ok_or_else(|| format!("录音转写未返回文本：{}", brief(&value)))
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
        return Some(text.trim().to_string());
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
