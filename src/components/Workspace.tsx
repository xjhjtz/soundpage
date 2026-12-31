import {
  ArrowLeft,
  AudioLines,
  Check,
  ChevronRight,
  CircleStop,
  LoaderCircle,
  Megaphone,
  Mic,
  Pencil,
  Plus,
  ScanText,
  Settings2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  audioUrl,
  chooseAudioFile,
  importPromptAudio,
  isDesktop,
  previewBuiltinMusic,
} from "../lib/api";
import { formatTextSmart } from "../lib/formatService";
import type {
  AppSettings,
  IntroMusic,
  Project,
  ProjectSettings,
  ProviderInfo,
  RenderProgress,
  ScriptLine,
  Speaker,
  SynthesisResult,
} from "../lib/types";
import {
  activeProviderConfigured,
  cn,
  estimateProjectMs,
  formatDuration,
} from "../lib/utils";
import {
  toScriptLines,
  type ParsedScriptImport,
} from "../lib/scriptImport";
import { ScriptEditor } from "./ScriptEditor";
import { TimelineDock } from "./TimelineDock";
import { Inspector } from "./Inspector";
import {
  ImportScriptDialog,
  type ImportApplyOptions,
} from "./ImportScriptDialog";
import { LineVoiceDialog } from "./LineVoiceDialog";
import { LineTrimDialog } from "./LineTrimDialog";
import { TranscribeDialog } from "./TranscribeDialog";
import { Button, IconButton, useToast } from "./ui";

interface WorkspaceProps {
  project: Project;
  settings: AppSettings;
  catalog: ProviderInfo[];
  saveState: "saved" | "saving" | "dirty" | "error";
  renderProgress: RenderProgress | null;
  rendering: boolean;
  onProjectChange: (project: Project) => void;
  onBackToLibrary: () => void;
  onOpenGlobalSettings: () => void;
  onRender: () => void;
  onCancelRender: () => void;
  onOpenOutput: (path: string) => Promise<void> | void;
  onSynthesizeLine: (
    project: Project,
    lineId: string,
    force?: boolean,
  ) => Promise<SynthesisResult>;
}

