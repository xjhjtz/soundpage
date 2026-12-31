use crate::models::*;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

pub struct AppState {
    pub root: PathBuf,
    pub cache_dir: PathBuf,
    pub cancel_render: AtomicBool,
    pub rendering: AtomicBool,
    pub write_lock: Mutex<()>,
    pub client: reqwest::Client,
}

impl AppState {
    pub fn new(app: &AppHandle) -> Result<Self, String> {
        let root = app
            .path()
            .app_data_dir()
            .map_err(|e| format!("无法定位应用数据目录：{e}"))?
            .join("soundpage");
        let cache_dir = root.join("cache").join("lines");
        fs::create_dir_all(root.join("projects")).map_err(|e| e.to_string())?;
        fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
        fs::create_dir_all(root.join("exports")).map_err(|e| e.to_string())?;

        let client = reqwest::Client::builder()
            .connect_timeout(std::time::Duration::from_secs(25))
            .timeout(std::time::Duration::from_secs(180))
            .user_agent(concat!(
                "SoundPage/",
                env!("CARGO_PKG_VERSION"),
                " (listening material studio)"
            ))
            .build()
            .map_err(|e| e.to_string())?;

        let state = Self {
            root,
            cache_dir,
            cancel_render: AtomicBool::new(false),
            rendering: AtomicBool::new(false),
            write_lock: Mutex::new(()),
            client,
        };
        state.bootstrap()?;
        Ok(state)
    }

    fn bootstrap(&self) -> Result<(), String> {
        if !self.root.join("settings.json").exists() {
            let settings = AppSettings {
                providers: default_provider_configs(),
                last_project_id: None,
                theme: Theme::default(),
                formatting: FormattingSettings::default(),
            };
            write_json(&self.root.join("settings.json"), &settings)?;
        }
        if self.list_projects()?.is_empty() {
            let projects = seed_projects();
            for project in &projects {
                self.save_project(project.clone())?;
            }
            let mut settings = self.load_settings()?;
            settings.last_project_id = projects.first().map(|p| p.id.clone());
            write_json(&self.root.join("settings.json"), &settings)?;
        }
        Ok(())
    }

