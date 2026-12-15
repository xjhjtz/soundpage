//! Capability-aware filtering for provider `/models` responses.
//!
//! Aggregator gateways routinely return hundreds of chat, embedding and vision
//! models from the same endpoint. The model picker only wants models that the
//! active adapter can actually drive: text-to-speech for synthesis and speech
//! recognition for transcription.

use serde_json::Value;

pub const PURPOSE_TTS: &str = "tts";
pub const PURPOSE_ASR: &str = "asr";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ModelKind {
    Tts,
    Asr,
    Other,
}

const ASR_MARKERS: &[&str] = &[
    "asr",
    "whisper",
    "transcrib",
    "speech-to-text",
    "speech_to_text",
    "speech2text",
    "sensevoice",
    "paraformer",
    "funasr",
    "stt-",
    "-stt",
    "_stt",
];

const TTS_MARKERS: &[&str] = &[
    "tts",
    "text-to-speech",
    "text_to_speech",
    "text2speech",
    "speechsynth",
    "speech-synth",
    "speech_synth",
    "cosyvoice",
    "fish-speech",
    "gpt-sovits",
    "sovits",
    "kokoro",
];

/// Models whose names look like speech but are not usable through the
/// synchronous text-to-speech adapters (streaming sessions, voice cloning).
const UNSUPPORTED_MARKERS: &[&str] = &[
    "realtime",
    "voice-clone",
    "voice_clone",
    "voice-design",
    "voice_design",
];

const METADATA_KEYS: &[&str] = &[
    "type",
    "model_type",
    "modelType",
    "task",
    "tasks",
    "capabilities",
    "capability",
    "output_modalities",
    "outputModalities",
    "modalities",
    "category",
    "pipeline_tag",
    "mode",
    "endpoint",
    "endpoints",
    "supported_endpoint_types",
    "labels",
    "tags",
    "model_class",
];

fn contains_any(haystack: &str, needles: &[&str]) -> bool {
    needles.iter().any(|needle| haystack.contains(needle))
}

/// Classify a single model id. The id is the primary signal because many
/// OpenAI-compatible `/models` responses only contain `{ "id": "..." }`.
/// Structured capability fields are used when present.
pub fn classify_model(_provider_id: &str, id: &str, raw: Option<&Value>) -> ModelKind {
    let name = id.trim().to_ascii_lowercase();
    if name.is_empty() {
        return ModelKind::Other;
    }

    // Recognition models always win: `whisper-tts` is still an ASR model.
    if contains_any(&name, ASR_MARKERS) {
        return ModelKind::Asr;
    }
    if contains_any(&name, UNSUPPORTED_MARKERS) {
        return ModelKind::Other;
    }

    let meta_kind = raw.and_then(metadata_kind);
    if contains_any(&name, TTS_MARKERS) {
        return ModelKind::Tts;
    }
    // MiniMax names its speech models `speech-2.8-hd`, `speech-02-hd`, ...
    // Gateways may expose them under any provider id, so recognise the prefix
    // globally (`speech-to-text` was already captured as ASR above).
    if name.starts_with("speech-") || name.starts_with("speech_") {
        return ModelKind::Tts;
    }
    if meta_kind.is_some() {
        return meta_kind.unwrap_or(ModelKind::Other);
    }
    ModelKind::Other
}

fn metadata_kind(raw: &Value) -> Option<ModelKind> {
    let mut tts = false;
    let mut asr = false;
    let mut stack: Vec<(&Value, u8)> = vec![(raw, 0)];
    while let Some((value, depth)) = stack.pop() {
        if depth > 3 {
            continue;
        }
        match value {
            Value::Object(map) => {
                for (key, child) in map {
                    if METADATA_KEYS.iter().any(|allowed| allowed.eq_ignore_ascii_case(key)) {
                        scan_hint(child, &mut tts, &mut asr);
                    }
                    if child.is_object() || child.is_array() {
                        stack.push((child, depth + 1));
                    }
                }
            }
            Value::Array(items) => {
                for item in items {
                    if item.is_object() || item.is_array() {
                        stack.push((item, depth + 1));
                    }
                }
            }
            _ => {}
        }
    }
    if tts {
        Some(ModelKind::Tts)
    } else if asr {
        Some(ModelKind::Asr)
    } else {
        None
    }
}

fn scan_hint(value: &Value, tts: &mut bool, asr: &mut bool) {
    match value {
        Value::String(text) => scan_text(text, tts, asr),
        Value::Array(items) => {
            for item in items {
                scan_hint(item, tts, asr);
            }
        }
        Value::Object(map) => {
            for (key, child) in map {
                // `{ "tts": true }` style capability maps.
                let key_lower = key.to_ascii_lowercase();
                if child.as_bool() == Some(true) {
                    if key_lower == "tts" || key_lower.contains("speech") && key_lower.contains("synth") {
                        *tts = true;
                    }
                    if key_lower == "asr" || key_lower.contains("transcri") {
                        *asr = true;
                    }
                }
                scan_hint(child, tts, asr);
            }
        }
        _ => {}
    }
}

fn scan_text(text: &str, tts: &mut bool, asr: &mut bool) {
    let lower = text.to_ascii_lowercase();
    if contains_any(
        &lower,
        &[
            "text-to-speech",
            "text_to_speech",
            "text2speech",
            "speech-synthesis",
            "speech_synthesis",
            "speech synthesis",
            "audio.speech",
            "audio/speech",
            "speechsynthesizer",
        ],
    ) || lower == "tts"
        || lower.starts_with("tts-")
        || lower.ends_with("-tts")
        || lower.ends_with("_tts")
    {
        *tts = true;
    }
    if contains_any(
        &lower,
        &[
            "speech-to-text",
            "speech_to_text",
            "speech2text",
            "speech recognition",
            "audio.transcriptions",
            "audio/transcriptions",
            "transcribe",
        ],
    ) || lower == "asr"
        || lower.starts_with("asr-")
        || lower.ends_with("-asr")
        || lower.ends_with("_asr")
    {
        *asr = true;
    }
}

