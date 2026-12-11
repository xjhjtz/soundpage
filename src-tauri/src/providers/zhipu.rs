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
    } else if base.ends_with("/api/paas/v4") {
        format!("{base}/audio/speech")
    } else {
        join_url(base, "api/paas/v4/audio/speech")
    };
    let model = if req.model.is_empty() {
        &config.model
    } else {
        &req.model
    };
    let body = serde_json::json!({
        "model": model,
        "input": req.text,
        "voice": req.voice,
        "response_format": "wav",
        "speed": req.speed.clamp(0.5, 2.0),
        "volume": 1.0
    });
    let resp = client
        .post(endpoint)
        .bearer_auth(&config.api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("GLM-TTS 网络错误：{e}"))?;
    read_audio_response(resp, "GLM-TTS").await
}
