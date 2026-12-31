use crate::audio::{self, ComposeLine, IntroSpec};
use crate::ai_format;
use crate::export::{self, ExportMeta};
use crate::model_filter;
use crate::models::*;
use crate::providers::{asr, synthesize, SynthRequest};
use crate::ssml;
use crate::storage::{slug, AppState};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, State};

fn line_provider_id(project: &Project, line: &Line) -> String {
    line.provider_id
        .as_deref()
        .filter(|id| !id.trim().is_empty())
        .unwrap_or(&project.settings.provider_id)
        .to_string()
}

fn line_voice(project: &Project, line: &Line) -> String {
    if let Some(voice) = line
        .voice
        .as_deref()
        .filter(|voice| !voice.trim().is_empty())
    {
        return voice.to_string();
    }

    let provider_id = line_provider_id(project, line);
    if provider_id == project.settings.provider_id {
        return match project.settings.mode {
            ReadingMode::Single => project.settings.voices.single.clone(),
            ReadingMode::Dialogue => match line.speaker {
                Speaker::Male => project.settings.voices.male.clone(),
                Speaker::Female => project.settings.voices.female.clone(),
                Speaker::Narrator => {
                    let narrator = project.settings.voices.narrator.trim();
                    if narrator.is_empty() {
                        project.settings.voices.single.clone()
                    } else {
                        narrator.to_string()
                    }
                }
            },
        };
    }

    // A per-line provider override has its own voice catalogue. If the user did
    // not pin a voice, pick the first voice matching the line's role.
    if let Some(info) = provider_catalog().into_iter().find(|p| p.id == provider_id) {
        let preferred = match line.speaker {
            Speaker::Male => info.male_voices.first().map(|v| v.id.clone()),
            Speaker::Female | Speaker::Narrator => info.female_voices.first().map(|v| v.id.clone()),
        };
        preferred.unwrap_or_else(|| project.settings.voices.single.clone())
    } else {
        project.settings.voices.single.clone()
    }
}

fn line_hash(
    project: &Project,
    line: &Line,
    provider_id: &str,
    model: &str,
    voice: &str,
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(provider_id.as_bytes());
    hasher.update(b"\0");
    hasher.update(voice.as_bytes());
    hasher.update(b"\0");
    hasher.update(model.as_bytes());
    hasher.update(b"\0");
    hasher.update(line.text.as_bytes());
    hasher.update(b"\0");
    hasher.update(serde_json::to_string(&line.ssml).unwrap_or_default().as_bytes());
    hasher.update(b"\0");
    hasher.update(format!("{:.3}", project.settings.speed).as_bytes());
    hasher.update(b"\0");
    hasher.update(format!("{:.3}", project.settings.pitch).as_bytes());
    hex::encode(hasher.finalize())
}

fn sniff_extension(bytes: &[u8]) -> &'static str {
    if bytes.starts_with(b"RIFF") {
        "wav"
    } else if bytes.starts_with(b"ID3")
        || bytes.starts_with(&[0xff, 0xfb])
        || bytes.starts_with(&[0xff, 0xf3])
    {
        "mp3"
    } else if bytes.starts_with(b"fLaC") {
        "flac"
    } else if bytes.starts_with(b"OggS") {
        "ogg"
    } else if bytes.len() > 8 && &bytes[4..8] == b"ftyp" {
        "m4a"
    } else {
        "mp3"
    }
}

fn provider_config(state: &AppState, provider_id: &str) -> Result<ProviderConfig, String> {
    state.provider_config(provider_id)
}

fn ensure_provider_ready(config: &ProviderConfig) -> Result<(), String> {
    if config.id != "edge" && config.api_key.trim().is_empty() {
        let local = config.base_url.contains("localhost")
            || config.base_url.contains("127.0.0.1")
            || config.base_url.contains("0.0.0.0");
        if !local {
            return Err(format!(
                "{} 尚未配置 API Key，请在设置中填写后再合成",
                config.id.to_uppercase()
            ));
        }
    }
    Ok(())
}

fn normalize_qwen_audio_voice(line: &Line, model: &str, voice: &str) -> String {
    if model.starts_with("qwen-audio-3.1") {
        let legacy = matches!(
            voice,
            "Cherry" | "Serena" | "Chelsie" | "Ethan" | "Dylan" | "longanhuan" | "longxiaochun"
        );
        if !legacy {
            return voice.to_string();
        }
        return match line.speaker {
            Speaker::Male => "Eric_v3.1".to_string(),
            Speaker::Narrator => "Emily_v3.1".to_string(),
            Speaker::Female => "Emily_v3.1".to_string(),
        };
    }
    if voice.ends_with("_v3.1") {
        return match line.speaker {
            Speaker::Male => "Ethan".to_string(),
            Speaker::Narrator | Speaker::Female => "Cherry".to_string(),
        };
    }
    voice.to_string()
}
fn edge_trim_for(line: &Line, samples: &[f32], hash: &str) -> (u32, u32) {
    let manual_is_current = line.trim_manual
        && line
            .audio
            .as_ref()
            .map(|audio| audio.hash == hash)
            .unwrap_or(false);
    if manual_is_current {
        audio::clamp_edge_trim(samples, line.trim_start_ms, line.trim_end_ms)
    } else {
        audio::detect_edge_trim(samples)
    }
}

