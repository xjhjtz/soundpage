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
    let model = if req.model.is_empty() {
        &config.model
    } else {
        &req.model
    };
    let audio_v31 = model.starts_with("qwen-audio-3.");
    let endpoint = if audio_v31 {
        audio_endpoint(&config.base_url)
    } else {
        generation_endpoint(&config.base_url)
    };
    let body = if audio_v31 {
        let pitch = (1.0 + req.pitch * 0.06).clamp(0.5, 2.0);
        let language = if req.language == "zh" { "zh" } else { "en" };
        serde_json::json!({
            "model": model,
            "input": {
                "text": req.ssml.as_deref().unwrap_or(&req.text),
                "voice": req.voice,
                "format": "wav",
                "sample_rate": 24000,
                "rate": req.speed.clamp(0.5, 2.0),
                "pitch": pitch,
                "language_hints": [language],
                "enable_ssml": req.ssml.is_some()
            }
        })
    } else {
        serde_json::json!({
            "model": model,
            "input": {
                "text": req.text,
                "voice": req.voice,
                "language_type": "English"
            }
        })
    };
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

#[cfg(test)]
mod tests {
    use super::{audio_endpoint, generation_endpoint};

    #[test]
    fn audio_endpoint_uses_workspace_host() {
        assert_eq!(
            audio_endpoint("https://abc123.ap-southeast-1.maas.aliyuncs.com"),
            "https://abc123.ap-southeast-1.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer"
        );
        assert_eq!(
            audio_endpoint("https://abc123.ap-southeast-1.maas.aliyuncs.com/api/v1"),
            "https://abc123.ap-southeast-1.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer"
        );
        assert_eq!(
            audio_endpoint("https://abc123.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1"),
            "https://abc123.ap-southeast-1.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer"
        );
    }

    #[test]
    fn generation_endpoint_accepts_base_and_compatible_urls() {
        let expected =
            "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation";
        assert_eq!(generation_endpoint("https://dashscope.aliyuncs.com"), expected);
        assert_eq!(
            generation_endpoint("https://dashscope.aliyuncs.com/api/v1"),
            expected
        );
        assert_eq!(
            generation_endpoint("https://dashscope.aliyuncs.com/compatible-mode/v1"),
            expected
        );
    }
}

fn origin_of(base: &str) -> Option<&str> {
    let scheme = base.find("://")?;
    let host_start = scheme + 3;
    let rest = &base[host_start..];
    Some(match rest.find('/') {
        Some(index) => &base[..host_start + index],
        None => base.trim_end_matches('/'),
    })
}

fn is_aliyun_host(base: &str) -> bool {
    let lower = base.to_ascii_lowercase();
    lower.contains("aliyuncs.com") || lower.contains("qianwenaiapi.com") || lower.contains("dashscope")
}

fn strip_compatible_mode(base: &str) -> &str {
    base.trim()
        .trim_end_matches('/')
        .strip_suffix("/compatible-mode/v1")
        .unwrap_or_else(|| base.trim().trim_end_matches('/'))
}

fn audio_endpoint(base: &str) -> String {
    let base = strip_compatible_mode(base);
    if base.ends_with("/SpeechSynthesizer") {
        return base.to_string();
    }
    if is_aliyun_host(base) {
        if let Some(origin) = origin_of(base) {
            return format!("{origin}/api/v1/services/audio/tts/SpeechSynthesizer");
        }
    }
    if base.ends_with("/api/v1") {
        return format!("{base}/services/audio/tts/SpeechSynthesizer");
    }
    if base.contains("/api/v1/") {
        return join_url(base, "services/audio/tts/SpeechSynthesizer");
    }
    format!("{base}/api/v1/services/audio/tts/SpeechSynthesizer")
}

fn generation_endpoint(base: &str) -> String {
    let base = strip_compatible_mode(base);
    if is_aliyun_host(base) {
        if let Some(origin) = origin_of(base) {
            return format!("{origin}/api/v1/services/aigc/multimodal-generation/generation");
        }
    }
    if base.ends_with("/api/v1") {
        format!("{base}/services/aigc/multimodal-generation/generation")
    } else if base.contains("/api/v1/") {
        join_url(base, "services/aigc/multimodal-generation/generation")
    } else {
        format!("{base}/api/v1/services/aigc/multimodal-generation/generation")
    }
}
