use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Speaker {
    Male,
    Female,
    Narrator,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ReadingMode {
    Dialogue,
    Single,
}

/// Visual themes. `Classic` is the original paper-and-cinnabar palette.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    #[default]
    Classic,
    Dark,
    Light,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    #[default]
    Wav,
    Flac,
    Mp3,
}

impl ExportFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Wav => "wav",
            Self::Flac => "flac",
            Self::Mp3 => "mp3",
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ExportChannels {
    #[default]
    Mono,
    Stereo,
}

impl ExportChannels {
    pub fn count(self) -> usize {
        match self {
            Self::Mono => 1,
            Self::Stereo => 2,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AudioMetadata {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub comment: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ExportSettings {
    /// Empty means the app-managed exports directory.
    pub directory: String,
    pub format: ExportFormat,
    pub channels: ExportChannels,
    pub metadata: AudioMetadata,
}

impl Default for ExportSettings {
    fn default() -> Self {
        Self {
            directory: String::new(),
            format: ExportFormat::Wav,
            channels: ExportChannels::Mono,
            metadata: AudioMetadata::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LineAudio {
    pub path: String,
    /// Effective duration after edge-silence trimming.
    pub duration_ms: u32,
    #[serde(default)]
    pub raw_duration_ms: u32,
    pub hash: String,
    pub provider_id: String,
    pub voice_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PromptAudio {
    /// Project-owned copy under the project's assets folder.
    pub path: String,
    pub name: String,
    pub duration_ms: u32,
    pub gain_db: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SsmlTag {
    pub id: String,
    /// break | prosody | emphasis | sayAs | sub
    pub kind: String,
    /// Character offsets in the line text. Breaks use start == end.
    pub start: u32,
    pub end: u32,
    pub value: String,
    #[serde(default)]
    pub value2: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Line {
    pub id: String,
    pub speaker: Speaker,
    pub text: String,
    pub pause_after_ms: u32,
    #[serde(default)]
    pub audio: Option<LineAudio>,
    /// Optional per-line provider override. `None` follows the project.
    #[serde(default)]
    pub provider_id: Option<String>,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub voice: Option<String>,
    /// Milliseconds removed from the start of the raw TTS clip.
    #[serde(default)]
    pub trim_start_ms: u32,
    /// Milliseconds removed from the end of the raw TTS clip.
    #[serde(default)]
    pub trim_end_ms: u32,
    /// Set after a manual waveform adjustment. Automatic detection is paused for this line.
    #[serde(default)]
    pub trim_manual: bool,
    #[serde(default)]
    pub ssml: Vec<SsmlTag>,
    /// Optional prompt clip played after this line and before its pause.
    #[serde(default)]
    pub prompt_audio: Option<PromptAudio>,
}

fn default_narrator_voice() -> String {
    "en-GB-SoniaNeural".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSet {
    pub male: String,
    pub female: String,
    pub single: String,
    #[serde(default = "default_narrator_voice")]
    pub narrator: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntroMusic {
    pub enabled: bool,
    /// Built-in id (`dawn`, `drift`, `hush`) or `custom`.
    pub source: String,
    pub name: String,
    #[serde(default)]
    pub path: String,
    pub gain_db: f32,
    pub fade_in_ms: u32,
    pub fade_out_ms: u32,
    /// Playback limit in ms. 0 means the whole track.
    pub duration_ms: u32,
}

impl Default for IntroMusic {
    fn default() -> Self {
        Self {
            enabled: true,
            source: "dawn".into(),
            name: "晨光序曲".into(),
            path: String::new(),
            gain_db: -12.0,
            fade_in_ms: 900,
            fade_out_ms: 1600,
            duration_ms: 8000,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSettings {
    pub mode: ReadingMode,
    pub provider_id: String,
    pub model: String,
    pub voices: VoiceSet,
    pub speed: f32,
    pub pitch: f32,
    pub default_pause_ms: u32,
    pub tail_ms: u32,
    pub normalize: bool,
    pub filename: String,
    pub intro: IntroMusic,
    #[serde(default)]
    pub export: ExportSettings,
}

impl Default for ProjectSettings {
    fn default() -> Self {
        Self {
            mode: ReadingMode::Dialogue,
            provider_id: "edge".into(),
            model: "edge".into(),
            voices: VoiceSet {
                male: "en-GB-RyanNeural".into(),
                female: "en-GB-SoniaNeural".into(),
                single: "en-GB-SoniaNeural".into(),
                narrator: "en-GB-SoniaNeural".into(),
            },
            speed: 1.0,
            pitch: 0.0,
            default_pause_ms: 700,
            tail_ms: 800,
            normalize: true,
            filename: "listening".into(),
            intro: IntroMusic::default(),
            export: ExportSettings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderRecord {
    pub id: String,
    pub filename: String,
    pub path: String,
    pub duration_ms: u32,
    pub size_bytes: u64,
    pub created_at: String,
    pub line_count: usize,
    pub provider_id: String,
    pub mode: ReadingMode,
    #[serde(default)]
    pub format: ExportFormat,
    #[serde(default)]
    pub channels: ExportChannels,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub level: String,
    pub unit: String,
    pub description: String,
    pub accent: String,
    pub created_at: String,
    pub updated_at: String,
    pub lines: Vec<Line>,
    pub settings: ProjectSettings,
    #[serde(default)]
    pub renders: Vec<RenderRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectCreateInput {
    pub title: String,
    #[serde(default)]
    pub subtitle: String,
    #[serde(default)]
    pub level: String,
    #[serde(default)]
    pub unit: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub accent: String,
    pub mode: Option<ReadingMode>,
    pub provider_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderConfig {
    pub id: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    pub asr_model: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub providers: Vec<ProviderConfig>,
    pub last_project_id: Option<String>,
    #[serde(default)]
    pub theme: Theme,
    #[serde(default)]
    pub formatting: FormattingSettings,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct FormattingSettings {
    /// Off for new and migrated installs until the user opts in.
    pub enabled: bool,
    /// Only ask AI when local rules cannot explain a word.
    pub ai_fallback: bool,
    pub ai_provider_id: String,
    pub ai_model: String,
}

impl Default for FormattingSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            ai_fallback: true,
            ai_provider_id: "deepseek".into(),
            ai_model: "deepseek-chat".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceOption {
    pub id: String,
    pub label: String,
    pub gender: String,
    pub locale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelList {
    pub provider_id: String,
    pub models: Vec<String>,
    /// "remote" when returned by the provider, "builtin" when it fell back.
    pub source: String,
    pub message: Option<String>,
    /// How many provider-returned models were hidden by the capability filter.
    #[serde(default)]
    pub hidden_count: usize,
    /// "tts" or "asr" — which kind of model this list is for.
    #[serde(default)]
    pub purpose: String,
    /// Built-in models appended because the provider's /models omitted them.
    #[serde(default)]
    pub builtin_added: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderInfo {
    pub id: String,
    pub name: String,
    pub short_name: String,
    pub description: String,
    pub requires_key: bool,
    pub supports_asr: bool,
    pub default_base_url: String,
    pub models: Vec<String>,
    /// Built-in speech-recognition models, used when the provider list is unavailable.
    #[serde(default)]
    pub asr_models: Vec<String>,
    pub female_voices: Vec<VoiceOption>,
    pub male_voices: Vec<VoiceOption>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SynthesisResult {
    pub path: String,
    /// Effective duration after trimming.
    pub duration_ms: u32,
    pub raw_duration_ms: u32,
    pub trim_start_ms: u32,
    pub trim_end_ms: u32,
    pub provider_id: String,
    pub voice_id: String,
    pub size_bytes: u64,
    pub cached: bool,
    pub hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrimInfo {
    pub raw_duration_ms: u32,
    pub duration_ms: u32,
    pub trim_start_ms: u32,
    pub trim_end_ms: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GithubContributor {
    pub login: String,
    #[serde(alias = "avatar_url")]
    pub avatar_url: String,
    #[serde(alias = "html_url")]
    pub html_url: String,
    pub contributions: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderResult {
    pub record: RenderRecord,
    pub cached_lines: usize,
    pub synthesized_lines: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderProgress {
    pub stage: String,
    pub current: usize,
    pub total: usize,
    pub percent: f64,
    pub message: String,
    pub line_id: Option<String>,
    pub preview_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedMusic {
    pub path: String,
    pub name: String,
    pub duration_ms: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptionResult {
    pub text: String,
    pub provider_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAsset {
    pub name: String,
    pub size: u64,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_name: String,
    pub notes: String,
    pub release_url: String,
    pub published_at: String,
    pub installer: Option<UpdateAsset>,
}

pub fn now_iso() -> String {
    Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

pub fn new_id(prefix: &str) -> String {
    format!("{prefix}_{}", Uuid::new_v4().simple())
}

fn line(speaker: Speaker, text: &str, pause_after_ms: u32) -> Line {
    Line {
        id: new_id("ln"),
        speaker,
        text: text.into(),
        pause_after_ms,
        audio: None,
        provider_id: None,
        model: None,
        voice: None,
        trim_start_ms: 0,
        trim_end_ms: 0,
        trim_manual: false,
        ssml: Vec::new(),
        prompt_audio: None,
    }
}

fn project(
    title: &str,
    subtitle: &str,
    level: &str,
    unit: &str,
    description: &str,
    accent: &str,
    mode: ReadingMode,
    lines: Vec<Line>,
) -> Project {
    let now = now_iso();
    let mut settings = ProjectSettings::default();
    settings.mode = mode;
    settings.filename = title
        .to_lowercase()
        .replace(' ', "-")
        .replace(['/', '\\', ':'], "");
    Project {
        id: new_id("prj"),
        title: title.into(),
        subtitle: subtitle.into(),
        level: level.into(),
        unit: unit.into(),
        description: description.into(),
        accent: accent.into(),
        created_at: now.clone(),
        updated_at: now,
        lines,
        settings,
        renders: Vec::new(),
    }
}

/// First-run editorial sample content. All scripts are original.
pub fn seed_projects() -> Vec<Project> {
    let mut sports = project(
        "A Place on the Court",
        "Listening & Speaking · 校园体育",
        "高中英语",
        "必修一 · Unit 3",
        "一段发生在学校体育中心的报名对话。语速自然，适合作为 Section A 的导入听力。",
        "clay",
        ReadingMode::Dialogue,
        vec![
            line(
                Speaker::Female,
                "Good morning, everyone. Welcome to the school sports centre.",
                650,
            ),
            line(
                Speaker::Male,
                "Excuse me, I'd like to join the badminton club. Is there still a place available?",
                700,
            ),
            line(
                Speaker::Female,
                "Yes, we have a few places left. Are you a student here?",
                550,
            ),
            line(
                Speaker::Male,
                "I am. I'm in Grade Ten. How often does the club meet?",
                500,
            ),
            line(
                Speaker::Female,
                "Every Tuesday and Thursday, from four thirty to six.",
                650,
            ),
            line(
                Speaker::Male,
                "That works for me. Do I need to bring my own racket?",
                500,
            ),
            line(
                Speaker::Female,
                "You can borrow one from the front desk, but it's better to bring your own.",
                700,
            ),
            line(Speaker::Male, "Great. How much is the membership fee?", 450),
            line(
                Speaker::Female,
                "It's forty yuan a term. You can pay online or at the office.",
                650,
            ),
            line(
                Speaker::Male,
                "Thanks for your help. I'll sign up this afternoon.",
                550,
            ),
            line(
                Speaker::Female,
                "You're welcome. See you on the court.",
                900,
            ),
        ],
    );
    sports.settings.intro = IntroMusic {
        enabled: true,
        source: "dawn".into(),
        name: "晨光序曲".into(),
        path: String::new(),
        gain_db: -14.0,
        fade_in_ms: 1200,
        fade_out_ms: 2200,
        duration_ms: 8000,
    };

    let mut languages = project(
        "Words That Travel",
        "Reading & Listening · 语言与世界",
        "高中英语",
        "必修一 · Unit 5",
        "单人朗读材料。围绕语言学习与旅行展开，句间留白较长，适合做精听填空。",
        "pine",
        ReadingMode::Single,
        vec![
            line(Speaker::Female, "When I was twelve, my family moved to a small town near the coast.", 850),
            line(Speaker::Female, "At first, I could not understand the local accent at all.", 900),
            line(Speaker::Female, "My neighbour, Mrs Lane, gave me a notebook and a simple piece of advice.", 700),
            line(Speaker::Female, "She told me to write down one new word every day, and to use it before sunset.", 850),
            line(Speaker::Female, "Some days I forgot. Some days I was too shy to speak.", 650),
            line(Speaker::Female, "But by the end of that year, the notebook was full, and the town no longer felt foreign.", 950),
            line(Speaker::Female, "That is how a language begins to travel with you.", 1200),
        ],
    );
    languages.settings.voices.single = "en-US-AvaMultilingualNeural".into();
    languages.settings.filename = "words-that-travel".into();
    languages.settings.intro = IntroMusic {
        enabled: true,
        source: "drift".into(),
        name: "纸页微风".into(),
        path: String::new(),
        gain_db: -16.0,
        fade_in_ms: 1400,
        fade_out_ms: 2400,
        duration_ms: 7000,
    };

    let mut exam = project(
        "景听辨 · 周末计划",
        "中考听力模拟 · 场景专项",
        "初中英语",
        "模拟卷 01 · Section B",
        "短对话场景听辨：时间、地点与交通方式。已按考场节奏预设较短的句间停顿。",
        "slate",
        ReadingMode::Dialogue,
        vec![
            line(
                Speaker::Male,
                "Hey, Lily. Are we still meeting at the library on Saturday?",
                380,
            ),
            line(
                Speaker::Female,
                "I thought we changed it to the science museum.",
                320,
            ),
            line(
                Speaker::Male,
                "Right, sorry. What time should we meet?",
                350,
            ),
            line(
                Speaker::Female,
                "Let's meet at the north gate at nine fifteen. The bus takes about twenty minutes.",
                380,
            ),
            line(Speaker::Male, "Perfect. I'll bring the tickets.", 300),
            line(
                Speaker::Female,
                "And don't forget your student card. It's cheaper that way.",
                500,
            ),
        ],
    );
    exam.settings.default_pause_ms = 500;
    exam.settings.voices.male = "en-US-AndrewMultilingualNeural".into();
    exam.settings.voices.female = "en-US-AvaMultilingualNeural".into();
    exam.settings.filename = "weekend-plan-listening".into();
    exam.settings.intro = IntroMusic {
        enabled: true,
        source: "hush".into(),
        name: "静场提示".into(),
        path: String::new(),
        gain_db: -18.0,
        fade_in_ms: 400,
        fade_out_ms: 900,
        duration_ms: 4500,
    };

    vec![sports, languages, exam]
}

pub fn provider_catalog() -> Vec<ProviderInfo> {
    let voice = |id: &str, label: &str, gender: &str, locale: &str| VoiceOption {
        id: id.into(),
        label: label.into(),
        gender: gender.into(),
        locale: locale.into(),
    };

    vec![
        ProviderInfo {
            id: "edge".into(),
            name: "Microsoft Edge TTS".into(),
            short_name: "EDGE".into(),
            description: "微软在线神经语音，免密钥，连接稳定，适合快速备稿。".into(),
            requires_key: false,
            supports_asr: false,
            default_base_url: String::new(),
            models: vec!["edge".into()],
            asr_models: vec![],
            female_voices: vec![
                voice("en-GB-SoniaNeural", "Sonia · 英式", "female", "en-GB"),
                voice("en-GB-LibbyNeural", "Libby · 英式", "female", "en-GB"),
                voice(
                    "en-US-AvaMultilingualNeural",
                    "Ava · 多语",
                    "female",
                    "en-US",
                ),
                voice("en-US-AriaNeural", "Aria · 美式", "female", "en-US"),
                voice(
                    "en-US-EmmaMultilingualNeural",
                    "Emma · 多语",
                    "female",
                    "en-US",
                ),
            ],
            male_voices: vec![
                voice("en-GB-RyanNeural", "Ryan · 英式", "male", "en-GB"),
                voice("en-GB-ThomasNeural", "Thomas · 英式", "male", "en-GB"),
                voice(
                    "en-US-AndrewMultilingualNeural",
                    "Andrew · 多语",
                    "male",
                    "en-US",
                ),
                voice(
                    "en-US-BrianMultilingualNeural",
                    "Brian · 多语",
                    "male",
                    "en-US",
                ),
                voice("en-US-GuyNeural", "Guy · 美式", "male", "en-US"),
            ],
            note: "无需 API Key。首次请求需要联网，Edge 服务偶有地区性波动。".into(),
        },
        ProviderInfo {
            id: "mimo".into(),
            name: "小米 MiMo".into(),
            short_name: "MIMO".into(),
            description: "MiMo-V2.5 TTS 与 ASR，可合成英文音色，也可把录音转成文字。".into(),
            requires_key: true,
            supports_asr: true,
            default_base_url: "https://api.xiaomimimo.com/v1".into(),
            models: vec!["mimo-v2.5-tts".into()],
            asr_models: vec!["mimo-v2.5-asr".into()],
            female_voices: vec![
                voice("Mia", "Mia · 英文女声", "female", "en-US"),
                voice("Chloe", "Chloe · 英文女声", "female", "en-US"),
                voice("冰糖", "冰糖 · 中文女声", "female", "zh-CN"),
            ],
            male_voices: vec![
                voice("Milo", "Milo · 英文男声", "male", "en-US"),
                voice("Dean", "Dean · 英文男声", "male", "en-US"),
                voice("苏打", "苏打 · 中文男声", "male", "zh-CN"),
            ],
            note: "TTS 走 chat/completions；ASR 也使用 chat/completions 的内联音频格式。".into(),
        },
        ProviderInfo {
            id: "deepseek".into(),
            name: "DeepSeek TTS".into(),
            short_name: "DEEPSEEK".into(),
            description: "通过 DeepSeek 官方工具接口合成 WAV。".into(),
            requires_key: true,
            supports_asr: false,
            default_base_url: "https://api.deepseek.com".into(),
            models: vec!["tts".into()],
            asr_models: vec![],
            female_voices: vec![voice("stella", "Stella · 默认女声", "female", "multi")],
            male_voices: vec![voice("tide", "Tide · 暗潮男声", "male", "multi")],
            note: "接口：POST /v1/tools/tts。英文由服务端自动识别，不可调节语速。".into(),
        },
        ProviderInfo {
            id: "minimax".into(),
            name: "MiniMax Speech".into(),
            short_name: "MINIMAX".into(),
            description: "Speech 2.8 HD，剧场感强，适合角色对话与分角色朗读。".into(),
            requires_key: true,
            supports_asr: false,
            default_base_url: "https://api.minimax.cn".into(),
            models: vec![
                "speech-2.8-hd".into(),
                "speech-2.8-turbo".into(),
                "speech-2.6-hd".into(),
                "speech-02-hd".into(),
            ],
            asr_models: vec![],
            female_voices: vec![
                voice(
                    "English_Graceful_Lady",
                    "Graceful Lady · 英文",
                    "female",
                    "en-US",
                ),
                voice(
                    "English_radiant_girl",
                    "Radiant Girl · 英文",
                    "female",
                    "en-US",
                ),
                voice("female-shaonv", "少女 · 中文", "female", "zh-CN"),
            ],
            male_voices: vec![
                voice(
                    "English_Persuasive_Man",
                    "Persuasive Man · 英文",
                    "male",
                    "en-US",
                ),
                voice(
                    "English_Insightful_Speaker",
                    "Insightful Speaker · 英文",
                    "male",
                    "en-US",
                ),
                voice("male-qn-qingse", "青涩青年 · 中文", "male", "zh-CN"),
            ],
            note: "接口返回 hex 编码音频，导出前自动转 WAV。语速、音调可调。".into(),
        },
        ProviderInfo {
            id: "qwen".into(),
            name: "通义 Qwen TTS / ASR".into(),
            short_name: "QWEN".into(),
            description: "Qwen-Audio-3.1 与 Qwen3-TTS；同一把密钥也用于 Qwen3-ASR 录音转写。".into(),
            requires_key: true,
            supports_asr: true,
            default_base_url: "https://dashscope.aliyuncs.com".into(),
            models: vec![
                "qwen-audio-3.1-tts-flash".into(),
                "qwen-audio-3.1-tts-plus".into(),
                "qwen3-tts-flash".into(),
                "qwen-tts".into(),
            ],
            asr_models: vec!["qwen3-asr-flash".into()],
            female_voices: vec![
                voice("longanhuan_v3.1", "龙安欢 · qwen-audio 3.1", "female", "multi"),
                voice("longanlingxin_v3.1", "龙安灵心 · qwen-audio 3.1", "female", "multi"),
                voice("longanfengyue_v3.1", "龙安丰月 · qwen-audio 3.1", "female", "multi"),
                voice("Emily_v3.1", "Emily · 英式女声 3.1", "female", "en-GB"),
                voice("Luna_v3.1", "Luna · 英式女声 3.1", "female", "en-GB"),
                voice("Ava_v3.1", "Ava · 美式女声 3.1", "female", "en-US"),
                voice("loongbella_v3.1", "Bella · 英语/新闻 3.1", "female", "en-US"),
                voice("Cherry", "Cherry · 英文/中文", "female", "multi"),
                voice("Serena", "Serena · 英文/中文", "female", "multi"),
                voice("Chelsie", "Chelsie · 英文/中文", "female", "multi"),
            ],
            male_voices: vec![
                voice("xunanchuan_v3.1", "徐南川 · qwen-audio 3.1", "male", "multi"),
                voice("Eric_v3.1", "Eric · 英式男声 3.1", "male", "en-GB"),
                voice("Luca_v3.1", "Luca · 英式男声 3.1", "male", "en-GB"),
                voice("Brian_v3.1", "Brian · 美式男声 3.1", "male", "en-US"),
                voice("David_v3.1", "David · 美式男声 3.1", "male", "en-US"),
                voice("Ethan", "Ethan · 英文/中文", "male", "multi"),
                voice("Dylan", "Dylan · 英文/中文", "male", "multi"),
            ],
            note: "qwen-audio-3.1 需要 workspace 专属域名；填根地址、/api/v1 或兼容模式地址均可，接口路径会自动补齐。qwen3-asr-flash 走兼容模式。".into(),
        },
        ProviderInfo {
            id: "glm".into(),
            name: "智谱 GLM-TTS".into(),
            short_name: "GLM".into(),
            description: "GLM-TTS 超拟人语音，情感与韵律表现好，接口与 OpenAI 相似。".into(),
            requires_key: true,
            supports_asr: false,
            default_base_url: "https://open.bigmodel.cn".into(),
            models: vec!["glm-tts".into()],
            asr_models: vec![],
            female_voices: vec![
                voice("tongtong", "彤彤 · 默认", "female", "zh-CN"),
                voice("female", "female · 通用女声", "female", "zh-CN"),
                voice("chuichui", "锤锤 · 女声", "female", "zh-CN"),
            ],
            male_voices: vec![
                voice("xiaochen", "小陈 · 男声", "male", "zh-CN"),
                voice("jam", "Jam · 男声", "male", "zh-CN"),
                voice("douji", "Douji · 男声", "male", "zh-CN"),
            ],
            note: "接口：POST /api/paas/v4/audio/speech，直接返回音频文件。".into(),
        },
        ProviderInfo {
            id: "openai".into(),
            name: "OpenAI 兼容接口".into(),
            short_name: "OPENAI".into(),
            description: "标准 /v1/audio/speech，可接入 OpenAI 或任意兼容网关。".into(),
            requires_key: true,
            supports_asr: true,
            default_base_url: "https://api.openai.com/v1".into(),
            models: vec!["gpt-4o-mini-tts".into(), "tts-1".into(), "tts-1-hd".into()],
            asr_models: vec![
                "whisper-1".into(),
                "gpt-4o-mini-transcribe".into(),
                "gpt-4o-transcribe".into(),
            ],
            female_voices: vec![
                voice("coral", "Coral · 女声", "female", "multi"),
                voice("nova", "Nova · 女声", "female", "en-US"),
                voice("shimmer", "Shimmer · 女声", "female", "en-US"),
            ],
            male_voices: vec![
                voice("onyx", "Onyx · 男声", "male", "en-US"),
                voice("ash", "Ash · 男声", "male", "en-US"),
                voice("echo", "Echo · 男声", "male", "en-US"),
            ],
            note: "自定义 Base URL 时请包含 /v1；音色 ID 可由网关自行定义。".into(),
        },
    ]
}

pub fn default_provider_configs() -> Vec<ProviderConfig> {
    let map: HashMap<&str, (&str, &str, &str)> = [
        ("edge", ("", "edge", "")),
        (
            "mimo",
            (
                "https://api.xiaomimimo.com/v1",
                "mimo-v2.5-tts",
                "mimo-v2.5-asr",
            ),
        ),
        ("deepseek", ("https://api.deepseek.com", "tts", "")),
        ("minimax", ("https://api.minimax.cn", "speech-2.8-hd", "")),
        (
            "qwen",
            (
                "https://dashscope.aliyuncs.com",
                "qwen3-tts-flash",
                "qwen3-asr-flash",
            ),
        ),
        ("glm", ("https://open.bigmodel.cn", "glm-tts", "")),
        (
            "openai",
            ("https://api.openai.com/v1", "gpt-4o-mini-tts", "whisper-1"),
        ),
    ]
    .into_iter()
    .collect();

    provider_catalog()
        .into_iter()
        .map(|p| {
            let (base, model, asr) = map.get(p.id.as_str()).copied().unwrap_or(("", "", ""));
            ProviderConfig {
                id: p.id,
                base_url: base.into(),
                api_key: String::new(),
                model: model.into(),
                asr_model: asr.into(),
                enabled: true,
            }
        })
        .collect()
}