async fn synthesize_line_to_cache(
    state: &AppState,
    project: &Project,
    line: &Line,
    force: bool,
) -> Result<SynthesisResult, String> {
    let provider_id = line_provider_id(project, line);
    let config = provider_config(state, &provider_id)?;
    let requested_voice = line_voice(project, line);
    if requested_voice.trim().is_empty() {
        return Err("尚未选择音色".into());
    }
    let model = line
        .model
        .as_deref()
        .filter(|model| !model.trim().is_empty())
        .map(str::to_string)
        .or_else(|| {
            if provider_id == project.settings.provider_id
                && !project.settings.model.trim().is_empty()
            {
                Some(project.settings.model.clone())
            } else {
                None
            }
        })
        .unwrap_or_else(|| config.model.clone());
    let voice = if provider_id == "qwen" {
        normalize_qwen_audio_voice(line, &model, &requested_voice)
    } else {
        requested_voice
    };
    let hash = line_hash(project, line, &provider_id, &model, &voice);
    let cache_path = state.cache_dir.join(format!("{hash}.wav"));
    if !force && cache_path.exists() {
        let samples = tokio::task::spawn_blocking({
            let path = cache_path.clone();
            move || audio::read_audio_file(path.to_string_lossy().as_ref())
        })
        .await
        .map_err(|e| e.to_string())??;
        let size = std::fs::metadata(&cache_path).map(|m| m.len()).unwrap_or(0);
        let raw_duration_ms = audio::duration_ms(&samples);
        let (trim_start_ms, trim_end_ms) = edge_trim_for(line, &samples, &hash);
        return Ok(SynthesisResult {
            path: cache_path.to_string_lossy().to_string(),
            duration_ms: raw_duration_ms.saturating_sub(trim_start_ms + trim_end_ms),
            raw_duration_ms,
            trim_start_ms,
            trim_end_ms,
            provider_id: provider_id.clone(),
            voice_id: voice.clone(),
            size_bytes: size,
            cached: true,
            hash,
        });
    }

    ensure_provider_ready(&config)?;
    let instruction = if line.speaker == Speaker::Narrator {
        "A clear, neutral English examiner or narrator voice. Formal, unhurried, precise articulation, as heard before an exam listening section.".to_string()
    } else {
        match project.settings.mode {
            ReadingMode::Dialogue => "Clear, natural English for a school listening exercise. Keep the delivery grounded and conversational, with precise consonants and no exaggerated emotion.".to_string(),
            ReadingMode::Single => "A calm, articulate English narrator for an exam listening passage. Neutral accent, measured pace, small pauses at punctuation.".to_string(),
        }
    };
    let mut speed = project.settings.speed;
    let mut pitch = project.settings.pitch;
    let char_len = line.text.chars().count() as u32;
    for tag in &line.ssml {
        if tag.kind == "prosody" && tag.start == 0 && tag.end == char_len {
            speed *= tag.value.parse::<f32>().unwrap_or(1.0).clamp(0.5, 2.0);
            pitch += tag.value2.parse::<f32>().unwrap_or(0.0).clamp(-12.0, 12.0);
        }
    }
    let qwen_phoneme = provider_id == "qwen"
        && model.starts_with("qwen-audio-3.1")
        && ssml::has_phoneme(line);
    let qwen_language = if qwen_phoneme
        && line.ssml.iter().any(|tag| tag.kind == "phoneme" && tag.value == "py")
    {
        "zh"
    } else {
        "en"
    };
    let mut req = SynthRequest {
        text: line.text.clone(),
        voice: voice.clone(),
        model,
        speed: speed.clamp(0.5, 2.0),
        pitch: pitch.clamp(-12.0, 12.0),
        language: qwen_language.into(),
        instruction,
        ssml: None,
    };
    // Edge rejects raw SSML documents in practice, so only Qwen-Audio-3.1
    // takes the phoneme document. Every other case keeps the reliable local
    // chunk path with local pauses and `<sub>` replacement.
    let samples = if qwen_phoneme {
        req.ssml = Some(ssml::qwen_document(line));
        let raw = synthesize(&state.client, &config, &req).await?;
        let ext = sniff_extension(&raw).to_string();
        tokio::task::spawn_blocking(move || audio::decode_audio(&raw, &ext))
            .await
            .map_err(|e| e.to_string())??
    } else {
        let chunks = ssml::local_chunks(line);
        let mut combined: Vec<f32> = Vec::new();
        for (index, (text, pause_after)) in chunks.iter().enumerate() {
            let mut part = req.clone();
            part.text = text.clone();
            part.ssml = None;
            let raw = synthesize(&state.client, &config, &part).await?;
            let ext = sniff_extension(&raw).to_string();
            let decoded = tokio::task::spawn_blocking(move || audio::decode_audio(&raw, &ext))
                .await
                .map_err(|e| e.to_string())??;
            combined.extend(decoded);
            if index + 1 < chunks.len() {
                combined.extend(audio::silence(*pause_after));
            }
        }
        combined
    };
    let raw_duration_ms = audio::duration_ms(&samples);
    let (trim_start_ms, trim_end_ms) = edge_trim_for(line, &samples, &hash);
    let write_path = cache_path.clone();
    tokio::task::spawn_blocking(move || audio::write_wav(&write_path, &samples))
        .await
        .map_err(|e| e.to_string())??;
    let size = std::fs::metadata(&cache_path).map(|m| m.len()).unwrap_or(0);
    Ok(SynthesisResult {
        path: cache_path.to_string_lossy().to_string(),
        duration_ms: raw_duration_ms.saturating_sub(trim_start_ms + trim_end_ms),
        raw_duration_ms,
        trim_start_ms,
        trim_end_ms,
        provider_id,
        voice_id: voice,
        size_bytes: size,
        cached: false,
        hash,
    })
}

