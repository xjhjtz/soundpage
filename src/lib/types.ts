export type Speaker = "male" | "female" | "narrator";
export type ReadingMode = "dialogue" | "single";
export type ThemeId = "classic" | "dark" | "light";
export type ExportFormat = "wav" | "flac" | "mp3";
export type ExportChannels = "mono" | "stereo";
export type SettingsSection = "providers" | "formatting" | "appearance" | "about";

export interface LineAudio {
  path: string;
  /** Effective duration after edge-silence trimming. */
  durationMs: number;
  rawDurationMs?: number;
  hash: string;
  providerId: string;
  voiceId: string;
}

export interface SsmlTag {
  id: string;
  kind: "break" | "prosody" | "emphasis" | "sayAs" | "sub" | "phoneme";
  start: number;
  end: number;
  value: string;
  value2?: string;
}

export interface ScriptLine {
  id: string;
  speaker: Speaker;
  text: string;
  pauseAfterMs: number;
  audio?: LineAudio | null;
  ssml?: SsmlTag[];
  /** Per-line overrides. Empty/null follows the project default. */
  providerId?: string | null;
  model?: string | null;
  voice?: string | null;
  trimStartMs?: number;
  trimEndMs?: number;
  trimManual?: boolean;
  /** Optional prompt clip played after this line and before its pause. */
  promptAudio?: PromptAudio | null;
}

export interface PromptAudio {
  /** Project-owned copy under the project's assets folder. */
  path: string;
  name: string;
  durationMs: number;
  gainDb: number;
}

export interface VoiceSet {
  male: string;
  female: string;
  single: string;
  narrator: string;
}

export interface IntroMusic {
  enabled: boolean;
  source: string;
  name: string;
  path: string;
  gainDb: number;
  fadeInMs: number;
  fadeOutMs: number;
  durationMs: number;
}

export interface ProjectSettings {
  mode: ReadingMode;
  providerId: string;
  model: string;
  voices: VoiceSet;
  speed: number;
  pitch: number;
  defaultPauseMs: number;
  tailMs: number;
  normalize: boolean;
  filename: string;
  intro: IntroMusic;
  export: ExportSettings;
}

export interface AudioMetadata {
  title: string;
  artist: string;
  album: string;
  comment: string;
}

export interface ExportSettings {
  /** Absolute folder chosen by the user. Empty means the app-managed exports folder. */
  directory: string;
  format: ExportFormat;
  channels: ExportChannels;
  metadata: AudioMetadata;
}

export interface RenderRecord {
  id: string;
  filename: string;
  path: string;
  durationMs: number;
  sizeBytes: number;
  createdAt: string;
  lineCount: number;
  providerId: string;
  mode: ReadingMode;
  format?: ExportFormat;
  channels?: ExportChannels;
}

export interface Project {
  id: string;
  title: string;
  subtitle: string;
  level: string;
  unit: string;
  description: string;
  accent: string;
  createdAt: string;
  updatedAt: string;
  lines: ScriptLine[];
  settings: ProjectSettings;
  renders: RenderRecord[];
}

export interface ProviderConfig {
  id: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  asrModel: string;
  enabled: boolean;
}

export interface AppSettings {
  providers: ProviderConfig[];
  lastProjectId: string | null;
  theme: ThemeId;
  formatting: FormattingSettings;
}

export interface FormattingSettings {
  /** Off for new and migrated installs until the user opts in. */
  enabled: boolean;
  /** Only ask AI when local rules cannot explain a word. */
  aiFallback: boolean;
  aiProviderId: string;
  aiModel: string;
}

export interface VoiceOption {
  id: string;
  label: string;
  gender: string;
  locale: string;
}

export interface ProviderInfo {
  id: string;
  name: string;
  shortName: string;
  description: string;
  requiresKey: boolean;
  supportsAsr: boolean;
  defaultBaseUrl: string;
  models: string[];
  asrModels: string[];
  femaleVoices: VoiceOption[];
  maleVoices: VoiceOption[];
  note: string;
}

export interface BootstrapData {
  projects: Project[];
  settings: AppSettings;
  catalog: ProviderInfo[];
}

export interface SynthesisResult {
  path: string;
  durationMs: number;
  rawDurationMs: number;
  trimStartMs: number;
  trimEndMs: number;
  providerId: string;
  voiceId: string;
  sizeBytes: number;
  cached: boolean;
  hash: string;
}

export interface TrimInfo {
  rawDurationMs: number;
  durationMs: number;
  trimStartMs: number;
  trimEndMs: number;
}

export interface ModelList {
  providerId: string;
  models: string[];
  source: "remote" | "builtin";
  message?: string | null;
  hiddenCount?: number;
  purpose?: "tts" | "asr";
  /** Built-in models appended because the provider's /models omitted them. */
  builtinAdded?: number;
}

export interface GithubContributor {
  login: string;
  avatarUrl: string;
  htmlUrl: string;
  contributions: number;
}

export interface RenderResult {
  record: RenderRecord;
  cachedLines: number;
  synthesizedLines: number;
}

export interface RenderProgress {
  stage: "synthesize" | "mix" | "write" | "done" | "error";
  current: number;
  total: number;
  percent: number;
  message: string;
  lineId?: string | null;
  previewPath?: string | null;
}

export interface ImportedMusic {
  path: string;
  name: string;
  durationMs: number;
}

export interface TranscriptionResult {
  text: string;
  providerId: string;
}

export interface UpdateAsset {
  name: string;
  size: number;
  url: string;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  notes: string;
  releaseUrl: string;
  publishedAt: string;
  installer: UpdateAsset | null;
}

export interface ProjectCreateInput {
  title: string;
  subtitle: string;
  level: string;
  unit: string;
  description: string;
  accent: string;
  mode: ReadingMode;
  providerId: string;
}

export type WorkspaceTab = "script" | "timeline" | "notes";
export type AppView = "workspace" | "library" | "settings";
