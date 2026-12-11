import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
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
} from "./types";
import {
  mockBootstrap,
  mockCancelRender,
  mockCreateProject,
  mockDeleteProject,
  mockDuplicateProject,
  mockImportMusic,
  mockOnRenderProgress,
  mockPreviewMusic,
  mockRenderProject,
  mockSaveProject,
  mockSaveSettings,
  mockSynthesizeLine,
  mockTranscribe,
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

export async function importIntroMusic(
  projectId: string,
  sourcePath: string,
): Promise<ImportedMusic> {
  if (!isDesktop) return mockImportMusic(sourcePath);
  return invoke<ImportedMusic>("import_intro_music", { projectId, sourcePath });
}

export async function transcribeRecording(
  providerId: string,
  path: string,
): Promise<TranscriptionResult> {
  if (!isDesktop) return mockTranscribe();
  return invoke<TranscriptionResult>("transcribe_recording", { providerId, path });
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