#[tauri::command]
pub fn bootstrap(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let mut projects = state.list_projects()?;
    let settings = state.load_settings()?;
    for project in &mut projects {
        for line in &mut project.lines {
            if let Some(audio) = &line.audio {
                if !Path::new(&audio.path).exists() {
                    line.audio = None;
                }
            }
            if let Some(prompt) = &line.prompt_audio {
                if prompt.path.is_empty() || !Path::new(&prompt.path).exists() {
                    line.prompt_audio = None;
                }
            }
        }
    }
    if settings.last_project_id.is_none() {
        if let Some(project) = projects.first() {
            let mut fixed = settings.clone();
            fixed.last_project_id = Some(project.id.clone());
            let _ = state.save_settings(fixed);
        }
    }
    Ok(serde_json::json!({
        "projects": projects,
        "settings": state.load_settings()?,
        "catalog": provider_catalog(),
    }))
}

#[tauri::command]
pub fn list_projects(state: State<'_, AppState>) -> Result<Vec<Project>, String> {
    state.list_projects()
}

#[tauri::command]
pub fn create_project(
    state: State<'_, AppState>,
    input: ProjectCreateInput,
) -> Result<Project, String> {
    state.create_project(input)
}

#[tauri::command]
pub fn save_project(state: State<'_, AppState>, project: Project) -> Result<Project, String> {
    state.save_project(project)
}

#[tauri::command]
pub fn duplicate_project(state: State<'_, AppState>, id: String) -> Result<Project, String> {
    state.duplicate_project(&id)
}

#[tauri::command]
pub fn delete_project(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.delete_project(&id)
}

#[tauri::command]
pub fn save_settings(
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    state.save_settings(settings)
}

#[tauri::command]
pub fn provider_catalog_command() -> Vec<ProviderInfo> {
    provider_catalog()
}

#[tauri::command]
pub async fn synthesize_line(
    state: State<'_, AppState>,
    mut project: Project,
    line_id: String,
    force: bool,
) -> Result<SynthesisResult, String> {
    let index = project
        .lines
        .iter()
        .position(|line| line.id == line_id)
        .ok_or_else(|| "找不到该句".to_string())?;
    let line = project.lines[index].clone();
    if line.text.trim().is_empty() {
        return Err("句子为空".into());
    }
    let result = synthesize_line_to_cache(&state, &project, &line, force).await?;
    let manual_is_current = line.trim_manual
        && line
            .audio
            .as_ref()
            .map(|audio| audio.hash == result.hash)
            .unwrap_or(false);
    if !manual_is_current {
        project.lines[index].trim_start_ms = result.trim_start_ms;
        project.lines[index].trim_end_ms = result.trim_end_ms;
        project.lines[index].trim_manual = false;
    }
    project.lines[index].audio = Some(LineAudio {
        path: result.path.clone(),
        duration_ms: result.duration_ms,
        raw_duration_ms: result.raw_duration_ms,
        hash: result.hash.clone(),
        provider_id: result.provider_id.clone(),
        voice_id: result.voice_id.clone(),
    });
    state.save_project(project)?;
    Ok(result)
}

