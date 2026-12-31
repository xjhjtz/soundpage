import { getVersion } from "@tauri-apps/api/app";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import {
  openPath,
  openUrl,
  revealItemInDir,
} from "@tauri-apps/plugin-opener";
import type {
  AppSettings,
  BootstrapData,
  ImportedMusic,
  Project,
  ProjectCreateInput,
  RenderProgress,
  RenderResult,
  SynthesisResult,
  TranscriptionResult,
  TrimInfo,
  UpdateInfo,
  GithubContributor,
  ModelList,
} from "./types";
import {
  mockAutoTrimLine,
  mockBootstrap,
  mockCancelRender,
  mockCheckForUpdate,
  mockCreateProject,
  mockDeleteProject,
  mockDownloadUpdate,
  mockDuplicateProject,
  mockGithubContributors,
  mockImportMusic,
  mockImportPromptAudio,
  mockListProviderModels,
  mockOnRenderProgress,
  mockPreviewMusic,
  mockRenderProject,
  mockSaveProject,
  mockSaveSettings,
  mockSynthesizeLine,
  mockTranscribe,
  mockAiFormatText,
} from "./mock";

export const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function bootstrap(): Promise<BootstrapData> {
  if (!isDesktop) return mockBootstrap();
  return invoke<BootstrapData>("bootstrap");
}

export async function createProject(input: ProjectCreateInput): Promise<Project> {
  if (!isDesktop) return mockCreateProject(input);
  return invoke<Project>("create_project", { input });
}

export async function saveProject(project: Project): Promise<Project> {
  if (!isDesktop) return mockSaveProject(project);
  return invoke<Project>("save_project", { project });
}

export async function duplicateProject(id: string): Promise<Project> {
  if (!isDesktop) return mockDuplicateProject(id);
  return invoke<Project>("duplicate_project", { id });
}

export async function deleteProject(id: string): Promise<void> {
  if (!isDesktop) return mockDeleteProject(id);
  return invoke<void>("delete_project", { id });
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  if (!isDesktop) return mockSaveSettings(settings);
  return invoke<AppSettings>("save_settings", { settings });
}

export async function synthesizeLine(
  project: Project,
  lineId: string,
  force = false,
): Promise<SynthesisResult> {
  if (!isDesktop) return mockSynthesizeLine(project, lineId);
  return invoke<SynthesisResult>("synthesize_line", { project, lineId, force });
}

export async function renderProject(project: Project): Promise<RenderResult> {
  if (!isDesktop) return mockRenderProject(project);
  return invoke<RenderResult>("render_project", { project });
}

export async function cancelRender(): Promise<void> {
  if (!isDesktop) {
    mockCancelRender();
    return;
  }
  await invoke("cancel_render");
}

export async function onRenderProgress(
  handler: (progress: RenderProgress) => void,
): Promise<UnlistenFn> {
  if (!isDesktop) return mockOnRenderProgress(handler);
  return listen<RenderProgress>("render-progress", (event) => handler(event.payload));
}

export async function previewBuiltinMusic(source: string): Promise<string> {
  if (!isDesktop) return mockPreviewMusic(source);
  return invoke<string>("preview_builtin_music", { source });
}

export async function chooseAudioFile(): Promise<string | null> {
  if (!isDesktop) return null;
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      {
        name: "音频",
        extensions: ["mp3", "wav", "flac", "ogg", "m4a", "aac"],
      },
    ],
  });
  return typeof selected === "string" ? selected : null;
}

export async function chooseRecordingFile(): Promise<string | null> {
  if (!isDesktop) return null;
  const selected = await open({
    multiple: false,
    directory: false,
    title: "选择要转写的录音",
    filters: [
      {
        name: "录音",
        extensions: ["mp3", "wav", "flac", "ogg", "m4a", "aac", "webm"],
      },
    ],
  });
  return typeof selected === "string" ? selected : null;
}

export async function chooseExportDirectory(current?: string): Promise<string | null> {
  if (!isDesktop) return null;
  const selected = await open({
    multiple: false,
    directory: true,
    title: "选择音频导出位置",
    defaultPath: current?.trim() || undefined,
  });
  return typeof selected === "string" ? selected : null;
}

export async function importIntroMusic(
  projectId: string,
  sourcePath: string,
): Promise<ImportedMusic> {
  if (!isDesktop) return mockImportMusic(sourcePath);
  return invoke<ImportedMusic>("import_intro_music", { projectId, sourcePath });
}

export async function importPromptAudio(
  projectId: string,
  sourcePath: string,
): Promise<ImportedMusic> {
  if (!isDesktop) return mockImportPromptAudio(sourcePath);
  return invoke<ImportedMusic>("import_prompt_audio", { projectId, sourcePath });
}

export async function transcribeRecording(
  providerId: string,
  path: string,
  model?: string | null,
): Promise<TranscriptionResult> {
  if (!isDesktop) return mockTranscribe(providerId, model);
  return invoke<TranscriptionResult>("transcribe_recording", {
    providerId,
    path,
    model: model ?? null,
  });
}

/**
 * Optional AI fallback for a line the local formatter could not decide.
 * The provider key stays in the local settings store and is read in Rust.
 */
export async function aiFormatText(
  text: string,
  providerId: string,
  model: string,
): Promise<string> {
  if (!isDesktop) return mockAiFormatText(text, providerId, model);
  return invoke<string>("ai_format_text", { text, providerId, model });
}

export function audioUrl(path: string | null | undefined): string {
  if (!path || !isDesktop) return "";
  try {
    return convertFileSrc(path);
  } catch {
    return "";
  }
}

export async function revealFile(path: string): Promise<void> {
  if (!isDesktop || !path) return;
  await revealItemInDir(path);
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

export async function autoTrimLine(
  project: Project,
  lineId: string,
): Promise<TrimInfo> {
  if (!isDesktop) return mockAutoTrimLine(project, lineId);
  return invoke<TrimInfo>("auto_trim_line", { project, lineId });
}

export async function githubContributors(): Promise<GithubContributor[]> {
  if (!isDesktop) return mockGithubContributors();
  return invoke<GithubContributor[]>("github_contributors");
}

export async function listProviderModels(
  providerId: string,
  baseUrl: string,
  apiKey: string,
  purpose: "tts" | "asr" = "tts",
): Promise<ModelList> {
  if (!isDesktop) return mockListProviderModels(providerId, purpose);
  return invoke<ModelList>("list_provider_models", {
    providerId,
    baseUrl,
    apiKey,
    purpose,
  });
}

export async function appVersion(): Promise<string> {
  if (!isDesktop) return "0.6.0";
  try {
    return await getVersion();
  } catch {
    return "0.6.0";
  }
}

export async function checkForUpdate(): Promise<UpdateInfo> {
  if (!isDesktop) return mockCheckForUpdate();
  return invoke<UpdateInfo>("check_for_update");
}

export async function downloadUpdate(
  url: string,
  filename: string,
): Promise<string> {
  if (!isDesktop) return mockDownloadUpdate();
  return invoke<string>("download_update", { url, filename });
}

export async function openInstaller(path: string): Promise<void> {
  if (!isDesktop) {
    throw new Error("浏览器预览无法启动安装器。");
  }
  await openPath(path);
}

export async function openExternalUrl(url: string): Promise<void> {
  if (!isDesktop) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  await openUrl(url);
}
