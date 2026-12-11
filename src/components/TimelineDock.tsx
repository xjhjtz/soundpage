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
  kind: "intro" | "line" | "tail";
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
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const src = audioUrl(latestRender?.path);
  const totalMs =
    project.lines.reduce(
      (sum, line, index) =>
        sum +
        estimateLineMs(line) +
        (index === project.lines.length - 1 ? 0 : line.pauseAfterMs),
      0,
    ) +
    (project.settings.intro.enabled ? project.settings.intro.durationMs : 0) +
    project.settings.tailMs;
  const displayDuration = duration > 0 ? duration * 1000 : latestRender?.durationMs ?? totalMs;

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
      result.push({
        id: line.id,
        kind: "line",
        index,
        speaker: project.settings.mode === "single" ? "single" : line.speaker,
        duration:
          estimateLineMs(line) +
          (index === project.lines.length - 1 ? 0 : line.pauseAfterMs),
        label: line.text || "空白台词",
      });
    });
    result.push({
      id: "tail",
      kind: "tail",
      duration: project.settings.tailMs,
      label: "收尾",
    });
    return result;
  }, [project]);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [latestRender?.path]);

  useEffect(() => {
    if (!src || !audioRef.current) return;
    audioRef.current.load();
  }, [src]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !src) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const progress =
    renderProgress?.stage === "done"
      ? 1
      : renderProgress
        ? Math.max(0, Math.min(1, renderProgress.percent / 100))
        : 0;
  const playProgress = displayDuration > 0 ? (currentTime * 1000) / displayDuration : 0;

  return (
    <section className={cn("sp-timeline", rendering && "is-rendering")}>
      <div className="sp-timeline__head">
        <div className="sp-timeline__title">
          <span className="sp-timeline__kicker">FULL TRACK · 整轨结构</span>
          <div className="sp-timeline__meta">
            <strong>{formatClock(displayDuration)}</strong>
            <span>{project.lines.length} 句</span>
            <span>{project.settings.intro.enabled ? "含前奏" : "无前奏"}</span>
            <span>WAV · 24 kHz</span>
          </div>
        </div>

        {rendering ? (
          <div className="sp-timeline__render-state">
            <span className="sp-timeline__render-label">
              <LoaderCircle size={13} className="sp-spin" />
              {renderProgress?.message ?? "准备合成"}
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
        <div className="sp-timeline__track-wrap">
          <div className="sp-timeline__track">
            {segments.map((segment) => {
              const width = Math.max(5, (segment.duration / displayDuration) * 100);
              return (
                <div
                  key={segment.id}
                  className={cn(
                    "sp-segment",
                    `is-${segment.kind}`,
                    segment.speaker && `is-${segment.speaker}`,
                  )}
                  style={{ width: `${width}%` }}
                  title={
                    segment.kind === "line"
                      ? `${String((segment.index ?? 0) + 1).padStart(2, "0")} · ${segment.label}`
                      : segment.label
                  }
                >
                  <span className="sp-segment__label">
                    {segment.kind === "intro"
                      ? "前奏"
                      : segment.kind === "tail"
                        ? ""
                        : String((segment.index ?? 0) + 1).padStart(2, "0")}
                  </span>
                </div>
              );
            })}
            {src ? (
              <span
                className="sp-timeline__playhead"
                style={{ left: `${Math.min(100, playProgress * 100)}%` }}
              />
            ) : null}
            {rendering ? (
              <motion.span
                className="sp-timeline__render-fill"
                animate={{ width: `${progress * 100}%` }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              />
            ) : null}
          </div>
          <div className="sp-timeline__ticks">
            <span>00:00</span>
            <span>{formatClock(displayDuration / 2)}</span>
            <span>{formatClock(displayDuration)}</span>
          </div>
        </div>
        <div className="sp-timeline__side">
          <span className="sp-timeline__time">
            {formatClock(currentTime * 1000)} / {formatClock(displayDuration)}
          </span>
          <span className="sp-timeline__format">
            <FileAudio size={12} /> WAV
          </span>
          {latestRender ? (
            <span className="sp-timeline__size">{formatBytes(latestRender.sizeBytes)}</span>
          ) : (
            <span className="sp-timeline__size">
              <Volume2 size={12} /> 单声道
            </span>
          )}
        </div>
      </div>

      {latestRender ? (
        <audio
          ref={audioRef}
          src={src}
          style={{ display: "none" }}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
          onEnded={() => setPlaying(false)}
          onPause={() => setPlaying(false)}
          onPlay={() => setPlaying(true)}
        />
      ) : null}
    </section>
  );
}