#[tauri::command]
pub async fn auto_trim_line(
    project: Project,
    line_id: String,
) -> Result<TrimInfo, String> {
    let line = project
        .lines
        .iter()
        .find(|line| line.id == line_id)
        .ok_or_else(|| "找不到该句".to_string())?;
    let audio_info = line
        .audio
        .as_ref()
        .ok_or_else(|| "这句话还没有生成音频".to_string())?;
    let path = audio_info.path.clone();
    let samples = tokio::task::spawn_blocking(move || audio::read_audio_file(&path))
        .await
        .map_err(|e| e.to_string())??;
    let raw_duration_ms = audio::duration_ms(&samples);
    let (trim_start_ms, trim_end_ms) = audio::detect_edge_trim(&samples);
    Ok(TrimInfo {
        raw_duration_ms,
        duration_ms: raw_duration_ms.saturating_sub(trim_start_ms + trim_end_ms),
        trim_start_ms,
        trim_end_ms,
    })
}

#[tauri::command]
pub async fn list_provider_models(
    state: State<'_, AppState>,
    provider_id: String,
    base_url: String,
    api_key: String,
    purpose: Option<String>,
) -> Result<ModelList, String> {
    let purpose = if purpose
        .as_deref()
        .map(|value| value.eq_ignore_ascii_case(model_filter::PURPOSE_ASR))
        .unwrap_or(false)
    {
        model_filter::PURPOSE_ASR.to_string()
    } else {
        model_filter::PURPOSE_TTS.to_string()
    };
    let catalog = provider_catalog();
    let info = catalog
        .iter()
        .find(|provider| provider.id == provider_id)
        .ok_or_else(|| format!("未知供应商 {provider_id}"))?;
    let fallback = |message: Option<String>| -> ModelList {
        ModelList {
            provider_id: provider_id.clone(),
            models: model_filter::fallback_models(&purpose, &info.models, &info.asr_models),
            source: "builtin".into(),
            message,
            hidden_count: 0,
            purpose: purpose.clone(),
            builtin_added: 0,
        }
    };
    if provider_id == "edge" {
        return Ok(fallback(Some(
            "Edge TTS 的模型由客户端固定，不需要远程模型列表。".into(),
        )));
    }
    if provider_id == "deepseek" && purpose != model_filter::PURPOSE_ASR {
        // DeepSeek's /models only enumerates chat/reasoning models. Its audio
        // tool endpoint always uses the dedicated built-in `tts` model.
        return Ok(fallback(Some(
            "DeepSeek 的 /models 只返回对话模型，已直接使用内置 TTS 模型「tts」。".into(),
        )));
    }
    if purpose == model_filter::PURPOSE_ASR && !info.supports_asr {
        return Ok(fallback(Some(format!(
            "{} 暂不支持录音转写，可改用 Qwen、MiMo 或 OpenAI。",
            info.name
        ))));
    }
    if api_key.trim().is_empty() {
        return Ok(fallback(Some(
            "尚未配置 API Key，暂用内置模型列表。".into(),
        )));
    }
    let base = if base_url.trim().is_empty() {
        info.default_base_url.clone()
    } else {
        base_url.trim().trim_end_matches('/').to_string()
    };
    let endpoint = models_endpoint(&provider_id, &base);
    let response = state
        .client
        .get(&endpoint)
        .bearer_auth(api_key.trim())
        .header("Accept", "application/json")
        .send()
        .await;
    let response = match response {
        Ok(response) => response,
        Err(error) => {
            return Ok(fallback(Some(format!(
                "无法连接供应商模型列表：{error}"
            ))));
        }
    };
    let status = response.status();
    let value: serde_json::Value = match response.json().await {
        Ok(value) => value,
        Err(error) => {
            return Ok(fallback(Some(format!(
                "模型列表返回无法解析：{error}"
            ))));
        }
    };
    if !status.is_success() {
        return Ok(fallback(Some(format!(
            "供应商模型列表返回 {status}：{}",
            brief_json(&value)
        ))));
    }
    let (all_ids, rows) = collect_remote_models(&value);
    if all_ids.is_empty() {
        return Ok(fallback(Some(
            "供应商没有返回可用模型，已回退内置列表。".into(),
        )));
    }
    let total = all_ids.len();
    let remote_models = model_filter::filter_models(&provider_id, &purpose, &all_ids, &rows);
    let hidden_count = total - remote_models.len();
    if remote_models.is_empty() {
        let message = if purpose == model_filter::PURPOSE_ASR {
            format!(
                "供应商实时返回的 {total} 个模型里没有可识别的语音识别模型，已改用内置转写模型。"
            )
        } else {
            format!("供应商实时返回的 {total} 个模型里没有 TTS 模型，已改用内置 TTS 模型。")
        };
        return Ok(ModelList {
            hidden_count,
            ..fallback(Some(message))
        });
    }
    // Provider model lists are often incomplete: workspace-only Qwen-Audio-3.1
    // voices and freshly released speech models can be callable even though
    // `/models` omits them. Keep the catalogue entries visible alongside live
    // results so they never disappear from the picker.
    let builtin = model_filter::fallback_models(&purpose, &info.models, &info.asr_models);
    let mut models = builtin.clone();
    let mut builtin_added = 0usize;
    for model in remote_models {
        if !models.iter().any(|item| item == &model) {
            models.push(model);
        }
    }
    for model in &builtin {
        if !all_ids.iter().any(|item| item == model) {
            builtin_added += 1;
        }
    }
    let message = if builtin_added > 0 {
        Some(format!(
            "已合并 {builtin_added} 个内置模型；供应商列表未返回的版本仍可直接选用。"
        ))
    } else {
        None
    };
    Ok(ModelList {
        provider_id,
        models,
        source: "remote".into(),
        message,
        hidden_count,
        purpose,
        builtin_added,
    })
}