function newLineId() {
  return `ln_${crypto.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(16).slice(2)}`}`;
}

const providerName = (catalog: ProviderInfo[], id: string) =>
  catalog.find((provider) => provider.id === id)?.shortName ?? id.toUpperCase();

export function Workspace({
  project,
  settings,
  catalog,
  saveState,
  renderProgress,
  rendering,
  onProjectChange,
  onBackToLibrary,
  onOpenGlobalSettings,
  onRender,
  onCancelRender,
  onOpenOutput,
  onSynthesizeLine,
}: WorkspaceProps) {
  const { showToast } = useToast();
  const [activeLineId, setActiveLineId] = useState<string | null>(project.lines[0]?.id ?? null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [transcribeOpen, setTranscribeOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [lineVoiceId, setLineVoiceId] = useState<string | null>(null);
  const [trimLineId, setTrimLineId] = useState<string | null>(null);
  const [formattingLineId, setFormattingLineId] = useState<string | null>(null);
  const [previewingPromptId, setPreviewingPromptId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(project.title);
  const previewAudio = useRef<HTMLAudioElement | null>(null);
  const previewSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const formatSeq = useRef(new Map<string, number>());

  useEffect(() => {
    setActiveLineId(project.lines[0]?.id ?? null);
    setDraftTitle(project.title);
    setRenaming(false);
    setImportOpen(false);
    setLineVoiceId(null);
    setTrimLineId(null);
    setTranscribeOpen(false);
    setFormattingLineId(null);
    setPreviewingPromptId(null);
  }, [project.id]);

  const commitRename = () => {
    const title = draftTitle.trim();
    if (title && title !== project.title) {
      onProjectChange({ ...project, title });
    }
    setRenaming(false);
  };

  const stopPreview = () => {
    previewSeq.current += 1;
    previewAudio.current?.pause();
    previewAudio.current = null;
    setPreviewing(false);
    setPreviewingId(null);
    setPreviewingPromptId(null);
  };

  useEffect(() => {
    return () => {
      previewAudio.current?.pause();
    };
  }, []);

  useEffect(() => {
    const stopOther = (event: Event) => {
      const owner = (event as CustomEvent<{ owner?: string }>).detail?.owner;
      if (owner !== "workspace") stopPreview();
    };
    window.addEventListener("soundpage:audio-stop", stopOther);
    return () => window.removeEventListener("soundpage:audio-stop", stopOther);
  }, []);

  const updateLine = (id: string, patch: Partial<ScriptLine>) => {
    onProjectChange({
      ...project,
      lines: project.lines.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    });
  };

  const formatLine = async (id: string) => {
    if (!settings.formatting?.enabled || rendering) return;
    const line = projectRef.current.lines.find((item) => item.id === id);
    if (!line || !line.text.trim() || line.ssml?.length) return;
    const raw = line.text;
    const seq = (formatSeq.current.get(id) ?? 0) + 1;
    formatSeq.current.set(id, seq);
    setFormattingLineId(id);
    try {
      const result = await formatTextSmart(raw, settings);
      if (formatSeq.current.get(id) !== seq) return;
      const latestProject = projectRef.current;
      const latestLine = latestProject.lines.find((item) => item.id === id);
      if (!latestLine || latestLine.text !== raw) return;
      if (result.aiError) {
        showToast(`已使用本地规则；AI 兜底未执行：${result.aiError}`, "default");
      }
      if (!result.text || result.text === raw) return;
      const next: Project = {
        ...latestProject,
        lines: latestProject.lines.map((item) =>
          item.id === id ? { ...item, text: result.text } : item,
        ),
      };
      projectRef.current = next;
      onProjectChange(next);
      if (result.engine === "ai") {
        showToast("已用 AI 整理本句。", "success");
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), "error");
    } finally {
      if (formatSeq.current.get(id) === seq) {
        setFormattingLineId((current) => (current === id ? null : current));
      }
    }
  };

  const pickPrompt = async (id: string) => {
    try {
      const path = await chooseAudioFile();
      if (!path) {
        if (!isDesktop) {
          showToast("导入提示音频需要在桌面端使用。", "default");
        }
        return;
      }
      const imported = await importPromptAudio(projectRef.current.id, path);
      const latestProject = projectRef.current;
      if (!latestProject.lines.some((line) => line.id === id)) return;
      const next: Project = {
        ...latestProject,
        lines: latestProject.lines.map((line) =>
          line.id === id
            ? {
                ...line,
                promptAudio: {
                  path: imported.path,
                  name: imported.name,
                  durationMs: imported.durationMs,
                  gainDb: 0,
                },
              }
            : line,
        ),
      };
      projectRef.current = next;
      onProjectChange(next);
      showToast(`已插入提示音频《${imported.name}》。`, "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const removePrompt = (id: string) => {
    const latestProject = projectRef.current;
    if (!latestProject.lines.some((line) => line.id === id && line.promptAudio)) return;
    if (previewingPromptId === id) stopPreview();
    const next: Project = {
      ...latestProject,
      lines: latestProject.lines.map((line) =>
        line.id === id ? { ...line, promptAudio: null } : line,
      ),
    };
    projectRef.current = next;
    onProjectChange(next);
  };

  const previewPrompt = async (id: string) => {
    if (previewingPromptId === id) {
      stopPreview();
      return;
    }
    const line = projectRef.current.lines.find((item) => item.id === id);
    const prompt = line?.promptAudio;
    if (!prompt) return;
    const seq = ++previewSeq.current;
    setPreviewingPromptId(id);
    setPreviewingId(null);
    await playPreview(audioUrl(prompt.path), `提示音频《${prompt.name}》`);
    if (seq !== previewSeq.current) setPreviewingPromptId(null);
  };

  const insertLineAfter = (id: string | null, requestedSpeaker?: Speaker) => {
    const index = id ? project.lines.findIndex((line) => line.id === id) : project.lines.length - 1;
    const previous = index >= 0 ? project.lines[index] : null;
    const nextSpeaker = (): Speaker => {
      if (project.settings.mode === "single") return "female";
      if (!previous || previous.speaker === "narrator") return "female";
      if (previous.speaker === "male") return "female";
      return "male";
    };
    const speaker = requestedSpeaker ?? nextSpeaker();
    const line: ScriptLine = {
      id: newLineId(),
      speaker,
      text: "",
      pauseAfterMs: project.settings.defaultPauseMs,
      audio: null,
      providerId: null,
      model: null,
      voice: null,
    };
    const lines = [...project.lines];
    lines.splice(index + 1, 0, line);
    onProjectChange({ ...project, lines });
    setActiveLineId(line.id);
  };

  const addLineAfter = (id: string | null) => insertLineAfter(id);

  const addNarration = () => {
    const anchor = activeLineId ?? project.lines.at(-1)?.id ?? null;
    insertLineAfter(anchor, "narrator");
  };

  const removeLine = (id: string) => {
    if (project.lines.length <= 1) return;
    const index = project.lines.findIndex((line) => line.id === id);
    const lines = project.lines.filter((line) => line.id !== id);
    onProjectChange({ ...project, lines });
    setActiveLineId(lines[Math.max(0, index - 1)]?.id ?? null);
  };

  const moveLine = (id: string, direction: -1 | 1) => {
    const index = project.lines.findIndex((line) => line.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= project.lines.length) return;
    const lines = [...project.lines];
    const [item] = lines.splice(index, 1);
    lines.splice(target, 0, item);
    onProjectChange({ ...project, lines });
  };

  const reorderLine = (sourceId: string, targetId: string) => {
    const from = project.lines.findIndex((line) => line.id === sourceId);
    const to = project.lines.findIndex((line) => line.id === targetId);
    if (from < 0 || to < 0 || from === to) return;
    const lines = [...project.lines];
    const [item] = lines.splice(from, 1);
    lines.splice(to, 0, item);
    onProjectChange({ ...project, lines });
    setActiveLineId(sourceId);
  };

  const updateSettings = (patch: Partial<ProjectSettings>) => {
    onProjectChange({ ...project, settings: { ...project.settings, ...patch } });
  };

  const updateIntro = (patch: Partial<IntroMusic>) => {
    onProjectChange({
      ...project,
      settings: {
        ...project.settings,
        intro: { ...project.settings.intro, ...patch },
      },
    });
  };

  const setAllPauses = (ms: number) => {
    onProjectChange({
      ...project,
      settings: { ...project.settings, defaultPauseMs: ms },
      lines: project.lines.map((line, index) =>
        index === project.lines.length - 1 ? line : { ...line, pauseAfterMs: ms },
      ),
    });
  };

  const playPreview = async (
    url: string,
    label: string,
    startSec = 0,
    endSec?: number,
  ) => {
    if (!url) {
      showToast(
        "浏览器预览无法播放本地音频，桌面端可用。",
        "default",
      );
      return;
    }
    window.dispatchEvent(
      new CustomEvent("soundpage:audio-stop", { detail: { owner: "workspace" } }),
    );
    previewAudio.current?.pause();
    const audio = new Audio(url);
    previewAudio.current = audio;
    audio.addEventListener("ended", () => {
      setPreviewingId(null);
      setPreviewing(false);
      setPreviewingPromptId(null);
    });
    audio.addEventListener("error", () => {
      setPreviewingId(null);
      setPreviewing(false);
      setPreviewingPromptId(null);
      showToast("这段音频无法播放，请重新生成。", "error");
    });
    if (endSec !== undefined) {
      audio.addEventListener("timeupdate", () => {
        if (audio.currentTime >= endSec) {
          audio.pause();
          setPreviewingId(null);
        }
      });
    }
    try {
      await new Promise<void>((resolve) => {
        if (audio.readyState >= 1) {
          resolve();
          return;
        }
        audio.addEventListener("loadedmetadata", () => resolve(), { once: true });
      });
      if (startSec > 0) audio.currentTime = startSec;
      await audio.play();
      setPreviewing(true);
      showToast(`正在试听${label}，点击停止可中断`);
    } catch {
      setPreviewingId(null);
      setPreviewing(false);
      showToast("音频播放失败。", "error");
    }
  };

  const previewLine = async (id: string) => {
    if (previewingId === id) {
      stopPreview();
      return;
    }
    const line = project.lines.find((item) => item.id === id);
    if (!line?.text.trim()) return;
    const seq = ++previewSeq.current;
    setPreviewingId(id);
    try {
      const result = await onSynthesizeLine(project, id, false);
      if (seq !== previewSeq.current) return;
      const index = project.lines.findIndex((item) => item.id === id) + 1;
      await playPreview(
        audioUrl(result.path),
        `第 ${index} 句`,
        result.trimStartMs / 1000,
        (result.rawDurationMs - result.trimEndMs) / 1000,
      );
      if (!result.path) setPreviewingId(null);
    } catch (error) {
      setPreviewingId(null);
      showToast(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const regenerateLine = async (id: string) => {
    const line = project.lines.find((item) => item.id === id);
    if (!line?.text.trim()) return;
    const seq = ++previewSeq.current;
    setPreviewingId(id);
    try {
      const result = await onSynthesizeLine(project, id, true);
      if (seq !== previewSeq.current) return;
      const index = project.lines.findIndex((item) => item.id === id) + 1;
      showToast(`第 ${index} 句已重新生成。`, "success");
      const baseUrl = audioUrl(result.path);
      const freshUrl = baseUrl
        ? `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}v=${Date.now()}`
        : baseUrl;
      await playPreview(
        freshUrl,
        `第 ${index} 句`,
        result.trimStartMs / 1000,
        (result.rawDurationMs - result.trimEndMs) / 1000,
      );
      if (!result.path) setPreviewingId(null);
    } catch (error) {
      setPreviewingId(null);
      showToast(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const previewIntro = async (source: string) => {
    const intro = project.settings.intro;
    let path: string;
    if (source === "custom" || intro.source === "custom") {
      path = intro.path;
    } else {
      try {
        path = await previewBuiltinMusic(source);
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error), "error");
        return;
      }
    }
    await playPreview(audioUrl(path), `前奏《${intro.name}》`);
  };

  const uploadIntro = async () => {
    try {
      const path = await chooseAudioFile();
      if (!path) {
        if (!("__TAURI_INTERNALS__" in window)) {
          showToast("导入前奏需要在桌面端使用。", "default");
        }
        return;
      }
      const { importIntroMusic } = await import("../lib/api");
      const imported = await importIntroMusic(project.id, path);
      updateIntro({
        enabled: true,
        source: "custom",
        name: imported.name,
        path: imported.path,
        durationMs: imported.durationMs,
      });
      showToast(`已导入前奏《${imported.name}》`, "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const applyTranscription = (
    sentences: string[],
    destination: "append" | "after" | "replace",
  ) => {
    const generated: ScriptLine[] = sentences.map((text, index) => ({
      id: newLineId(),
      speaker: project.settings.mode === "single" || index % 2 === 0 ? "female" : "male",
      text,
      pauseAfterMs: project.settings.defaultPauseMs,
      audio: null,
      providerId: null,
      model: null,
      voice: null,
    }));
    let lines: ScriptLine[];
    if (destination === "replace") {
      lines = generated;
    } else if (destination === "append") {
      const existingHasContent = project.lines.some((line) => line.text.trim());
      lines = [...(existingHasContent ? project.lines : []), ...generated];
    } else if (destination === "after") {
      lines = [...project.lines];
      const index = activeLineId
        ? project.lines.findIndex((line) => line.id === activeLineId)
        : -1;
      lines.splice(Math.max(0, index) + 1, 0, ...generated);
    } else {
      return;
    }
    onProjectChange({ ...project, lines });
    setActiveLineId(generated[0]?.id ?? null);
    const destinationLabel =
      destination === "replace" ? "替换当前台词" : destination === "after" ? "插入到当前句后" : "追加到末尾";
    showToast(`已从录音转写 ${sentences.length} 句，${destinationLabel}。`, "success");
  };

  const importLines = (parsed: ParsedScriptImport, options: ImportApplyOptions) => {
    const imported = toScriptLines(parsed.lines, newLineId);
    const existingHasContent = project.lines.some((line) => line.text.trim());
    const baseLines =
      options.destination === "append" && existingHasContent ? project.lines : [];
    const lines = [...baseLines, ...imported];
    const nextSettings = options.updateMeta
      ? { ...project.settings, mode: parsed.mode }
      : project.settings;
    const next: Project = {
      ...project,
      title: options.updateMeta && parsed.title ? parsed.title : project.title,
      subtitle:
        options.updateMeta && parsed.subtitle ? parsed.subtitle : project.subtitle,
      level: options.updateMeta && parsed.level ? parsed.level : project.level,
      unit: options.updateMeta && parsed.unit ? parsed.unit : project.unit,
      description:
        options.updateMeta && parsed.description
          ? parsed.description
          : project.description,
      lines,
      settings: nextSettings,
    };
    onProjectChange(next);
    setActiveLineId(imported[0]?.id ?? null);
    setImportOpen(false);
    showToast(
      `${options.destination === "replace" ? "已替换为" : "已追加"} ${
        parsed.lines.length
      } 句台词。`,
      "success",
    );
  };

  const providerConfigured = activeProviderConfigured(project.settings.providerId, settings.providers);
  const provider = catalog.find((item) => item.id === project.settings.providerId);
  const latestRender = project.renders[0] ?? null;
  const duration = estimateProjectMs(project);
  const unitNumber =
    project.unit.match(/\d+/)?.[0]?.padStart(2, "0") ??
    project.id.slice(-2).toUpperCase();

  return (
    <div className="sp-workspace">
      <header className="sp-topbar">
        <div className="sp-topbar__left">
          <button className="sp-back" onClick={onBackToLibrary} aria-label="返回项目库">
            <ArrowLeft size={16} strokeWidth={1.8} />
          </button>
          <div className="sp-breadcrumb">
            <button type="button" onClick={onBackToLibrary}>
              项目库
            </button>
            <ChevronRight size={11} />
            <span>{project.level || "英语"}</span>
            <ChevronRight size={11} />
            <span>{project.unit || project.subtitle}</span>
          </div>
        </div>

        <div className="sp-topbar__right">
          <span className={cn("sp-save-pill", `is-${saveState}`)}>
            {saveState === "saving" ? (
              <>
                <LoaderCircle size={12} className="sp-spin" /> 保存中
              </>
            ) : saveState === "error" ? (
              <>
                <span className="sp-dot is-off" /> 保存失败
              </>
            ) : (
              <>
                <Check size={12} strokeWidth={2.2} /> 自动保存
              </>
            )}
          </span>
          <IconButton icon={Settings2} label="打开设置" onClick={onOpenGlobalSettings} />
          {rendering ? (
            <div className="sp-topbar__rendering">
              <span>
                <LoaderCircle size={13} className="sp-spin" />
                {renderProgress
                  ? `${renderProgress.current}/${renderProgress.total} 句`
                  : "准备中"}
              </span>
              <button type="button" onClick={onCancelRender} title="停止合成">
                <CircleStop size={14} /> 停止
              </button>
            </div>
          ) : (
            <>
              {previewing ? (
                <Button
                  variant="ghost"
                  size="md"
                  icon={CircleStop}
                  onClick={stopPreview}
                  title="停止当前试听"
                >
                  停止试听
                </Button>
              ) : null}
              <Button
                variant="primary"
                size="md"
                icon={AudioLines}
                onClick={onRender}
                disabled={!providerConfigured}
                title={
                  providerConfigured
                    ? `生成整轨 ${(project.settings.export?.format ?? "wav").toUpperCase()}`
                    : "请先配置供应商"
                }
              >
                生成整轨
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="sp-workspace__body">
        <div className="sp-editor-pane">
          <div className="sp-editor-scroll" ref={scrollRef}>
            <div className="sp-project-heading">
              <div className="sp-project-heading__eyebrow">
                <span>{project.level || "英语听力"}</span>
                <i />
                <span>{project.unit || "未分单元"}</span>
                <span className="sp-project-heading__stamp">
                  {project.settings.mode === "dialogue" ? "DIALOGUE" : "MONOLOGUE"}
                </span>
              </div>
              <div className="sp-project-heading__row">
                <div className="sp-project-heading__main">
                  {renaming ? (
                    <div className="sp-title-edit">
                      <input
                        className="sp-title-input"
                        value={draftTitle}
                        onChange={(event) => setDraftTitle(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") commitRename();
                          if (event.key === "Escape") {
                            setDraftTitle(project.title);
                            setRenaming(false);
                          }
                        }}
                        autoFocus
                        aria-label="项目标题"
                        spellCheck={false}
                      />
                      <button type="button" onClick={commitRename} aria-label="保存标题">
                        <Check size={15} />
                      </button>
                      <button
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setDraftTitle(project.title);
                          setRenaming(false);
                        }}
                        aria-label="取消重命名"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ) : (
                    <div className="sp-title-line">
                      <h1>{project.title}</h1>
                      <button
                        type="button"
                        className="sp-rename-button"
                        onClick={() => setRenaming(true)}
                        title="重命名项目"
                        aria-label="重命名项目"
                      >
                        <Pencil size={13} strokeWidth={1.7} />
                      </button>
                    </div>
                  )}
                  <p>{project.description || project.subtitle}</p>
                </div>
                <div className="sp-project-heading__registry">
                  <span>UNIT / 单元</span>
                  <strong>{unitNumber}</strong>
                </div>
              </div>
              <div className="sp-project-heading__meta">
                <span>{project.lines.length} 句台词</span>
                <span>{formatDuration(duration)}</span>
                <span>{project.settings.mode === "dialogue" ? "男女对话" : "单人朗读"}</span>
                <span>{provider?.name ?? providerName(catalog, project.settings.providerId)}</span>
                <span className={providerConfigured ? "is-ready" : "is-warn"}>
                  <i className={`sp-dot ${providerConfigured ? "is-on" : "is-off"}`} />
                  {providerConfigured ? "声音已就绪" : "未配置密钥"}
                </span>
              </div>
            </div>

            <div className="sp-editor-toolbar">
              <div className="sp-editor-toolbar__left">
                <span className="sp-script-label">台词</span>
                <span className="sp-script-count">{project.lines.length.toString().padStart(2, "0")}</span>
              </div>
              <div className="sp-editor-toolbar__right">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={ScanText}
                  onClick={() => setImportOpen(true)}
                  disabled={rendering}
                >
                  导入台词
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Mic}
                  onClick={() => setTranscribeOpen(true)}
                  disabled={rendering}
                  title="打开录音转写：可单独选择 Qwen / MiMo / OpenAI 的 ASR 模型"
                >
                  录音转写
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Plus}
                  onClick={() => addLineAfter(project.lines.at(-1)?.id ?? null)}
                  disabled={rendering}
                >
                  添加句子
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Megaphone}
                  onClick={addNarration}
                  disabled={rendering}
                  title="在当前位置后插入一句旁白 / 考试指令"
                >
                  旁白
                </Button>
                <span className="sp-editor-toolbar__mode">
                  <Users size={12} />
                  {project.settings.mode === "dialogue" ? "双人交叉" : "单人通读"}
                </span>
              </div>
            </div>

            <ScriptEditor
              project={project}
              activeLineId={activeLineId}
              previewingId={previewingId}
              renderingLineId={renderProgress?.lineId ?? null}
              onActivateLine={setActiveLineId}
              onUpdateLine={updateLine}
              onAddAfter={addLineAfter}
              onRemoveLine={removeLine}
              onMoveLine={moveLine}
              onReorderLine={reorderLine}
              onPreviewLine={previewLine}
              onRegenerateLine={regenerateLine}
              onOpenLineVoice={setLineVoiceId}
              onOpenLineTrim={setTrimLineId}
              onPreviewIntro={() => previewIntro(project.settings.intro.source)}
              onEditIntro={() => {
                document
                  .querySelector(".sp-inspector__section:nth-of-type(5)")
                  ?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
              onSetAllPauses={setAllPauses}
              formattingLineId={formattingLineId}
              previewingPromptId={previewingPromptId}
              onFormatLine={(id) => void formatLine(id)}
              onPickPrompt={(id) => void pickPrompt(id)}
              onPreviewPrompt={(id) => void previewPrompt(id)}
              onRemovePrompt={removePrompt}
            />

            <div className="sp-editor-end">
              <span>脚本结束</span>
              <span>结尾留白 {(project.settings.tailMs / 1000).toFixed(1)} 秒</span>
            </div>
          </div>

          <TimelineDock
            project={project}
            latestRender={latestRender}
            renderProgress={renderProgress}
            rendering={rendering}
            onCancel={onCancelRender}
            onOpenOutput={onOpenOutput}
          />
        </div>

        <ImportScriptDialog
          open={importOpen}
          onClose={() => setImportOpen(false)}
          onImport={importLines}
        />

        <LineVoiceDialog
          open={Boolean(lineVoiceId)}
          project={project}
          line={project.lines.find((line) => line.id === lineVoiceId) ?? null}
          catalog={catalog}
          settings={settings}
          onClose={() => setLineVoiceId(null)}
          onApply={(patch) => {
            if (!lineVoiceId) return;
            updateLine(lineVoiceId, { ...patch, audio: null });
            showToast("本句声音设置已更新，可重新生成本句。", "success");
          }}
        />

        <TranscribeDialog
          open={transcribeOpen}
          project={project}
          settings={settings}
          catalog={catalog}
          activeLineId={activeLineId}
          onClose={() => setTranscribeOpen(false)}
          onApply={applyTranscription}
          onOpenSettings={onOpenGlobalSettings}
        />

        <LineTrimDialog
          open={Boolean(trimLineId)}
          project={project}
          line={project.lines.find((line) => line.id === trimLineId) ?? null}
          onClose={() => setTrimLineId(null)}
          onRegenerate={() => {
            if (trimLineId) void regenerateLine(trimLineId);
          }}
          onApply={(patch) => {
            if (!trimLineId) return;
            updateLine(trimLineId, patch);
            showToast("首尾静音裁剪已应用，整轨会按保留语音计算间隔。", "success");
          }}
        />

        <Inspector
          project={project}
          catalog={catalog}
          settings={settings}
          rendering={rendering}
          onUpdateSettings={updateSettings}
          onUpdateIntro={updateIntro}
          onOpenGlobalSettings={onOpenGlobalSettings}
          onSetAllPauses={setAllPauses}
          onPreviewIntro={previewIntro}
          onUploadIntro={uploadIntro}
          onRender={onRender}
          onOpenOutput={onOpenOutput}
        />
      </div>

    </div>
  );
}