fn kind_for_purpose(purpose: &str) -> ModelKind {
    if purpose.eq_ignore_ascii_case(PURPOSE_ASR) {
        ModelKind::Asr
    } else {
        ModelKind::Tts
    }
}

/// Keep only models whose detected kind matches `purpose`.
/// `rows` is parallel to `ids`; missing rows are treated as id-only entries.
pub fn filter_models(
    provider_id: &str,
    purpose: &str,
    ids: &[String],
    rows: &[Value],
) -> Vec<String> {
    let wanted = kind_for_purpose(purpose);
    ids.iter()
        .enumerate()
        .filter(|(index, id)| {
            classify_model(provider_id, id, rows.get(*index)) == wanted
        })
        .map(|(_, id)| id.clone())
        .collect()
}

/// Built-in fallback list for each purpose, so a provider that only exposes
/// chat models (DeepSeek) still resolves to its dedicated speech model.
pub fn fallback_models<T: AsRef<str>>(
    purpose: &str,
    tts_models: &[T],
    asr_models: &[T],
) -> Vec<String> {
    let source = if purpose.eq_ignore_ascii_case(PURPOSE_ASR) {
        asr_models
    } else {
        tts_models
    };
    source.iter().map(|id| id.as_ref().to_string()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn ids(list: &[&str]) -> Vec<String> {
        list.iter().map(|id| id.to_string()).collect()
    }

    #[test]
    fn classifies_common_tts_models_from_gateways() {
        let cases = [
            ("qwen", "qwen3-tts-flash"),
            ("qwen", "qwen-audio-3.1-tts-flash"),
            ("qwen", "qwen-audio-3.1-tts-plus"),
            ("openai", "gpt-4o-mini-tts"),
            ("openai", "tts-1"),
            ("openai", "tts-1-hd"),
            ("minimax", "speech-2.8-hd"),
            ("minimax", "speech-02-hd"),
            ("openai", "speech-2.8-hd"),
            ("glm", "glm-tts"),
            ("mimo", "mimo-v2.5-tts"),
            ("deepseek", "tts"),
        ];
        for (provider, id) in cases {
            assert_eq!(
                classify_model(provider, id, None),
                ModelKind::Tts,
                "{provider}/{id}"
            );
        }
    }

    #[test]
    fn hides_chat_embedding_and_asr_models_from_tts_list() {
        let all = ids(&[
            "deepseek-v4.1-flash",
            "MiniMax/MiniMax-M4",
            "qwen4-35b-a3b",
            "glm-5.4",
            "ZHIPU/GLM-5.4",
            "stepfun/step-5",
            "qwen3-coder-flash-2025-07-28",
            "qwen-deep-research",
            "text-embedding-3-large",
            "qwen3-asr-flash",
            "whisper-1",
            "gpt-4o-mini-transcribe",
            "qwen3-tts-flash",
            "qwen-audio-3.1-tts-plus",
        ]);
        let kept = filter_models("qwen", PURPOSE_TTS, &all, &[]);
        assert_eq!(kept, ids(&["qwen3-tts-flash", "qwen-audio-3.1-tts-plus"]));
    }

    #[test]
    fn asr_purpose_keeps_only_recognition_models() {
        let all = ids(&[
            "qwen3-tts-flash",
            "qwen3-asr-flash",
            "whisper-1",
            "gpt-4o-transcribe",
            "gpt-4o-mini-tts",
        ]);
        let kept = filter_models("openai", PURPOSE_ASR, &all, &[]);
        assert_eq!(
            kept,
            ids(&["qwen3-asr-flash", "whisper-1", "gpt-4o-transcribe"])
        );
    }

    #[test]
    fn deepseek_chat_models_are_not_tts() {
        let all = ids(&["deepseek-chat", "deepseek-reasoner", "deepseek-v4.1-flash"]);
        assert!(filter_models("deepseek", PURPOSE_TTS, &all, &[]).is_empty());
        assert_eq!(
            fallback_models(PURPOSE_TTS, &ids(&["tts"]), &ids(&[])),
            ids(&["tts"])
        );
    }

    #[test]
    fn unsupported_streaming_and_cloning_models_are_hidden() {
        for id in [
            "qwen3-tts-vc-realtime-2025-09-01",
            "qwen3-tts-voice-clone",
            "qwen-voice-design",
        ] {
            assert_eq!(classify_model("qwen", id, None), ModelKind::Other, "{id}");
        }
    }

    #[test]
    fn structured_capabilities_can_rescue_an_opaque_id() {
        let raw = json!({ "id": "acme-voice-x", "capabilities": ["text-to-speech"] });
        assert_eq!(
            classify_model("openai", "acme-voice-x", Some(&raw)),
            ModelKind::Tts
        );
        let raw = json!({ "id": "acme-listen", "type": "speech-to-text" });
        assert_eq!(
            classify_model("openai", "acme-listen", Some(&raw)),
            ModelKind::Asr
        );
        let raw = json!({ "id": "opaque-chat", "type": "chat", "capabilities": ["text"] });
        assert_eq!(
            classify_model("openai", "opaque-chat", Some(&raw)),
            ModelKind::Other
        );
    }
}
