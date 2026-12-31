import { motion } from "framer-motion";
import {
  FileAudio,
  FolderOpen,
  LoaderCircle,
  Pause,
  Play,
  Square,
  Volume2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { audioUrl } from "../lib/api";
import type { IntroMusic, Project, RenderProgress, RenderRecord } from "../lib/types";
import {
  estimateLineMs,
  formatBytes,
  formatClock,
  formatClockMs,
} from "../lib/utils";
import { cn } from "../lib/utils";
import { IconButton } from "./ui";

interface TimelineDockProps {
  project: Project;
  latestRender: RenderRecord | null;
  renderProgress: RenderProgress | null;
  rendering: boolean;
  onCancel: () => void;
  onOpenOutput: (path: string) => void;
}

interface Segment {
  id: string;
  kind: "intro" | "line" | "cue" | "gap" | "tail";
  index?: number;
  speaker?: string;
  duration: number;
  label: string;
}

const introLabel = (intro: IntroMusic) => (intro.enabled ? intro.name : "无前奏");

export function TimelineDock({
  project,
  latestRender,
  renderProgress,
  rendering,
  onCancel,
  onOpenOutput,
}: TimelineDockProps) {
  const exportFormat = latestRender?.format ?? project.settings.export?.format ?? "wav";
  const exportChannels = latestRender?.channels ?? project.settings.export?.channels ?? "mono";
  const audioRef = useRef<HTMLAudioElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const src = audioUrl(latestRender?.path);
  const totalMs =
    project.lines.reduce(
      (sum, line, index) =>
        sum +
        estimateLineMs(line) +
        (index === project.lines.length - 1 ? 0 : (line.promptAudio?.durationMs ?? 0)) +
        (index === project.lines.length - 1 ? 0 : line.pauseAfterMs),
      0,
    ) +
    (project.settings.intro.enabled ? project.settings.intro.durationMs : 0) +
    project.settings.tailMs;
  const displayDuration = duration > 0 ? duration * 1000 : latestRender?.durationMs ?? totalMs;
  const playProgress =
    displayDuration > 0 ? Math.min(1, (currentTime * 1000) / displayDuration) : 0;

  // Map generation progress onto the actual script timeline. The backend's
  // percent is a coarse stage counter; using it directly puts the marker at
  // the wrong second when line durations differ.
  const lineStarts = useMemo(() => {
    let cursor = project.settings.intro.enabled ? project.settings.intro.durationMs : 0;
    return project.lines.map((line, index) => {
      const start = cursor;
      cursor +=
        estimateLineMs(line) +
        (index === project.lines.length - 1 ? 0 : (line.promptAudio?.durationMs ?? 0)) +
        (index === project.lines.length - 1 ? 0 : line.pauseAfterMs);
      return start;
    });
  }, [project]);
  const renderPositionMs = (() => {
    if (!renderProgress) return 0;
    if (renderProgress.stage === "done" || renderProgress.stage === "write") return totalMs;
    if (renderProgress.stage === "mix") return totalMs;
    if (renderProgress.lineId) {
      const index = project.lines.findIndex((line) => line.id === renderProgress.lineId);
      if (index >= 0) return lineStarts[index] ?? 0;
    }
    return 0;
  })();
  const renderRatio =
    totalMs > 0 ? Math.max(0, Math.min(1, renderPositionMs / totalMs)) : 0;

  const segments = useMemo<Segment[]>(() => {
    const result: Segment[] = [];
    if (project.settings.intro.enabled) {
      result.push({
        id: "intro",
        kind: "intro",
        duration: project.settings.intro.durationMs,
        label: introLabel(project.settings.intro),
      });
    }
    project.lines.forEach((line, index) => {
      const isLast = index === project.lines.length - 1;
      result.push({
        id: line.id,
        kind: "line",
        index,
        speaker: project.settings.mode === "single" ? "single" : line.speaker,
        duration: estimateLineMs(line),
        label: line.text || "空白台词",
      });
      if (!isLast && line.promptAudio) {
        result.push({
          id: `cue-${line.id}`,
          kind: "cue",
          duration: line.promptAudio.durationMs,
          label: line.promptAudio.name,
        });
      }
      if (!isLast && line.pauseAfterMs > 0) {
        result.push({
          id: `gap-${line.id}`,
          kind: "gap",
          duration: line.pauseAfterMs,
          label: "停顿",
        });
      }
    });
    result.push({
      id: "tail",
      kind: "tail",
      duration: project.settings.tailMs,
      label: "收尾",
    });
    return result;
  }, [project]);

  const segmentOffsets = useMemo(() => {
    let cursor = 0;
    return segments.map((segment) => {
      const start = cursor;
      cursor += segment.duration;
      return { id: segment.id, start, end: cursor };
    });
  }, [segments]);

  useEffect(() => {
    setPlaying(false);
    setScrubbing(false);
    setCurrentTime(0);
    setDuration(0);
  }, [latestRender?.path]);

  useEffect(() => {
    if (!src || !audioRef.current) return;
    audioRef.current.load();
  }, [src]);

  useEffect(() => {
    const stopOther = (event: Event) => {
      const owner = (event as CustomEvent<{ owner?: string }>).detail?.owner;
      if (owner !== "timeline") {
        audioRef.current?.pause();
        setPlaying(false);
      }
    };
    window.addEventListener("soundpage:audio-stop", stopOther);
    return () => window.removeEventListener("soundpage:audio-stop", stopOther);
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !src) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      window.dispatchEvent(
        new CustomEvent("soundpage:audio-stop", { detail: { owner: "timeline" } }),
      );
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const seekToClientX = (clientX: number) => {
    const audio = audioRef.current;
    const track = trackRef.current;
    if (!audio || !track || !src) return;
    const total = audio.duration || displayDuration / 1000;
    if (!Number.isFinite(total) || total <= 0) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const seconds = ratio * total;
    audio.currentTime = Math.min(seconds, Math.max(0, total - 0.001));
    setCurrentTime(audio.currentTime);
  };

  const currentSegmentId =
    segmentOffsets.find(
      (segment) =>
        currentTime * 1000 >= segment.start && currentTime * 1000 < segment.end,
    )?.id ?? null;

  return (
    <section className={cn("sp-timeline", rendering && "is-rendering")}>
      <div className="sp-timeline__head">
        <div className="sp-timeline__title">
          <span className="sp-timeline__kicker">整轨结构</span>
          <div className="sp-timeline__meta">
            <strong>{formatClock(displayDuration)}</strong>
            <span>{project.lines.length} 句</span>
            <span>{project.settings.intro.enabled ? "含前奏" : "无前奏"}</span>
            {project.lines.some((line, index) => index < project.lines.length - 1 && line.promptAudio) ? (
              <span>
                {project.lines.filter((line, index) => index < project.lines.length - 1 && line.promptAudio).length}{" "}
                段提示音
              </span>
            ) : null}
            <span>{exportFormat.toUpperCase()} · 24 kHz</span>
          </div>
        </div>

        {rendering ? (
          <div className="sp-timeline__render-state">
            <span className="sp-timeline__render-label">
              <LoaderCircle size={13} className="sp-spin" />
              {renderProgress?.message ?? "准备合成"}
            </span>
            <span className="sp-timeline__render-percent">
              {formatClockMs(renderPositionMs)}
            </span>
            <span className="sp-timeline__render-count">
              {renderProgress ? `${renderProgress.current} / ${renderProgress.total}` : "—"}
            </span>
            <button type="button" className="sp-timeline__cancel" onClick={onCancel}>
              <Square size={10} fill="currentColor" /> 停止
            </button>
          </div>
        ) : latestRender ? (
          <div className="sp-timeline__render-state is-idle">
            <span className="sp-timeline__ready">
              <span className="sp-dot is-on" /> 最近生成
            </span>
            <span className="sp-timeline__file">{latestRender.filename}</span>
            <IconButton
              icon={FolderOpen}
              label="在文件夹中显示"
              size="sm"
              onClick={() => onOpenOutput(latestRender.path)}
            />
          </div>
        ) : (
          <span className="sp-timeline__hint">生成整轨后可在此试听</span>
        )}
      </div>

      <div className="sp-timeline__player">
        <button
          type="button"
          className="sp-timeline__play"
          onClick={togglePlay}
          disabled={!src}
          aria-label={playing ? "暂停整轨预览" : "播放整轨预览"}
        >
          {playing ? (
            <Pause size={14} fill="currentColor" />
          ) : (
            <Play size={14} fill="currentColor" style={{ marginLeft: 1 }} />
          )}
        </button>
        <div
          ref={trackRef}
          className={cn(
            "sp-timeline__track-wrap",
            src && "is-seekable",
            scrubbing && "is-scrubbing",
          )}
          onPointerDown={(event) => {
            if (!src || event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            setScrubbing(true);
            seekToClientX(event.clientX);
          }}
          onPointerMove={(event) => {
            if (scrubbing) seekToClientX(event.clientX);
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            setScrubbing(false);
          }}
          onPointerCancel={() => setScrubbing(false)}
          role="slider"
          aria-label="整轨播放位置"
          aria-valuemin={0}
          aria-valuemax={Math.round(displayDuration)}
          aria-valuenow={Math.round(currentTime * 1000)}
          tabIndex={src ? 0 : -1}
          onKeyDown={(event) => {
            const audio = audioRef.current;
            if (!audio || !src) return;
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              audio.currentTime = Math.max(
                0,
                Math.min(
                  audio.duration || 0,
                  audio.currentTime + (event.key === "ArrowLeft" ? -1 : 1),
                ),
              );
              setCurrentTime(audio.currentTime);
            }
          }}
        >
          <div className="sp-timeline__track">
            {segments.map((segment) => {
              const width = displayDuration > 0 ? (segment.duration / displayDuration) * 100 : 0;
              const offset = segmentOffsets.find((item) => item.id === segment.id);
              const isGenerating = renderProgress?.lineId === segment.id;
              return (
                <div
                  key={segment.id}
                  className={cn(
                    "sp-segment",
                    `is-${segment.kind}`,
                    segment.speaker && `is-${segment.speaker}`,
                    isGenerating && "is-generating",
                    currentSegmentId === segment.id && src && "is-current",
                  )}
                  style={{ width: `${width}%` }}
                  title={
                    segment.kind === "line"
                      ? `${String((segment.index ?? 0) + 1).padStart(2, "0")} · ${segment.label} · ${formatClockMs(offset?.start ?? 0)}`
                      : `${segment.label} · ${formatClockMs(offset?.start ?? 0)}`
                  }
                >
                  <span className="sp-segment__label">
                    {segment.kind === "intro"
                      ? "前奏"
                      : segment.kind === "cue"
                        ? "提示"
                      : segment.kind === "tail"
                        ? ""
                        : segment.kind === "gap"
                          ? ""
                        : String((segment.index ?? 0) + 1).padStart(2, "0")}
                  </span>
                </div>
              );
            })}
            {src ? (
              <span
                className="sp-timeline__playhead"
                style={{ left: `${playProgress * 100}%` }}
              >
                <span className="sp-timeline__playhead-bubble">
                  {formatClockMs(currentTime * 1000)}
                </span>
              </span>
            ) : null}
            {rendering ? (
              <>
                <motion.span
                  className="sp-timeline__render-fill"
                  animate={{ width: `${renderRatio * 100}%` }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                />
                <span
                  className="sp-timeline__render-head"
                  style={{ left: `${renderRatio * 100}%` }}
                >
                  <span className="sp-timeline__render-bubble">
                    生成 {formatClockMs(renderPositionMs)}
                  </span>
                </span>
              </>
            ) : null}
          </div>
          <div className="sp-timeline__ticks">
            <span>00:00.000</span>
            <span>{formatClockMs(displayDuration / 2)}</span>
            <span>{formatClockMs(displayDuration)}</span>
          </div>
        </div>
        <div className="sp-timeline__side">
          <span className="sp-timeline__time">
            {formatClockMs(currentTime * 1000)} / {formatClockMs(displayDuration)}
          </span>
          <span className="sp-timeline__format">
            <FileAudio size={12} /> {exportFormat.toUpperCase()}
          </span>
          {latestRender ? (
            <span className="sp-timeline__size">{formatBytes(latestRender.sizeBytes)}</span>
          ) : (
            <span className="sp-timeline__size">
              <Volume2 size={12} /> {exportChannels === "stereo" ? "双声道" : "单声道"}
            </span>
          )}
        </div>
      </div>

      {latestRender && src ? (
        <audio
          ref={audioRef}
          src={src}
          style={{ display: "none" }}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onSeeked={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
          onEnded={() => setPlaying(false)}
          onPause={() => setPlaying(false)}
          onPlay={() => setPlaying(true)}
        />
      ) : null}
    </section>
  );
}