/// Accept both the standard `{ data: [{ id, ... }] }` shape and the
/// `{ models: ["id", ...] }` shape used by some OpenAI-compatible gateways.
fn collect_remote_models(value: &serde_json::Value) -> (Vec<String>, Vec<serde_json::Value>) {
    let mut ids: Vec<String> = Vec::new();
    let mut rows: Vec<serde_json::Value> = Vec::new();
    if let Some(list) = value.get("data").and_then(|v| v.as_array()) {
        for row in list {
            if let Some(id) = row.get("id").and_then(|v| v.as_str()) {
                push_remote_model(&mut ids, &mut rows, id, row);
            }
        }
    }
    if ids.is_empty() {
        if let Some(list) = value.get("models").and_then(|v| v.as_array()) {
            for row in list {
                let id = row
                    .as_str()
                    .or_else(|| row.get("id").and_then(|v| v.as_str()))
                    .or_else(|| row.get("name").and_then(|v| v.as_str()));
                if let Some(id) = id {
                    push_remote_model(&mut ids, &mut rows, id, row);
                }
            }
        }
    }
    (ids, rows)
}

fn push_remote_model(
    ids: &mut Vec<String>,
    rows: &mut Vec<serde_json::Value>,
    id: &str,
    row: &serde_json::Value,
) {
    let id = id.trim();
    if !id.is_empty() && !ids.iter().any(|item| item == id) {
        ids.push(id.to_string());
        rows.push(row.clone());
    }
}

fn brief_json(value: &serde_json::Value) -> String {
    let text = value.to_string();
    let truncated: String = text.chars().take(260).collect();
    if text.chars().count() > 260 {
        format!("{truncated}…")
    } else {
        truncated
    }
}

fn models_endpoint(provider_id: &str, base: &str) -> String {
    let base = base.trim().trim_end_matches('/');
    if provider_id == "qwen" {
        if base.ends_with("/models") {
            return base.to_string();
        }
        let lower = base.to_ascii_lowercase();
        if lower.contains("aliyuncs.com")
            || lower.contains("qianwenaiapi.com")
            || lower.contains("dashscope")
        {
            let origin = base
                .find("://")
                .map(|scheme| {
                    let host_start = scheme + 3;
                    let rest = &base[host_start..];
                    match rest.find('/') {
                        Some(slash) => &base[..host_start + slash],
                        None => base,
                    }
                })
                .unwrap_or(base);
            return format!("{origin}/compatible-mode/v1/models");
        }
    }
    if base.ends_with("/models") {
        return base.to_string();
    }
    if base.ends_with("/v1") {
        return format!("{base}/models");
    }
    if base.contains("/v1/") {
        return format!("{base}/models");
    }
    format!("{base}/v1/models")
}

#[tauri::command]
pub async fn github_contributors(
    state: State<'_, AppState>,
) -> Result<Vec<GithubContributor>, String> {
    let response = state
        .client
        .get("https://api.github.com/repos/xjhjtz/soundpage/contributors?per_page=100")
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("无法连接 GitHub：{e}"))?;
    if !response.status().is_success() {
        return Err(format!("GitHub Contributors API 返回 {}", response.status()));
    }
    let rows: Vec<GithubContributor> = response
        .json()
        .await
        .map_err(|e| format!("无法读取贡献者数据：{e}"))?;
    Ok(rows)
}