    pub fn project_path(&self, id: &str) -> Result<PathBuf, String> {
        if id.is_empty()
            || !id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Err("项目 ID 不合法".into());
        }
        Ok(self.root.join("projects").join(format!("{id}.json")))
    }

    pub fn project_dir(&self, id: &str) -> Result<PathBuf, String> {
        self.project_path(id)?;
        Ok(self.root.join("projects").join(id))
    }

    pub fn exports_dir(&self, id: &str) -> Result<PathBuf, String> {
        self.project_path(id)?;
        Ok(self.root.join("exports").join(id))
    }

    pub fn list_projects(&self) -> Result<Vec<Project>, String> {
        let dir = self.root.join("projects");
        let mut projects = Vec::new();
        let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|s| s.to_str()) != Some("json") {
                continue;
            }
            if let Ok(raw) = fs::read_to_string(&path) {
                if let Ok(project) = serde_json::from_str::<Project>(&raw) {
                    projects.push(project);
                }
            }
        }
        projects.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(projects)
    }

    pub fn load_project(&self, id: &str) -> Result<Project, String> {
        let path = self.project_path(id)?;
        let raw = fs::read_to_string(&path).map_err(|_| "找不到该项目".to_string())?;
        serde_json::from_str(&raw).map_err(|e| format!("项目文件读取失败：{e}"))
    }

    pub fn save_project(&self, mut project: Project) -> Result<Project, String> {
        let path = self.project_path(&project.id)?;
        project.updated_at = now_iso();
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| "项目写入锁不可用".to_string())?;
        write_json(&path, &project)?;
        Ok(project)
    }

    pub fn create_project(&self, input: ProjectCreateInput) -> Result<Project, String> {
        let title = input.title.trim();
        if title.is_empty() {
            return Err("项目名称不能为空".into());
        }
        let now = now_iso();
        let mut settings = ProjectSettings::default();
        if let Some(mode) = input.mode {
            settings.mode = mode;
        }
        if let Some(provider) = input.provider_id {
            if let Some(info) = provider_catalog().into_iter().find(|p| p.id == provider) {
                settings.provider_id = info.id;
                settings.model = info.models.first().cloned().unwrap_or_default();
                settings.voices.female = info
                    .female_voices
                    .first()
                    .map(|v| v.id.clone())
                    .unwrap_or_default();
                settings.voices.male = info
                    .male_voices
                    .first()
                    .map(|v| v.id.clone())
                    .unwrap_or_default();
                settings.voices.single = settings.voices.female.clone();
                settings.voices.narrator = settings.voices.female.clone();
            }
        }
        settings.filename = slug(title);
        settings.intro = IntroMusic {
            enabled: false,
            ..IntroMusic::default()
        };
        let project = Project {
            id: new_id("prj"),
            title: title.into(),
            subtitle: if input.subtitle.trim().is_empty() {
                "新建听力材料".into()
            } else {
                input.subtitle.trim().into()
            },
            level: if input.level.trim().is_empty() {
                "高中英语".into()
            } else {
                input.level.trim().into()
            },
            unit: input.unit.trim().into(),
            description: input.description.trim().into(),
            accent: if input.accent.trim().is_empty() {
                "clay".into()
            } else {
                input.accent.trim().into()
            },
            created_at: now.clone(),
            updated_at: now,
            lines: vec![Line {
                id: new_id("ln"),
                speaker: Speaker::Female,
                text: String::new(),
                pause_after_ms: settings.default_pause_ms,
                audio: None,
                provider_id: None,
                model: None,
                voice: None,
                trim_start_ms: 0,
                trim_end_ms: 0,
                trim_manual: false,
                ssml: Vec::new(),
                prompt_audio: None,
            }],
            settings,
            renders: Vec::new(),
        };
        let saved = self.save_project(project)?;
        let mut app_settings = self.load_settings()?;
        app_settings.last_project_id = Some(saved.id.clone());
        write_json(&self.root.join("settings.json"), &app_settings)?;
        Ok(saved)
    }

    pub fn duplicate_project(&self, id: &str) -> Result<Project, String> {
        let mut project = self.load_project(id)?;
        project.id = new_id("prj");
        project.title = format!("{} · 副本", project.title);
        project.created_at = now_iso();
        project.updated_at = project.created_at.clone();
        project.renders.clear();
        for line in &mut project.lines {
            line.id = new_id("ln");
            line.audio = None;
            // Prompt clips live in the original project's assets directory.
            line.prompt_audio = None;
        }
        project.settings.filename = slug(&project.title);
        self.save_project(project)
    }

    pub fn delete_project(&self, id: &str) -> Result<(), String> {
        let path = self.project_path(id)?;
        if path.exists() {
            fs::remove_file(path).map_err(|e| e.to_string())?;
        }
        let dir = self.project_dir(id)?;
        if dir.exists() {
            fs::remove_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let exports = self.exports_dir(id)?;
        if exports.exists() {
            fs::remove_dir_all(exports).map_err(|e| e.to_string())?;
        }
        let mut settings = self.load_settings()?;
        if settings.last_project_id.as_deref() == Some(id) {
            settings.last_project_id = None;
            write_json(&self.root.join("settings.json"), &settings)?;
        }
        Ok(())
    }

    pub fn load_settings(&self) -> Result<AppSettings, String> {
        let path = self.root.join("settings.json");
        let raw = fs::read_to_string(&path).unwrap_or_default();
        let mut settings: AppSettings =
            serde_json::from_str(&raw).unwrap_or_else(|_| AppSettings {
                providers: default_provider_configs(),
                last_project_id: None,
                theme: Theme::default(),
                formatting: FormattingSettings::default(),
            });
        // Keep the provider list complete when new integrations are added.
        for default in default_provider_configs() {
            if !settings.providers.iter().any(|p| p.id == default.id) {
                settings.providers.push(default);
            }
        }
        Ok(settings)
    }

    pub fn save_settings(&self, mut settings: AppSettings) -> Result<AppSettings, String> {
        let defaults = default_provider_configs();
        for default in defaults {
            if !settings.providers.iter().any(|p| p.id == default.id) {
                settings.providers.push(default);
            }
        }
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| "设置写入锁不可用".to_string())?;
        write_json(&self.root.join("settings.json"), &settings)?;
        Ok(settings)
    }

    pub fn provider_config(&self, id: &str) -> Result<ProviderConfig, String> {
        self.load_settings()?
            .providers
            .into_iter()
            .find(|p| p.id == id)
            .ok_or_else(|| format!("未知语音供应商：{id}"))
    }

    pub fn ensure_assets_dir(&self, id: &str) -> Result<PathBuf, String> {
        let dir = self.project_dir(id)?.join("assets");
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        Ok(dir)
    }

    pub fn cancel(&self) {
        self.cancel_render.store(true, Ordering::SeqCst);
    }

    pub fn reset_cancel(&self) {
        self.cancel_render.store(false, Ordering::SeqCst);
    }

    pub fn should_cancel(&self) -> bool {
        self.cancel_render.load(Ordering::SeqCst)
    }
}

fn write_json<T: serde::Serialize>(path: &Path, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let data = serde_json::to_vec_pretty(value).map_err(|e| e.to_string())?;
    fs::write(path, data).map_err(|e| e.to_string())
}

pub fn slug(input: &str) -> String {
    let mut out = String::new();
    for ch in input.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
        } else if matches!(ch, ' ' | '-' | '_' | '·') {
            if !out.ends_with('-') {
                out.push('-');
            }
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        format!("listening-{}", chrono::Utc::now().format("%m%d"))
    } else {
        trimmed
    }
}
