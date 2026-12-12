import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  GripVertical,
  LoaderCircle,
  MoreHorizontal,
  Play,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Timer,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Project, ScriptLine, Speaker } from "../lib/types";
import { cn, estimateLineMs, formatDuration } from "../lib/utils";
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
  onPreviewIntro: () => void;
  onEditIntro: () => void;
  onSetAllPauses: (ms: number) => void;
}

function secondsLabel(ms: number) {
  const seconds = ms / 1000;
  return `${seconds.toFixed(seconds % 1 === 0 ? 1 : 2)}s`;
}

function resizeTextarea(node: HTMLTextAreaElement) {
  node.style.height = "0px";
  node.style.height = `${Math.max(node.scrollHeight, 30)}px`;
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
  onRegenerate,
  onRemove,
}: {
  index: number;
  count: number;
  hasText: boolean;
  onMove: (direction: -1 | 1) => void;
  onOpenVoice: () => void;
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
}: {
  before: number;
  after: number;
  value: number;
  open: boolean;
  onToggle: () => void;
  onChange: (value: number) => void;
  onApplyAll: (value: number) => void;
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
  onPreviewIntro,
  onEditIntro,
  onSetAllPauses,
}: ScriptEditorProps) {
  const [openGapId, setOpenGapId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const textareaRefs = useRef(new Map<string, HTMLTextAreaElement>());

  useEffect(() => {
    if (!activeLineId) return;
    const line = project.lines.find((item) => item.id === activeLineId);
    const node = textareaRefs.current.get(activeLineId);
    if (line && node && line.text.length === 0) {
      node.focus();
    }
  }, [activeLineId, project.lines]);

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
          <span className="sp-intro-clip__kicker">COLD OPEN · 听力前音乐</span>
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
                onClick={() => onActivateLine(line.id)}
                layout="position"
                transition={{ duration: 0.18 }}
                onDragOver={(event) => {
                  if (!draggingId || draggingId === line.id) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  if (dragOverId !== line.id) setDragOverId(line.id);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                    setDragOverId(null);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const source = draggingId ?? event.dataTransfer.getData("text/plain");
                  if (source && source !== line.id) onReorderLine(source, line.id);
                  setDraggingId(null);
                  setDragOverId(null);
                }}
              >
                <div className="sp-line__index">
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <span
                    className="sp-line__drag"
                    draggable
                    title="拖动调整句子顺序"
                    aria-label={`拖动第 ${index + 1} 句排序`}
                    onDragStart={(event) => {
                      event.stopPropagation();
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", line.id);
                      setDraggingId(line.id);
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverId(null);
                    }}
                  >
                    <GripVertical size={12} />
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
                    {hasVoiceOverride ? (
                      <>
                        <span className="sp-line__dot" />
                        <span className="sp-line__provider" title="本句使用独立声音设置">
                          {line.providerId ? line.providerId.toUpperCase() : "CUSTOM"}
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
                      title="试听本句"
                      aria-label={`试听第 ${index + 1} 句`}
                      disabled={!line.text.trim()}
                    >
                      {previewing ? (
                        <LoaderCircle size={14} className="sp-spin" />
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
                    onRegenerate={() => onRegenerateLine(line.id)}
                    onRemove={() => onRemoveLine(line.id)}
                  />
                </div>
              </motion.div>

              {index < project.lines.length - 1 ? (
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
                />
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
    </div>
  );
}
