use crate::models::ProviderConfig;
use crate::providers::http::{join_url, read_audio_response};
use crate::providers::SynthRequest;

pub async fn synthesize(
    client: &reqwest::Client,
    config: &ProviderConfig,
    req: &SynthRequest,
) -> Result<Vec<u8>, String> {
    let base = config.base_url.trim().trim_end_matches('/');
    let endpoint = if base.ends_with("/audio/speech") {
        base.to_string()
    } else {
        join_url(base, "audio/speech")
    };
    let model = if req.model.is_empty() {
        &config.model
    } else {
        &req.model
    };
    let mut body = serde_json::json!({
        "model": model,
        "input": req.text,
        "voice": req.voice,
        "response_format": "wav",
        "speed": req.speed.clamp(0.25, 4.0),
    });
    if !req.instruction.trim().is_empty() {
        body["instructions"] = serde_json::Value::String(req.instruction.clone());
    }
    let resp = client
        .post(endpoint)
        .bearer_auth(&config.api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("OpenAI 兼容 TTS 网络错误：{e}"))?;
    read_audio_response(resp, "OpenAI 兼容 TTS").await
}
