import type { ReadingMode, ScriptLine, Speaker } from "./types";

export interface ParsedImportLine {
  speaker: Speaker;
  text: string;
  pauseAfterMs: number;
}

export interface ParsedScriptImport {
  title?: string;
  subtitle?: string;
  level?: string;
  unit?: string;
  description?: string;
  mode: ReadingMode;
  lines: ParsedImportLine[];
  warnings: string[];
}

export class ScriptImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScriptImportError";
  }
}

export const VISION_SCRIPT_PROMPT = `你是一名英语教材听力材料的编辑。我会提供一页或多页教材听力图片。请把图片中的听力原文整理成结构化 JSON，供“声页 SoundPage”直接导入。

【任务】
1. 只提取听力原文，按图片中的顺序逐句输出。不要翻译，不要改写，不要总结。
2. 忽略题目说明、题干、选项、页码、页眉页脚、答案、旁注、图片中的中文讲解和练习指令。
3. 保留英文原文的拼写、缩写、标点和大小写；修正明显的 OCR / 扫描错误，但不要润色句子。
4. 一个说话人的一次发言可以拆成多个自然句；换说话人时另起一条。不要把不同说话人的台词合并。
5. 判断说话人：
   - 对话中有明确人名或角色时，根据人物判断 male / female。
   - 无法判断姓名或性别时，按发言顺序交替使用 female / male，第一句用 female。
   - 考试指令、题号播报、章节标题（例如 "Unit 1 Section A Activity 1b"、"Section B. Listen to each sentence..."）和画外音使用 "narrator"，不要归到对话角色。
   - 单人独白、说明文或全文旁白全部使用 female，mode 填 "single"。
6. 为每条台词估算一个自然停顿 pauseAfterMs：
   - 对话通常 500–900；
   - 独白通常 700–1200；
   - 话题转换可以到 1200–1500。
7. 从页面信息提取标题、单元、学段和一句简短的中文说明。标题保留英文；说明用中文；不确定的字段可以省略，但不要编造。

【输出格式】
只输出一个 JSON 对象，不要 Markdown 代码块，不要注释，不要 JSON 之外的解释。字段必须使用双引号和下面的英文键名：

{
  "title": "A Place on the Court",
  "subtitle": "Listening & Speaking · 校园体育",
  "level": "高中英语",
  "unit": "必修一 · Unit 3",
  "description": "一段发生在学校体育中心的报名对话。",
  "mode": "dialogue",
  "lines": [
    {
      "speaker": "narrator",
      "text": "Unit 3. Section A. Activity 1b. Listen to the conversation.",
      "pauseAfterMs": 900
    },
    {
      "speaker": "female",
      "text": "Good morning, everyone. Welcome to the school sports centre.",
      "pauseAfterMs": 650
    },
    {
      "speaker": "male",
      "text": "Excuse me, I'd like to join the badminton club. Is there still a place available?",
      "pauseAfterMs": 700
    }
  ]
}

【硬性要求】
- mode 只能是 "dialogue" 或 "single"。
- speaker 只能是 "male"、"female" 或 "narrator"。
- lines 按播放顺序排列，每条包含 speaker、text、pauseAfterMs。
- text 必须是非空英文字符串，一份听力文本的全部台词都要保留。
- 不要输出中文翻译，不要输出题目答案。
- 如果图片中确实没有可辨认的听力原文，输出 "lines": []，不要凭空编写。
- 最后再检查一次：输出必须是可被 JSON.parse 直接解析的单个对象。`;

function normalizeMode(value: unknown): ReadingMode {
  if (typeof value === "string") {
    const mode = value.trim().toLowerCase();
    if (mode === "single" || mode === "monologue" || mode === "独白") return "single";
  }
  return "dialogue";
}

function normalizeSpeaker(value: unknown): Speaker | null {
  if (typeof value !== "string") return null;
  const speaker = value.trim().toLowerCase();
  if (
    speaker === "narrator" ||
    speaker === "narration" ||
    speaker === "announcer" ||
    speaker === "voice-over" ||
    speaker === "voiceover" ||
    speaker.includes("旁白") ||
    speaker.includes("画外") ||
    speaker.includes("播报")
  ) {
    return "narrator";
  }
  // "female" contains the substring "male", so check the female forms first.
  if (
    speaker === "female" ||
    speaker === "f" ||
    speaker === "woman" ||
    speaker.includes("女") ||
    speaker.includes("female")
  ) {
    return "female";
  }
  if (
    speaker === "male" ||
    speaker === "m" ||
    speaker === "man" ||
    speaker.includes("男") ||
    speaker.includes("male")
  ) {
    return "male";
  }
  return null;
}