#[tauri::command]
pub async fn render_project(
    app: AppHandle,
    state: State<'_, AppState>,
    mut project: Project,
) -> Result<RenderResult, String> {
    if state
        .rendering
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("已有合成任务正在进行".into());
    }
    state.reset_cancel();

    let result = render_project_inner(&app, &state, &mut project).await;
    state.rendering.store(false, Ordering::SeqCst);
    if result.is_err() {
        let _ = app.emit(
            "render-progress",
            RenderProgress {
                stage: "error".into(),
                current: 0,
                total: project.lines.len(),
                percent: 0.0,
                message: result.as_ref().err().cloned().unwrap_or_default(),
                line_id: None,
                preview_path: None,
            },
        );
    }
    result
}

async fn render_project_inner(
    app: &AppHandle,
    state: &AppState,
    project: &mut Project,
) -> Result<RenderResult, String> {
    if project.lines.is_empty() {
        return Err("脚本为空，至少需要一句台词".into());
    }
    if project.lines.iter().all(|line| line.text.trim().is_empty()) {
        return Err("脚本中没有可合成的内容".into());
    }
    let total = project.lines.len();
    let mut line_samples: Vec<Vec<f32>> = Vec::with_capacity(total);
    let mut prompt_samples: Vec<Option<Vec<f32>>> = Vec::with_capacity(total);
    let mut pauses: Vec<u32> = Vec::with_capacity(total);
    let mut cached_lines = 0usize;
    let mut synthesized_lines = 0usize;

    for index in 0..total {
        let line = project.lines[index].clone();
        if state.should_cancel() {
            return Err("已取消合成".into());
        }
        if line.text.trim().is_empty() {
            return Err(format!("第 {} 句为空，请补充文本或删除该句", index + 1));
        }
        let percent = 4.0 + (index as f64 / total as f64) * 78.0;
        let _ = app.emit(
            "render-progress",
            RenderProgress {
                stage: "synthesize".into(),
                current: index + 1,
                total,
                percent,
                message: format!("正在合成第 {} / {} 句", index + 1, total),
                line_id: Some(line.id.clone()),
                preview_path: line.audio.as_ref().map(|a| a.path.clone()),
            },
        );
        let result = synthesize_line_to_cache(state, project, &line, false).await?;
        if result.cached {
            cached_lines += 1;
        } else {
            synthesized_lines += 1;
        }
        let manual_is_current = line.trim_manual
            && line
                .audio
                .as_ref()
                .map(|audio| audio.hash == result.hash)
                .unwrap_or(false);
        if !manual_is_current {
            project.lines[index].trim_start_ms = result.trim_start_ms;
            project.lines[index].trim_end_ms = result.trim_end_ms;
            project.lines[index].trim_manual = false;
        }
        project.lines[index].audio = Some(LineAudio {
            path: result.path.clone(),
            duration_ms: result.duration_ms,
            raw_duration_ms: result.raw_duration_ms,
            hash: result.hash.clone(),
            provider_id: result.provider_id.clone(),
            voice_id: result.voice_id.clone(),
        });
        let samples = tokio::task::spawn_blocking({
            let path = result.path.clone();
            move || audio::read_audio_file(&path)
        })
        .await
        .map_err(|e| e.to_string())??;
        line_samples.push(audio::trim_audio(
            &samples,
            result.trim_start_ms,
            result.trim_end_ms,
        ));
        // A prompt clip belongs to the gap after this line and before the next
        // line. Clips attached to the final line are ignored until the line
        // moves back above another line.
        let cue = if index + 1 < total {
            line.prompt_audio.as_ref().map(|prompt| {
                let path = prompt.path.clone();
                let gain_db = prompt.gain_db;
                (path, gain_db)
            })
        } else {
            None
        };
        let cue_samples = match cue {
            Some((path, gain_db)) => {
                let cue_index = index + 1;
                Some(
                    tokio::task::spawn_blocking(move || audio::read_prompt_audio(&path, gain_db))
                        .await
                        .map_err(|e| e.to_string())?
                        .map_err(|e| format!("第 {cue_index} 句后的提示音频无法读取：{e}"))?,
                )
            }
            None => None,
        };
        prompt_samples.push(cue_samples);
        // The trailing gap is represented by `settings.tail_ms`, not by a pause
        // after the final line; avoid counting both.
        pauses.push(if index + 1 == total {
            0
        } else {
            project.lines[index].pause_after_ms
        });
        tokio::time::sleep(std::time::Duration::from_millis(80)).await;
    }

    // Persist line assets before the slower mix step.
    state.save_project(project.clone())?;

    if state.should_cancel() {
        return Err("已取消合成".into());
    }
    let _ = app.emit(
        "render-progress",
        RenderProgress {
            stage: "mix".into(),
            current: total,
            total,
            percent: 86.0,
            message: "正在混入前奏、提示音频与停顿".into(),
            line_id: None,
            preview_path: None,
        },
    );

    let intro_spec = IntroSpec {
        enabled: project.settings.intro.enabled,
        source: project.settings.intro.source.clone(),
        path: project.settings.intro.path.clone(),
        gain_db: project.settings.intro.gain_db,
        fade_in_ms: project.settings.intro.fade_in_ms,
        fade_out_ms: project.settings.intro.fade_out_ms,
        duration_ms: project.settings.intro.duration_ms,
    };
    let intro = tokio::task::spawn_blocking(move || audio::render_intro(&intro_spec))
        .await
        .map_err(|e| e.to_string())??;

    let compose_lines: Vec<ComposeLine> = line_samples
        .iter()
        .enumerate()
        .map(|(index, samples)| ComposeLine {
            samples,
            prompt: prompt_samples[index].as_deref(),
            pause_after_ms: pauses[index],
        })
        .collect();
    let mixed = audio::compose(
        &compose_lines,
        intro.as_deref(),
        project.settings.tail_ms,
        project.settings.normalize,
    );

    let export_settings = project.settings.export.clone();
    let format = export_settings.format;
    let channels = export_settings.channels;
    let _ = app.emit(
        "render-progress",
        RenderProgress {
            stage: "write".into(),
            current: total,
            total,
            percent: 94.0,
            message: format!("正在写入整轨 {}", format.extension().to_uppercase()),
            line_id: None,
            preview_path: None,
        },
    );

    let export_dir = resolve_export_dir(state, project)?;
    let output_path =
        unique_output_path(&export_dir, &project.settings.filename, format.extension());
    let write_target = output_path.clone();
    let write_samples = mixed.clone();
    let metadata = &export_settings.metadata;
    let title = if metadata.title.trim().is_empty() {
        project.title.trim().to_string()
    } else {
        metadata.title.trim().to_string()
    };
    let artist = if metadata.artist.trim().is_empty() {
        "SoundPage".to_string()
    } else {
        metadata.artist.trim().to_string()
    };
    let album = metadata.album.trim().to_string();
    let comment = metadata.comment.trim().to_string();
    tokio::task::spawn_blocking(move || {
        let meta = ExportMeta {
            title: &title,
            artist: &artist,
            album: &album,
            comment: &comment,
        };
        export::write_audio_export(&write_target, &write_samples, format, channels, &meta)
    })
    .await
    .map_err(|e| e.to_string())??;
    let size_bytes = std::fs::metadata(&output_path)
        .map(|m| m.len())
        .map_err(|e| format!("输出文件不可读：{e}"))?;

    let fallback_name = format!("listening.{}", format.extension());
    let record = RenderRecord {
        id: new_id("render"),
        filename: output_path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or(&fallback_name)
            .to_string(),
        path: output_path.to_string_lossy().to_string(),
        duration_ms: audio::duration_ms(&mixed),
        size_bytes,
        created_at: now_iso(),
        line_count: total,
        provider_id: project.settings.provider_id.clone(),
        mode: project.settings.mode.clone(),
        format,
        channels,
    };
    project.renders.insert(0, record.clone());
    project.renders.truncate(12);
    state.save_project(project.clone())?;

    let _ = app.emit(
        "render-progress",
        RenderProgress {
            stage: "done".into(),
            current: total,
            total,
            percent: 100.0,
            message: "整轨已生成".into(),
            line_id: None,
            preview_path: Some(record.path.clone()),
        },
    );

    Ok(RenderResult {
        record,
        cached_lines,
        synthesized_lines,
    })
}

