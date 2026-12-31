import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Bold,
  BookOpen,
  Check,
  ChevronDown,
  Gauge,
  GripVertical,
  Languages,
  LoaderCircle,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Scissors,
  SlidersHorizontal,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Project, ScriptLine, Speaker, SsmlTag } from "../lib/types";
import { cn, estimateLineMs, formatDuration } from "../lib/utils";
import { SsmlChipDialog } from "./SsmlChipDialog";
import { Waveform } from "./Waveform";
import { IconButton } from "./ui";

interface ScriptEditorProps {
  project: Project;
  activeLineId: string | null;
  previewingId: string | null;
  renderingLineId: string | null;
  onActivateLine: (id: string | null) => void;
  onUpdateLine: (id: string, patch: Partial<ScriptLine>) => void;
  onAddAfter: (id: string | null) => void;
  onRemoveLine: (id: string) => void;
  onMoveLine: (id: string, direction: -1 | 1) => void;
  onReorderLine: (sourceId: string, targetId: string) => void;
  onPreviewLine: (id: string) => void;
  onRegenerateLine: (id: string) => void;
  onOpenLineVoice: (id: string) => void;
  onOpenLineTrim: (id: string) => void;
  onPreviewIntro: () => void;
  onEditIntro: () => void;
  onSetAllPauses: (ms: number) => void;
  formattingLineId: string | null;
  previewingPromptId: string | null;
  onFormatLine: (id: string) => void;
  onPickPrompt: (id: string) => void;
  onPreviewPrompt: (id: string) => void;
  onRemovePrompt: (id: string) => void;
}

function secondsLabel(ms: number) {
  const seconds = ms / 1000;
  return `${seconds.toFixed(seconds % 1 === 0 ? 1 : 2)}s`;
}

function resizeTextarea(node: HTMLTextAreaElement) {
  node.style.height = "0px";
  node.style.height = `${Math.max(node.scrollHeight, 30)}px`;
}

function charOffset(text: string, utf16Offset: number) {
  return Array.from(text.slice(0, utf16Offset)).length;
}

function ssmlIcon(kind: SsmlTag["kind"]) {
  if (kind === "break") return Timer;
  if (kind === "prosody") return Gauge;
  if (kind === "emphasis") return Bold;
  if (kind === "sayAs") return BookOpen;
  if (kind === "phoneme") return Languages;
  return Repeat;
}

function ssmlLabel(tag: SsmlTag) {
  if (tag.kind === "break") return `停顿 ${(Number(tag.value) / 1000).toFixed(2)}s`;
  if (tag.kind === "prosody") {
    return `语速 ${Number(tag.value).toFixed(2)}× · 音高 ${Number(tag.value2 ?? 0) >= 0 ? "+" : ""}${tag.value2 ?? 0}`;
  }
  if (tag.kind === "emphasis") return `强调 ${tag.value}`;
  if (tag.kind === "sayAs") return `读作 ${tag.value}`;
  if (tag.kind === "phoneme") {
    return `读音 ${tag.value}: ${tag.value2 || "未填写"}`;
  }
  return `替换 ${tag.value || "未填写"}`;
}

function SpeakerToken({
  speaker,
  mode,
  onCycle,
}: {
  speaker: Speaker;
  mode: Project["settings"]["mode"];
  onCycle: () => void;
}) {
  if (mode === "single") {
    return (
      <div className="sp-speaker is-narrator">
        <span className="sp-speaker__token">N</span>
        <span className="sp-speaker__role">旁白</span>
      </div>
    );
  }
  const label = speaker === "male" ? "男声" : speaker === "narrator" ? "旁白" : "女声";
  const next = speaker === "female" ? "男声" : speaker === "male" ? "旁白" : "女声";
  return (
    <div
      className={cn(
        "sp-speaker",
        speaker === "male" ? "is-male" : speaker === "narrator" ? "is-narrator" : "is-female",
      )}
    >
      <button
        type="button"
        className="sp-speaker__token"
        onClick={(event) => {
          event.stopPropagation();
          onCycle();
        }}
        title={`${label}，点击切换为${next}`}
        aria-label={`${label}，点击切换为${next}`}
      >
        {speaker === "male" ? "M" : speaker === "narrator" ? "N" : "F"}
      </button>
      <span className="sp-speaker__role">{label}</span>
    </div>
  );
}