function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim();
}

function cleanMeta(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text.length ? text : undefined;
}

function readPause(value: unknown, index: number, mode: ReadingMode): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(numeric) && numeric >= 0) {
    // Some models return seconds (0.65) instead of milliseconds.
    const ms = numeric > 0 && numeric < 10 ? numeric * 1000 : numeric;
    return Math.min(4000, Math.max(0, Math.round(ms / 50) * 50));
  }
  return mode === "single" ? 900 : index % 3 === 0 ? 700 : 600;
}

function extractCandidate(raw: string): string {
  const trimmed = raw.replace(/^\uFEFF/, "").trim();
  if (!trimmed) throw new ScriptImportError("还没有粘贴 JSON。");

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();

  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first >= 0 && last > first) return trimmed.slice(first, last + 1);
  return trimmed;
}

export function parseScriptImport(raw: string): ParsedScriptImport {
  let value: unknown;
  try {
    value = JSON.parse(extractCandidate(raw));
  } catch (error) {
    if (error instanceof ScriptImportError) throw error;
    throw new ScriptImportError(
      "JSON 解析失败。请确认复制了 AI 返回的完整 JSON，或以 { 开头、以 } 结尾。",
    );
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ScriptImportError("JSON 最外层必须是一个对象，而不是数组或字符串。");
  }

  const data = value as Record<string, unknown>;
  const candidateLines = data.lines ?? data.sentences ?? data.script ?? data.transcript;
  if (!Array.isArray(candidateLines)) {
    throw new ScriptImportError("JSON 里缺少 lines 数组。请让 AI 按模板重新输出。");
  }
  if (candidateLines.length === 0) {
    throw new ScriptImportError("这份 JSON 没有台词。AI 可能没有识别到听力原文。");
  }
  if (candidateLines.length > 500) {
    throw new ScriptImportError("台词超过 500 句，可能不是一份听力原文。");
  }

  const mode = normalizeMode(data.mode);
  const warnings: string[] = [];
  const lines: ParsedImportLine[] = [];
  let inferredSpeakerCount = 0;

  candidateLines.forEach((item, index) => {
    let text = "";
    let rawSpeaker: unknown = undefined;
    let rawPause: unknown = undefined;

    if (typeof item === "string") {
      text = cleanText(item);
    } else if (item && typeof item === "object") {
      const line = item as Record<string, unknown>;
      text = cleanText(line.text ?? line.content ?? line.line ?? line.sentence);
      rawSpeaker = line.speaker ?? line.gender ?? line.role;
      rawPause = line.pauseAfterMs ?? line.pause ?? line.pauseMs ?? line.gapAfterMs;
    }

    if (!text) return;

    let speaker = normalizeSpeaker(rawSpeaker);
    if (!speaker) {
      speaker = mode === "single" ? "female" : index % 2 === 0 ? "female" : "male";
      inferredSpeakerCount += 1;
    }

    lines.push({
      speaker,
      text,
      pauseAfterMs: readPause(rawPause, index, mode),
    });
  });

  if (!lines.length) {
    throw new ScriptImportError("lines 里没有可用的英文台词文本。");
  }
  if (inferredSpeakerCount > 0 && mode === "dialogue") {
    warnings.push(`有 ${inferredSpeakerCount} 句未标注说话人，已按顺序交替分配女 / 男声。`);
  }
  if (data.mode !== undefined && typeof data.mode !== "string") {
    warnings.push("mode 字段格式不正确，已按对话模式导入。");
  }
  if (!cleanMeta(data.title)) {
    warnings.push("没有识别到项目标题，导入后会保留当前标题。");
  }
  if (data.description && cleanMeta(data.description)?.length && cleanMeta(data.description)!.length > 280) {
    warnings.push("项目说明较长，已保留原文，可在工作台里修改。");
  }

  return {
    title: cleanMeta(data.title),
    subtitle: cleanMeta(data.subtitle),
    level: cleanMeta(data.level),
    unit: cleanMeta(data.unit),
    description: cleanMeta(data.description),
    mode,
    lines,
    warnings,
  };
}

/**
 * Convert a parsed import into editable SoundPage lines. Callers own the
 * destination decision (replace or append) because that changes the project.
 */
export function toScriptLines(lines: ParsedImportLine[], idFactory: () => string): ScriptLine[] {
  return lines.map((line) => ({
    id: idFactory(),
    speaker: line.speaker,
    text: line.text,
    pauseAfterMs: line.pauseAfterMs,
    audio: null,
  }));
}