fn resolve_export_dir(state: &AppState, project: &Project) -> Result<PathBuf, String> {
    let configured = project.settings.export.directory.trim();
    if configured.is_empty() {
        let dir = state.exports_dir(&project.id)?;
        std::fs::create_dir_all(&dir).map_err(|e| format!("无法创建导出目录：{e}"))?;
        return Ok(dir);
    }
    let dir = PathBuf::from(configured);
    if !dir.is_absolute() {
        return Err("导出位置需要是绝对路径，请在「声音与成品」里重新选择文件夹".into());
    }
    if dir.exists() && !dir.is_dir() {
        return Err("导出位置不是文件夹，请重新选择".into());
    }
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("无法创建导出目录 {}：{e}", dir.display()))?;
    Ok(dir)
}

fn unique_output_path(dir: &Path, filename: &str, extension: &str) -> PathBuf {
    let base = slug(filename);
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let mut index = 0;
    loop {
        let suffix = if index == 0 {
            String::new()
        } else {
            format!("-{index}")
        };
        let path = dir.join(format!("{base}-{stamp}{suffix}.{extension}"));
        if !path.exists() {
            return path;
        }
        index += 1;
    }
}

#[tauri::command]
pub fn cancel_render(state: State<'_, AppState>) {
    state.cancel();
}

