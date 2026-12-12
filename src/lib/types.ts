export type Speaker = "male" | "female" | "narrator";
export type ReadingMode = "dialogue" | "single";

export interface LineAudio {
  path: string;
  durationMs: number;
  hash: string;
  providerId: string;
  voiceId: string;
}

export interface ScriptLine {
  id: string;
  speaker: Speaker;
  text: string;
  pauseAfterMs: number;
  audio?: LineAudio | null;
  /** Per-line overrides. Empty/null follows the project default. */
  providerId?: string | null;
  model?: string | null;
  voice?: string | null;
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
  sizeBytes: number;
  cached: boolean;
  hash: string;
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
export type AppView = "workspace" | "library" | "about";