function RowMenu({
  index,
  count,
  hasText,
  onMove,
  onOpenVoice,
  onOpenTrim,
  onRegenerate,
  onRemove,
}: {
  index: number;
  count: number;
  hasText: boolean;
  onMove: (direction: -1 | 1) => void;
  onOpenVoice: () => void;
  onOpenTrim: () => void;
  onRegenerate: () => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handle = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  return (
    <div className="sp-row-menu" ref={ref}>
      <IconButton
        icon={MoreHorizontal}
        label="更多句子操作"
        size="sm"
        onClick={() => setOpen((value) => !value)}
        active={open}
      />
      <AnimatePresence>
        {open ? (
          <motion.div
            className="sp-menu"
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            <button
              type="button"
              onClick={() => {
                onOpenVoice();
                setOpen(false);
              }}
            >
              <SlidersHorizontal size={13} /> 本句声音…
            </button>
            <button
              type="button"
              disabled={!hasText}
              onClick={() => {
                onRegenerate();
                setOpen(false);
              }}
            >
              <RefreshCw size={13} /> 重新生成本句
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenTrim();
                setOpen(false);
              }}
            >
              <Scissors size={13} /> 首尾静音裁剪…
            </button>
            <span className="sp-menu__sep" />
            <button
              type="button"
              disabled={index === 0}
              onClick={() => {
                onMove(-1);
                setOpen(false);
              }}
            >
              <ArrowUp size={13} /> 上移一句
            </button>
            <button
              type="button"
              disabled={index === count - 1}
              onClick={() => {
                onMove(1);
                setOpen(false);
              }}
            >
              <ArrowDown size={13} /> 下移一句
            </button>
            <span className="sp-menu__sep" />
            <button
              type="button"
              className="is-danger"
              disabled={count <= 1}
              onClick={() => {
                onRemove();
                setOpen(false);
              }}
            >
              <Trash2 size={13} /> 删除本句
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function GapControl({
  before,
  after,
  value,
  open,
  onToggle,
  onChange,
  onApplyAll,
  hasPrompt,
  onPickPrompt,
}: {
  before: number;
  after: number;
  value: number;
  open: boolean;
  onToggle: () => void;
  onChange: (value: number) => void;
  onApplyAll: (value: number) => void;
  hasPrompt: boolean;
  onPickPrompt: () => void;
}) {
  return (
    <div className={cn("sp-gap", open && "is-open")}>
      <div className="sp-gap__rail">
        <span className="sp-gap__line" />
        <button
          type="button"
          className="sp-gap__chip"
          onClick={onToggle}
          aria-expanded={open}
        >
          <Timer size={11} strokeWidth={1.8} />
          <span>{secondsLabel(value)}</span>
          <ChevronDown size={11} className={open ? "is-rotated" : ""} />
        </button>
        <span className="sp-gap__line" />
        {!hasPrompt ? (
          <button
            type="button"
            className="sp-gap__insert"
            onClick={onPickPrompt}
            title="在这句台词之后插入一段提示音频"
          >
            <AudioLines size={11} />
            提示音频
          </button>
        ) : null}
      </div>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            className="sp-gap__panel"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="sp-gap__panel-inner">
              <div className="sp-gap__panel-head">
                <div>
                  <span>句间停顿</span>
                  <p>
                    第 {String(before).padStart(2, "0")} 句与第{" "}
                    {String(after).padStart(2, "0")} 句之间
                  </p>
                </div>
                <span className="sp-gap__readout">{secondsLabel(value)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={4000}
                step={50}
                value={value}
                onChange={(event) => onChange(Number(event.target.value))}
                style={
                  {
                    "--range-progress": `${(value / 4000) * 100}%`,
                  } as React.CSSProperties
                }
                aria-label="句间停顿时长"
              />
              <div className="sp-gap__presets">
                {[300, 500, 800, 1200, 2000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={value === preset ? "is-active" : ""}
                    onClick={() => onChange(preset)}
                  >
                    {secondsLabel(preset)}
                  </button>
                ))}
                <span className="sp-gap__preset-spacer" />
                <button
                  type="button"
                  className="sp-gap__apply"
                  onClick={() => onApplyAll(value)}
                >
                  <Check size={12} /> 全部设为 {secondsLabel(value)}
                </button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function PromptClip({
  line,
  previewing,
  onPreview,
  onReplace,
  onRemove,
}: {
  line: ScriptLine;
  previewing: boolean;
  onPreview: () => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  const prompt = line.promptAudio;
  if (!prompt) return null;
  return (
    <div className="sp-prompt-clip">
      <span className="sp-prompt-clip__icon">
        <AudioLines size={14} />
      </span>
      <button
        type="button"
        className="sp-prompt-clip__play"
        onClick={onPreview}
        title={previewing ? "停止试听提示音频" : "试听提示音频"}
        aria-label={previewing ? `停止试听提示音频 ${prompt.name}` : `试听提示音频 ${prompt.name}`}
      >
        {previewing ? (
          <Pause size={11} fill="currentColor" />
        ) : (
          <Play size={11} fill="currentColor" />
        )}
      </button>
      <span className="sp-prompt-clip__copy">
        <strong>{prompt.name}</strong>
        <em>提示音频 · {formatDuration(prompt.durationMs)}</em>
      </span>
      <button type="button" className="sp-prompt-clip__action" onClick={onReplace}>
        <RefreshCw size={11} /> 更换
      </button>
      <button
        type="button"
        className="sp-prompt-clip__action is-icon"
        onClick={onRemove}
        title="移除提示音频"
        aria-label="移除提示音频"
      >
        <X size={13} />
      </button>
    </div>
  );
}

export function ScriptEditor({
  project,
  activeLineId,
  previewingId,
  renderingLineId,
  onActivateLine,
  onUpdateLine,
  onAddAfter,
  onRemoveLine,
  onMoveLine,
  onReorderLine,
  onPreviewLine,
  onRegenerateLine,
  onOpenLineVoice,
  onOpenLineTrim,
  onPreviewIntro,
  onEditIntro,
  onSetAllPauses,
  formattingLineId,
  previewingPromptId,
  onFormatLine,
  onPickPrompt,
  onPreviewPrompt,
  onRemovePrompt,
}: ScriptEditorProps) {
  const [openGapId, setOpenGapId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [chipTag, setChipTag] = useState<{ lineId: string; tagId: string } | null>(null);
  const dragPointer = useRef<number | null>(null);
  const textareaRefs = useRef(new Map<string, HTMLTextAreaElement>());

  useEffect(() => {
    if (!activeLineId) return;
    const line = project.lines.find((item) => item.id === activeLineId);
    const node = textareaRefs.current.get(activeLineId);
    if (line && node && line.text.length === 0) {
      node.focus();
    }
  }, [activeLineId, project.lines]);

  useEffect(() => {
    if (!draggingId) return;
    const move = (event: PointerEvent) => {
      const element = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-line-id]");
      const id = element?.dataset.lineId;
      if (id && id !== draggingId) {
        if (dragOverId !== id) setDragOverId(id);
      }
    };
    const finish = () => {
      if (dragOverId && dragOverId !== draggingId) {
        onReorderLine(draggingId, dragOverId);
      }
      setDraggingId(null);
      setDragOverId(null);
      dragPointer.current = null;
    };
    const cancel = () => {
      setDraggingId(null);
      setDragOverId(null);
      dragPointer.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish, { once: true });
    window.addEventListener("pointercancel", cancel, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [draggingId, dragOverId, onReorderLine]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{
        lineId: string;
        kind: SsmlTag["kind"];
        start: number;
        end: number;
      }>).detail;
      const line = project.lines.find((item) => item.id === detail.lineId);
      if (!line) return;
      const start = charOffset(line.text, detail.start);
      const end =
        detail.kind === "break"
          ? start
          : Math.max(start + 1, charOffset(line.text, detail.end));
      const tag: SsmlTag = {
        id: `tag_${crypto.randomUUID()}`,
        kind: detail.kind,
        start,
        end: Math.min(end, Array.from(line.text).length),
        value:
          detail.kind === "break"
            ? "400"
            : detail.kind === "prosody"
              ? "1.15"
              : detail.kind === "emphasis"
                ? "moderate"
                : detail.kind === "sayAs"
                  ? "date"
                  : detail.kind === "phoneme"
                    ? "cmu"
                    : "",
        value2: detail.kind === "phoneme" ? "" : "0",
      };
      onUpdateLine(line.id, { ssml: [...(line.ssml ?? []), tag] });
      onActivateLine(line.id);
      setChipTag({ lineId: line.id, tagId: tag.id });
    };
    window.addEventListener("soundpage:add-ssml", handler);
    return () => window.removeEventListener("soundpage:add-ssml", handler);
  }, [project.lines, onUpdateLine, onActivateLine]);

  const intro = project.settings.intro;

  return (
    <div className="sp-script">
      <div className={cn("sp-intro-clip", !intro.enabled && "is-disabled")}>
        <button
          type="button"
          className="sp-intro-clip__play"
          onClick={onPreviewIntro}
          title="试听前奏"
          disabled={!intro.enabled}
        >
          <Play size={13} fill="currentColor" strokeWidth={1.5} />
        </button>
        <div className="sp-intro-clip__body">
          <span className="sp-intro-clip__kicker">前奏</span>
          <span className="sp-intro-clip__name">
            {intro.enabled ? intro.name : "未添加前奏"}
          </span>
          <span className="sp-intro-clip__meta">
            {intro.enabled
              ? `${(intro.durationMs / 1000).toFixed(1)} 秒 · ${intro.gainDb.toFixed(0)} dB · 淡入 ${(
                  intro.fadeInMs / 1000
                ).toFixed(1)}s`
              : "留白进入正文，或从右侧添加一段片头"}
          </span>
        </div>
        {intro.enabled ? <Waveform seed={`${intro.source}-${intro.name}`} bars={26} /> : null}
        <button type="button" className="sp-intro-clip__edit" onClick={onEditIntro}>
          编辑
        </button>
      </div>

      <div className="sp-script__head">
        <span className="sp-script__head-title">台词与停顿</span>
        <span className="sp-script__head-hint">
          Enter 新建下一句 · Shift + Enter 换行
        </span>
      </div>

      <div className="sp-script__lines">
        {project.lines.map((line, index) => {
          const active = activeLineId === line.id;
          const previewing = previewingId === line.id;
          const rendering = renderingLineId === line.id;
          const hasVoiceOverride = Boolean(line.providerId || line.model || line.voice);
          const words = line.text.trim().split(/\s+/).filter(Boolean).length;
          return (
            <div key={line.id} className="sp-line-unit">
              <motion.div
                className={cn(
                  "sp-line",
                  active && "is-active",
                  draggingId === line.id && "is-dragging",
                  dragOverId === line.id && "is-drag-over",
                )}
                data-line-id={line.id}
                onClick={() => onActivateLine(line.id)}
                layout="position"
                transition={{ duration: 0.18 }}
              >
                <div className="sp-line__index">
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <span
                    className="sp-line__drag"
                    title="按住拖动，调整句子顺序"
                    aria-label={`拖动第 ${index + 1} 句排序`}
                    onPointerDown={(event) => {
                      if (event.button !== 0) return;
                      event.preventDefault();
                      event.stopPropagation();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      dragPointer.current = event.pointerId;
                      setDraggingId(line.id);
                      setDragOverId(null);
                    }}
                  >
                    <GripVertical size={13} />
                  </span>
                </div>
                <SpeakerToken
                  speaker={line.speaker}
                  mode={project.settings.mode}
                  onCycle={() =>
                    onUpdateLine(line.id, {
                      speaker:
                        line.speaker === "female"
                          ? "male"
                          : line.speaker === "male"
                            ? "narrator"
                            : "female",
                      voice: null,
                      audio: null,
                    })
                  }
                />
                <div className="sp-line__content">
                  <textarea
                    ref={(node) => {
                      if (node) {
                        textareaRefs.current.set(line.id, node);
                        resizeTextarea(node);
                      } else {
                        textareaRefs.current.delete(line.id);
                      }
                    }}
                    className="sp-line-input"
                    data-line-id={line.id}
                    value={line.text}
                    rows={1}
                    placeholder={
                      project.settings.mode === "single"
                        ? "输入旁白文本…"
                        : line.speaker === "male"
                          ? "输入男声台词…"
                          : line.speaker === "narrator"
                            ? "输入旁白 / 考试指令…"
                            : "输入女声台词…"
                    }
                    aria-label={`第 ${index + 1} 句台词`}
                    onFocus={() => onActivateLine(line.id)}
                    onBlur={() => onFormatLine(line.id)}
                    onChange={(event) => {
                      resizeTextarea(event.currentTarget);
                      onUpdateLine(line.id, { text: event.target.value });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        onAddAfter(line.id);
                      }
                      if (
                        event.key === "Backspace" &&
                        line.text.length === 0 &&
                        project.lines.length > 1
                      ) {
                        event.preventDefault();
                        onRemoveLine(line.id);
                      }
                    }}
                    spellCheck={false}
                  />
                  {line.ssml?.length ? (
                    <div className="sp-ssml-inline" aria-label="可视化 SSML 预览">
                      {(() => {
                        const chars = Array.from(line.text);
                        const breaks = (line.ssml ?? [])
                          .filter((tag) => tag.kind === "break")
                          .sort((a, b) => a.start - b.start);
                        const nodes: ReactNode[] = [];
                        let cursor = 0;
                        breaks.forEach((tag) => {
                          const at = Math.max(cursor, Math.min(tag.start, chars.length));
                          if (at > cursor) {
                            nodes.push(<span key={`text-${cursor}`}>{chars.slice(cursor, at).join("")}</span>);
                          }
                          const Icon = ssmlIcon(tag.kind);
                          nodes.push(
                            <button
                              type="button"
                              key={tag.id}
                              className="sp-ssml-chip is-break is-inline"
                              onClick={(event) => {
                                event.stopPropagation();
                                setChipTag({ lineId: line.id, tagId: tag.id });
                              }}
                              title="点击编辑停顿"
                            >
                              <Icon size={10} />
                              <span>{`停顿 ${(Number(tag.value) / 1000).toFixed(2)}s`}</span>
                            </button>,
                          );
                          cursor = at;
                        });
                        if (cursor < chars.length) {
                          nodes.push(<span key={`text-${cursor}`}>{chars.slice(cursor).join("")}</span>);
                        }
                        return nodes;
                      })()}
                      {(line.ssml ?? [])
                        .filter((tag) => tag.kind !== "break")
                        .map((tag) => {
                          const Icon = ssmlIcon(tag.kind);
                          return (
                            <button
                              type="button"
                              key={tag.id}
                              className={cn("sp-ssml-chip", `is-${tag.kind}`)}
                              onClick={(event) => {
                                event.stopPropagation();
                                setChipTag({ lineId: line.id, tagId: tag.id });
                              }}
                              title={ssmlLabel(tag)}
                            >
                              <Icon size={10} />
                              <span>{ssmlLabel(tag)}</span>
                            </button>
                          );
                        })}
                    </div>
                  ) : null}
                  <div className="sp-line__foot">
                    <span>{words} words</span>
                    <span className="sp-line__dot" />
                    <span>{formatDuration(estimateLineMs(line))}</span>
                    {line.audio ? (
                      <>
                        <span className="sp-line__dot" />
                        <span className="sp-line__cached">
                          <Check size={10} strokeWidth={2.4} /> 已缓存
                        </span>
                      </>
                    ) : null}
                    {formattingLineId === line.id ? (
                      <>
                        <span className="sp-line__dot" />
                        <span className="sp-line__formatting">
                          <LoaderCircle size={10} className="sp-spin" /> 整理中
                        </span>
                      </>
                    ) : null}
                    {hasVoiceOverride ? (
                      <>
                        <span className="sp-line__dot" />
                        <span className="sp-line__provider" title="本句使用独立声音设置">
                          {line.providerId ? line.providerId.toUpperCase() : "CUSTOM"}
                        </span>
                      </>
                    ) : null}
                    {(line.trimStartMs ?? 0) + (line.trimEndMs ?? 0) > 0 ? (
                      <>
                        <span className="sp-line__dot" />
                        <span
                          className="sp-line__trim"
                          title={`已裁掉首尾 ${((line.trimStartMs ?? 0) + (line.trimEndMs ?? 0)) / 1000}s`}
                        >
                          <Scissors size={9} />
                          {(((line.trimStartMs ?? 0) + (line.trimEndMs ?? 0)) / 1000).toFixed(2)}s
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="sp-line__actions">
                  {rendering ? (
                    <span className="sp-line__spinner">
                      <LoaderCircle size={15} className="sp-spin" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="sp-line__play"
                      onClick={(event) => {
                        event.stopPropagation();
                        onPreviewLine(line.id);
                      }}
                      title={previewing ? "停止试听本句" : "试听本句"}
                      aria-label={previewing ? `停止试听第 ${index + 1} 句` : `试听第 ${index + 1} 句`}
                      disabled={!line.text.trim()}
                    >
                      {previewing ? (
                        <Pause size={13} fill="currentColor" strokeWidth={1.5} />
                      ) : (
                        <Play size={13} fill="currentColor" strokeWidth={1.5} />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    className={cn("sp-line__voice", hasVoiceOverride && "is-custom")}
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenLineVoice(line.id);
                    }}
                    title="本句声音与供应商"
                    aria-label={`设置第 ${index + 1} 句的声音与供应商`}
                  >
                    <SlidersHorizontal size={13} />
                    {hasVoiceOverride ? <i /> : null}
                  </button>
                  <RowMenu
                    index={index}
                    count={project.lines.length}
                    hasText={Boolean(line.text.trim())}
                    onMove={(direction) => onMoveLine(line.id, direction)}
                    onOpenVoice={() => onOpenLineVoice(line.id)}
                    onOpenTrim={() => onOpenLineTrim(line.id)}
                    onRegenerate={() => onRegenerateLine(line.id)}
                    onRemove={() => onRemoveLine(line.id)}
                  />
                </div>
              </motion.div>

              {index < project.lines.length - 1 ? (
                <>
                  {line.promptAudio ? (
                    <PromptClip
                      line={line}
                      previewing={previewingPromptId === line.id}
                      onPreview={() => onPreviewPrompt(line.id)}
                      onReplace={() => onPickPrompt(line.id)}
                      onRemove={() => onRemovePrompt(line.id)}
                    />
                  ) : null}
                  <GapControl
                    before={index + 1}
                    after={index + 2}
                    value={line.pauseAfterMs}
                    open={openGapId === line.id}
                    onToggle={() => setOpenGapId(openGapId === line.id ? null : line.id)}
                    onChange={(value) => onUpdateLine(line.id, { pauseAfterMs: value })}
                    onApplyAll={(value) => {
                      onSetAllPauses(value);
                      setOpenGapId(null);
                    }}
                    hasPrompt={Boolean(line.promptAudio)}
                    onPickPrompt={() => onPickPrompt(line.id)}
                  />
                </>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="sp-script__tail">
        <button type="button" className="sp-add-line" onClick={() => onAddAfter(project.lines.at(-1)?.id ?? null)}>
          <Plus size={14} strokeWidth={2} />
          <span>添加一句台词</span>
        </button>
        <span className="sp-script__tail-note">
          结尾留白 {(project.settings.tailMs / 1000).toFixed(1)}s
        </span>
      </div>

      {chipTag ? (
        <SsmlChipDialog
          open
          project={project}
          line={project.lines.find((line) => line.id === chipTag.lineId) ?? null}
          tag={
            project.lines
              .find((line) => line.id === chipTag.lineId)
              ?.ssml?.find((tag) => tag.id === chipTag.tagId) ?? null
          }
          onClose={() => setChipTag(null)}
          onApply={(updated) => {
            const line = project.lines.find((item) => item.id === chipTag.lineId);
            if (!line) return;
            onUpdateLine(line.id, {
              ssml: (line.ssml ?? []).map((tag) =>
                tag.id === updated.id ? updated : tag,
              ),
            });
            setChipTag(null);
          }}
          onDelete={() => {
            const line = project.lines.find((item) => item.id === chipTag.lineId);
            if (!line) return;
            onUpdateLine(line.id, {
              ssml: (line.ssml ?? []).filter((tag) => tag.id !== chipTag.tagId),
            });
            setChipTag(null);
          }}
        />
      ) : null}
    </div>
  );
}
