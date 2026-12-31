import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Project, ProviderInfo, ScriptLine, VoiceOption } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function formatClockMs(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60_000);
  const seconds = Math.floor(total / 1000) % 60;
  const millis = total % 1000;
  return `${minutes}:${seconds.toString().padStart(2, "0")}.${millis
    .toString()
    .padStart(3, "0")}`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  const total = ms / 1000;
  if (total < 60) return `${total.toFixed(total < 10 ? 1 : 0)} 秒`;
  const minutes = Math.floor(total / 60);
  const seconds = Math.round(total % 60);
  return `${minutes} 分 ${seconds} 秒`;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "刚刚";
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)} 小时前`;
  if (diff < 604_800_000) return `${Math.round(diff / 86_400_000)} 天前`;
  return date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
}

export function voicesForModel(
  provider: ProviderInfo,
  model: string,
): { female: VoiceOption[]; male: VoiceOption[] } {
  if (provider.id === "qwen" && model.startsWith("qwen-audio-3.1")) {
    const femaleOrder = ["Emily_v3.1", "Luna_v3.1", "Ava_v3.1"];
    const maleOrder = ["Eric_v3.1", "Luca_v3.1", "Brian_v3.1", "David_v3.1"];
    const rank = (order: string[], id: string) => {
      const index = order.indexOf(id);
      return index >= 0 ? index : 9;
    };
    return {
      female: provider.femaleVoices
        .filter((voice) => voice.id.endsWith("_v3.1"))
        .sort((a, b) => rank(femaleOrder, a.id) - rank(femaleOrder, b.id)),
      male: provider.maleVoices
        .filter((voice) => voice.id.endsWith("_v3.1"))
        .sort((a, b) => rank(maleOrder, a.id) - rank(maleOrder, b.id)),
    };
  }
  if (provider.id === "qwen") {
    return {
      female: provider.femaleVoices.filter((voice) => !voice.id.endsWith("_v3.1")),
      male: provider.maleVoices.filter((voice) => !voice.id.endsWith("_v3.1")),
    };
  }
  return { female: provider.femaleVoices, male: provider.maleVoices };
}
export function estimateLineMs(line: ScriptLine): number {
  if (line.audio?.durationMs) return line.audio.durationMs;
  const words = line.text.trim().split(/\s+/).filter(Boolean).length;
  const punctuation = (line.text.match(/[,.;:!?]/g) || []).length;
  return Math.max(900, Math.round((words / 2.55) * 1000 + punctuation * 90));
}

export function estimateProjectMs(project: Project): number {
  const content = project.lines.reduce(
    (sum, line, index) =>
      sum +
      estimateLineMs(line) +
      (index === project.lines.length - 1 ? 0 : (line.promptAudio?.durationMs ?? 0)) +
      (index === project.lines.length - 1 ? 0 : line.pauseAfterMs),
    0,
  );
  const intro = project.settings.intro.enabled ? project.settings.intro.durationMs : 0;
  return intro + content + project.settings.tailMs;
}

export function activeProviderConfigured(
  providerId: string,
  providers: { id: string; apiKey: string }[],
): boolean {
  if (providerId === "edge") return true;
  return Boolean(providers.find((provider) => provider.id === providerId)?.apiKey.trim());
}

export function truncate(text: string, length = 120): string {
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
}

export function hashBars(seed: string, count = 18): number[] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return Array.from({ length: count }, () => {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    return 18 + (hash % 68);
  });
}


