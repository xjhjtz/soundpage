import { aiFormatText } from "./api";
import { formatTextLocally } from "./textFormat";
import type { AppSettings } from "./types";

export interface SmartFormatResult {
  text: string;
  engine: "none" | "local" | "ai";
  aiError?: string;
}

/**
 * Local rules always run first. AI is contacted only if the dictionary found a
 * lowercase word it cannot explain, the user left the AI fallback enabled, and
 * the selected provider already has a key. Any AI failure keeps local output.
 */
export async function formatTextSmart(
  input: string,
  settings: AppSettings,
): Promise<SmartFormatResult> {
  const local = formatTextLocally(input);
  const base: SmartFormatResult = {
    text: local.text,
    engine: local.changed ? "local" : "none",
  };
  if (!local.text || !local.needsAi || !settings.formatting.aiFallback) return base;

  const provider = settings.providers.find(
    (item) => item.id === settings.formatting.aiProviderId,
  );
  if (!provider?.apiKey.trim()) {
    return { ...base, aiError: "未配置 AI 兜底的 API Key" };
  }
  const model = settings.formatting.aiModel.trim();
  if (!model) return { ...base, aiError: "未填写 AI 兜底模型" };
  try {
    const corrected = (await aiFormatText(local.text, provider.id, model)).trim();
    if (corrected) {
      // The model is instructed to return punctuation, but a deterministic
      // local pass guarantees a terminal mark even when a provider drops it.
      const finalText = formatTextLocally(corrected).text || corrected;
      return { text: finalText, engine: "ai" };
    }
    return { ...base, aiError: "AI 返回为空，已保留本地整理结果" };
  } catch (error) {
    return {
      ...base,
      aiError: error instanceof Error ? error.message : String(error),
    };
  }
}
