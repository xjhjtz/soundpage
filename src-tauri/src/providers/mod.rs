pub mod asr;
pub mod edge;
pub mod http;
pub mod openai;
pub mod qwen;
pub mod zhipu;

use crate::models::ProviderConfig;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SynthRequest {
    pub text: String,
    pub voice: String,
    pub model: String,
    pub speed: f32,
    pub pitch: f32,
    pub language: String,
    /// Optional natural-language tone guidance for providers that support it.
    pub instruction: String,
    /// Optional complete SSML document for providers that accept it.
    pub ssml: Option<String>,
}

impl Default for SynthRequest {
    fn default() -> Self {
        Self {
            text: String::new(),
            voice: String::new(),
            model: String::new(),
            speed: 1.0,
            pitch: 0.0,
            language: "en".into(),
            instruction: String::new(),
            ssml: None,
        }
    }
}

pub async fn synthesize(
    client: &reqwest::Client,
    config: &ProviderConfig,
    req: &SynthRequest,
) -> Result<Vec<u8>, String> {
    if req.text.trim().is_empty() {
        return Err("句子为空，未发送合成请求".into());
    }
    match config.id.as_str() {
        "edge" => edge::synthesize(req).await,
        "deepseek" => synthesize_deepseek(client, config, req).await,
        "minimax" => synthesize_minimax(client, config, req).await,
        "mimo" => synthesize_mimo(client, config, req).await,
        "qwen" => qwen::synthesize(client, config, req).await,
        "glm" => zhipu::synthesize(client, config, req).await,
        "openai" => openai::synthesize(client, config, req).await,
        id => Err(format!("暂不支持供应商 {id}")),
    }
}

async fn synthesize_deepseek(
    client: &reqwest::Client,
    config: &ProviderConfig,
    req: &SynthRequest,
) -> Result<Vec<u8>, String> {
    let base = config.base_url.trim().trim_end_matches('/');
    let endpoint = if base.ends_with("/v1/tools/tts") {
        base.to_string()
    } else if base.ends_with("/v1") {
        format!("{base}/tools/tts")
    } else {
        format!("{base}/v1/tools/tts")
    };
    let body = serde_json::json!({
        "text": req.text,
        "voice_id": if req.voice.is_empty() { "stella" } else { &req.voice },
        "format": "wav",
        "filter_markdown": true
    });
    let resp = client
        .post(endpoint)
        .bearer_auth(&config.api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("DeepSeek TTS 网络错误：{e}"))?;
    let bytes = http::read_audio_response(resp, "DeepSeek TTS").await?;
    if bytes.len() < 12 || &bytes[0..4] != b"RIFF" {
        return Err("DeepSeek TTS 返回的音频不完整或不是 WAV".into());
    }
    Ok(bytes)
}

async fn synthesize_minimax(
    client: &reqwest::Client,
    config: &ProviderConfig,
    req: &SynthRequest,
) -> Result<Vec<u8>, String> {
    let base = config.base_url.trim().trim_end_matches('/');
    let endpoint = if base.ends_with("/v1/t2a_v2") {
        base.to_string()
    } else {
        format!("{base}/v1/t2a_v2")
    };
    let model = if req.model.is_empty() {
        &config.model
    } else {
        &req.model
    };
    let body = serde_json::json!({
        "model": model,
        "text": req.text,
        "stream": false,
        "voice_setting": {
            "voice_id": req.voice,
            "speed": req.speed.clamp(0.5, 2.0),
            "vol": 1.0,
            "pitch": (req.pitch * 2.0).round().clamp(-12.0, 12.0) as i32,
        },
        "audio_setting": {
            "sample_rate": 32000,
            "bitrate": 128000,
            "format": "mp3",
            "channel": 1
        },
        "language_boost": "English",
        "output_format": "hex"
    });
    let resp = client
        .post(endpoint)
        .bearer_auth(&config.api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("MiniMax 网络错误：{e}"))?;
    let status = resp.status();
    let value: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("MiniMax 返回无法解析：{e}"))?;
    if !status.is_success() {
        return Err(format!(
            "MiniMax 请求失败 {status}: {}",
            http::brief(&value)
        ));
    }
    let code = value
        .pointer("/base_resp/status_code")
        .and_then(|v| v.as_i64())
        .unwrap_or(-1);
    if code != 0 {
        let msg = value
            .pointer("/base_resp/status_msg")
            .and_then(|v| v.as_str())
            .unwrap_or("MiniMax 返回错误");
        return Err(format!("MiniMax 错误 {code}: {msg}"));
    }
    let audio_hex = value
        .pointer("/data/audio")
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("MiniMax 未返回音频：{}", http::brief(&value)))?;
    let bytes = hex::decode(audio_hex).map_err(|e| format!("MiniMax 音频解码失败：{e}"))?;
    if bytes.is_empty() {
        return Err("MiniMax 返回了空音频".into());
    }
    Ok(bytes)
}

async fn synthesize_mimo(
    client: &reqwest::Client,
    config: &ProviderConfig,
    req: &SynthRequest,
) -> Result<Vec<u8>, String> {
    let base = config.base_url.trim().trim_end_matches('/');
    let endpoint = format!("{base}/chat/completions");
    let style = if req.instruction.trim().is_empty() {
        format!(
            "A clear, natural English voice for a school listening exercise. Speak at a {} pace, with calm, neutral intonation and precise articulation.",
            if req.speed < 0.95 { "slightly slower" } else if req.speed > 1.05 { "slightly faster" } else { "measured" }
        )
    } else {
        req.instruction.clone()
    };
    let body = serde_json::json!({
        "model": if req.model.is_empty() { &config.model } else { &req.model },
        "messages": [
            {"role": "user", "content": style},
            {"role": "assistant", "content": req.text}
        ],
        "audio": {
            "format": "wav",
            "voice": req.voice
        }
    });
    let resp = client
        .post(endpoint)
        .header("api-key", &config.api_key)
        .bearer_auth(&config.api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("MiMo TTS 网络错误：{e}"))?;
    let status = resp.status();
    let value: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("MiMo 返回无法解析：{e}"))?;
    if !status.is_success() {
        return Err(format!("MiMo 请求失败 {status}: {}", http::brief(&value)));
    }
    let b64 = value
        .pointer("/choices/0/message/audio/data")
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("MiMo 未返回音频：{}", http::brief(&value)))?;
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(b64)
        .map_err(|e| format!("MiMo 音频解码失败：{e}"))?;
    if bytes.is_empty() {
        return Err("MiMo 返回了空音频".into());
    }
    Ok(bytes)
}
