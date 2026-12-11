use crate::models::ProviderConfig;
use crate::providers::edge::decode_base64_audio;
use crate::providers::http::{brief, join_url};
use crate::providers::SynthRequest;
use serde_json::Value;

pub async fn synthesize(
    client: &reqwest::Client,
    config: &ProviderConfig,
    req: &SynthRequest,
) -> Result<Vec<u8>, String> {
    let endpoint = generation_endpoint(&config.base_url);
    let model = if req.model.is_empty() {
        &config.model
    } else {
        &req.model
    };
    let body = serde_json::json!({
        "model": model,
        "input": {
            "text": req.text,
            "voice": req.voice,
            "language_type": "English"
        }
    });
    let resp = client
        .post(endpoint)
        .bearer_auth(&config.api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Qwen TTS 网络错误：{e}"))?;
    let status = resp.status();
    let value: Value = resp
        .json()
        .await
        .map_err(|e| format!("Qwen TTS 返回无法解析：{e}"))?;
    if !status.is_success() {
        return Err(format!("Qwen TTS 请求失败 {status}: {}", brief(&value)));
    }
    if let Some(code) = value.get("code").and_then(|v| v.as_str()) {
        if !code.is_empty() {
            return Err(format!(
                "Qwen TTS 错误 {code}: {}",
                value.get("message").and_then(|v| v.as_str()).unwrap_or("")
            ));
        }
    }
    if let Some(data) = value
        .pointer("/output/audio/data")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
    {
        return decode_base64_audio(data);
    }
    if let Some(url) = value
        .pointer("/output/audio/url")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
    {
        let audio = client
            .get(url)
            .send()
            .await
            .map_err(|e| format!("Qwen 音频下载失败：{e}"))?;
        let status = audio.status();
        let bytes = audio.bytes().await.map_err(|e| e.to_string())?;
        if !status.is_success() || bytes.is_empty() {
            return Err(format!("Qwen 音频下载失败 {status}"));
        }
        return Ok(bytes.to_vec());
    }
    Err(format!("Qwen TTS 未返回音频：{}", brief(&value)))
}

fn generation_endpoint(base: &str) -> String {
    let base = base.trim().trim_end_matches('/');
    if base.ends_with("/api/v1") {
        format!("{base}/services/aigc/multimodal-generation/generation")
    } else if base.contains("/api/v1/") {
        join_url(base, "services/aigc/multimodal-generation/generation")
    } else {
        format!("{base}/api/v1/services/aigc/multimodal-generation/generation")
    }
}