#[tauri::command]
pub fn import_intro_music(
    state: State<'_, AppState>,
    project_id: String,
    source_path: String,
) -> Result<ImportedMusic, String> {
    let source = Path::new(&source_path);
    if !source.exists() {
        return Err("找不到音频文件".into());
    }
    let ext = source
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("mp3")
        .to_ascii_lowercase();
    if !matches!(ext.as_str(), "mp3" | "wav" | "flac" | "ogg" | "m4a" | "aac") {
        return Err("仅支持 MP3 / WAV / FLAC / OGG / M4A 音频".into());
    }
    let duration = audio::probe_file_duration(&source_path)?;
    let assets = state.ensure_assets_dir(&project_id)?;
    let target = assets.join(format!("intro-{}.{}", new_id("m"), ext));
    std::fs::copy(source, &target).map_err(|e| format!("复制音频失败：{e}"))?;
    let name = source
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("自定义前奏")
        .to_string();
    Ok(ImportedMusic {
        path: target.to_string_lossy().to_string(),
        name,
        duration_ms: duration,
    })
}

#[tauri::command]
pub async fn preview_builtin_music(
    app: AppHandle,
    state: State<'_, AppState>,
    source: String,
) -> Result<String, String> {
    if !matches!(source.as_str(), "dawn" | "drift" | "hush") {
        return Err("未知的内置前奏".into());
    }
    let dir = state.root.join("cache").join("preview");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("{source}.wav"));
    if !path.exists() {
        let p = path.clone();
        tokio::task::spawn_blocking(move || audio::save_generated_preview(&p, &source, 9000))
            .await
            .map_err(|e| e.to_string())??;
    }
    let _ = app.emit("music-preview", path.to_string_lossy().to_string());
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn import_prompt_audio(
    state: State<'_, AppState>,
    project_id: String,
    source_path: String,
) -> Result<ImportedMusic, String> {
    let source = Path::new(&source_path);
    if !source.exists() {
        return Err("找不到提示音频文件".into());
    }
    let ext = source
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !matches!(ext.as_str(), "mp3" | "wav" | "flac" | "ogg" | "m4a" | "aac") {
        return Err("提示音频仅支持 MP3 / WAV / FLAC / OGG / M4A / AAC".into());
    }
    let duration_ms = audio::probe_file_duration(&source_path)
        .map_err(|e| format!("无法读取提示音频：{e}"))?;
    let assets = state.ensure_assets_dir(&project_id)?;
    let target = assets.join(format!("cue-{}.{}", new_id("p"), ext));
    std::fs::copy(source, &target).map_err(|e| format!("保存提示音频失败：{e}"))?;
    let name = source
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("提示音频")
        .to_string();
    Ok(ImportedMusic {
        path: target.to_string_lossy().to_string(),
        name,
        duration_ms,
    })
}

#[tauri::command]
pub async fn transcribe_recording(
    state: State<'_, AppState>,
    provider_id: String,
    path: String,
    model: Option<String>,
) -> Result<TranscriptionResult, String> {
    let mut config = state.provider_config(&provider_id)?;
    if let Some(model) = model.filter(|value| !value.trim().is_empty()) {
        config.asr_model = model.trim().to_string();
    }
    if config.api_key.trim().is_empty() {
        return Err("录音转写需要先配置 API Key".into());
    }
    let text = asr::transcribe(&state.client, &provider_id, &config, &path).await?;
    Ok(TranscriptionResult { text, provider_id })
}

#[tauri::command]
pub async fn ai_format_text(
    state: State<'_, AppState>,
    text: String,
    provider_id: String,
    model: String,
) -> Result<String, String> {
    let config = state.provider_config(&provider_id)?;
    ai_format::improve_text(
        &state.client,
        &provider_id,
        &config.base_url,
        &config.api_key,
        &model,
        &text,
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::models_endpoint;

    #[test]
    fn qwen_model_listing_uses_compatible_host_for_custom_endpoints() {
        assert_eq!(
            models_endpoint("qwen", "https://dashscope.aliyuncs.com"),
            "https://dashscope.aliyuncs.com/compatible-mode/v1/models"
        );
        assert_eq!(
            models_endpoint(
                "qwen",
                "https://ws123.ap-southeast-1.maas.aliyuncs.com/api/v1"
            ),
            "https://ws123.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models"
        );
        assert_eq!(
            models_endpoint("qwen", "https://ws123.ap-southeast-1.maas.aliyuncs.com"),
            "https://ws123.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models"
        );
        assert_eq!(
            models_endpoint("openai", "https://api.openai.com/v1"),
            "https://api.openai.com/v1/models"
        );
    }
}
