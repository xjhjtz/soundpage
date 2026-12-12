import {
  AudioWaveform,
  Check,
  RefreshCw,
  Scissors,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { audioUrl, autoTrimLine } from "../lib/api";
import type { Project, ScriptLine, TrimInfo } from "../lib/types";
import { cn, estimateLineMs, formatDuration } from "../lib/utils";
import { Button, Dialog } from "./ui";

interface LineTrimDialogProps {
  open: boolean;
  project: Project;
  line: ScriptLine | null;
  onClose: () => void;
  onApply: (patch: Partial<ScriptLine>) => void;
  onRegenerate: () => void;
}

function shortTime(ms: number): string {
  return `${(ms / 1000).toFixed(3)}s`;
}

export function LineTrimDialog({
  open,
  project,
  line,
  onClose,
  onApply,
  onRegenerate,
}: LineTrimDialogProps) {
  const [rawDuration, setRawDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [manual, setManual] = useState(false);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [activeHandle, setActiveHandle] = useState<"start" | "end" | null>(null);
  const waveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !line) return;
    setTrimStart(line.trimStartMs ?? 0);
    setTrimEnd(line.trimEndMs ?? 0);
    setManual(Boolean(line.trimManual));
    setRawDuration(
      line.audio?.rawDurationMs ||
        (line.trimStartMs ?? 0) + (line.trimEndMs ?? 0) + (line.audio?.durationMs ?? 0),
    );
    setPeaks([]);
    setLoadError(null);

    const path = line.audio?.path;
    if (!path) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const response = await fetch(audioUrl(path));
        const bytes = await response.arrayBuffer();
        const context = new AudioContext();
        const buffer = await context.decodeAudioData(bytes.slice(0));
        await context.close();
        if (cancelled) return;
        const channel = buffer.getChannelData(0);
        const buckets = 180;
        const bucketSize = Math.max(1, Math.floor(channel.length / buckets));
        const next: number[] = [];
        for (let bucket = 0; bucket < buckets; bucket += 1) {
          const start = bucket * bucketSize;
          const end = Math.min(channel.length, start + bucketSize);
          let peak = 0;
          for (let index = start; index < end; index += 1) {
            peak = Math.max(peak, Math.abs(channel[index]));
          }
          next.push(peak);
        }
        const ceiling = Math.max(...next, 0.0001);
        setPeaks(next.map((value) => Math.max(0.035, value / ceiling)));
        setRawDuration(Math.round(buffer.duration * 1000));
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [open, line]);

  const effective = Math.max(0, rawDuration - trimStart - trimEnd);
  const expected = line
    ? Math.max(
        600,
        Math.round(estimateLineMs(line) / Math.max(0.5, project.settings.speed)),
      )
    : 600;
  const ratio = expected > 0 ? effective / expected : 1;
  const report =
    effective <= 0
      ? "还没有可分析的音频"
      : ratio > 1.45 && effective - expected > 700
        ? `疑似偏长 ${Math.round((ratio - 1) * 100)}%，可能有额外内容或杂音`
        : ratio < 0.6
          ? `疑似偏短 ${Math.round((1 - ratio) * 100)}%，可能漏读了台词`
          : "时长与台词长度基本匹配";
  const startRatio = rawDuration > 0 ? trimStart / rawDuration : 0;
  const endRatio = rawDuration > 0 ? (rawDuration - trimEnd) / rawDuration : 1;

  const clampStart = (value: number) =>
    Math.max(0, Math.min(value, Math.max(0, rawDuration - trimEnd - 100)));
  const clampEnd = (value: number) =>
    Math.max(0, Math.min(value, Math.max(0, rawDuration - trimStart - 100)));

  const dragTo = (clientX: number) => {
    if (!waveRef.current || !activeHandle || rawDuration <= 0) return;
    const rect = waveRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const position = Math.round(ratio * rawDuration);
    if (activeHandle === "start") {
      setTrimStart(clampStart(position));
    } else {
      setTrimEnd(clampEnd(rawDuration - position));
    }
    setManual(true);
  };

  const resetAuto = async () => {
    if (!line) return;
    setDetecting(true);
    setLoadError(null);
    try {
      const info: TrimInfo = await autoTrimLine(project, line.id);
      setRawDuration(info.rawDurationMs);
      setTrimStart(info.trimStartMs);
      setTrimEnd(info.trimEndMs);
      setManual(false);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      setDetecting(false);
    }
  };

  const apply = () => {
    onApply({
      trimStartMs: Math.round(trimStart),
      trimEndMs: Math.round(trimEnd),
      trimManual: manual,
      audio: line?.audio
        ? {
            ...line.audio,
            rawDurationMs: rawDuration,
            durationMs: Math.max(0, rawDuration - Math.round(trimStart) - Math.round(trimEnd)),
          }
        : line?.audio,
    });
    onClose();
  };

  const bars = useMemo(
    () =>
      peaks.length > 0
        ? peaks
        : Array.from({ length: 180 }, (_, index) =>
            0.16 + 0.1 * Math.abs(Math.sin(index * 1.7)),
          ),
    [peaks],
  );

  if (!line) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      className="sp-trim-dialog"
      labelledBy="trim-title"
    >
      <div className="sp-trim">
        <header className="sp-trim__header">
          <div>
            <span className="sp-eyebrow">EDGE TRIM · 第 {String(project.lines.findIndex((item) => item.id === line.id) + 1).padStart(2, "0")} 句</span>
            <h2 id="trim-title">首尾静音</h2>
            <p>只裁掉句首和句尾的空白，保留句内标点与自然停顿。拖动波形两侧的把手微调。</p>
          </div>
          <button className="sp-dialog-close" onClick={onClose} aria-label="关闭静音裁剪">
            <X size={16} />
          </button>
        </header>

        <div className="sp-trim__body">
          <div className={cn("sp-trim__report", ratio > 1.45 || (ratio > 0 && ratio < 0.6) ? "is-warn" : "")}>
            <span>检测报告</span>
            <strong>{report}</strong>
            <em>
              预计 {formatDuration(expected)} · 保留语音 {formatDuration(effective)}
            </em>
          </div>

          <div className="sp-trim__readouts">
            <div>
              <span>开头裁掉</span>
              <strong>{shortTime(trimStart)}</strong>
            </div>
            <div>
              <span>结尾裁掉</span>
              <strong>{shortTime(trimEnd)}</strong>
            </div>
            <div className="is-effective">
              <span>保留语音</span>
              <strong>{shortTime(effective)}</strong>
            </div>
            <button type="button" className="sp-trim__auto" onClick={() => void resetAuto()} disabled={detecting || !line.audio}>
              {detecting ? <RefreshCw size={12} className="sp-spin" /> : <AudioWaveform size={12} />}
              自动检测
            </button>
          </div>

          <div
            ref={waveRef}
            className={cn("sp-trim__wave", loading && "is-loading")}
            onPointerMove={(event) => dragTo(event.clientX)}
            onPointerUp={() => setActiveHandle(null)}
            onPointerCancel={() => setActiveHandle(null)}
          >
            <div className="sp-trim__bars">
              {bars.map((height, index) => (
                <i key={index} style={{ height: `${height * 100}%` }} />
              ))}
            </div>
            <span className="sp-trim__shade is-start" style={{ width: `${startRatio * 100}%` }} />
            <span
              className="sp-trim__shade is-end"
              style={{ width: `${Math.max(0, 1 - endRatio) * 100}%` }}
            />
            <button
              type="button"
              className={cn("sp-trim__handle is-start", activeHandle === "start" && "is-active")}
              style={{ left: `${startRatio * 100}%` }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                setActiveHandle("start");
              }}
              aria-label="拖动词首裁剪位置"
            >
              <span />
            </button>
            <button
              type="button"
              className={cn("sp-trim__handle is-end", activeHandle === "end" && "is-active")}
              style={{ left: `${endRatio * 100}%` }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                setActiveHandle("end");
              }}
              aria-label="拖动词尾裁剪位置"
            >
              <span />
            </button>
            {loading ? (
              <span className="sp-trim__wave-state">
                <RefreshCw size={13} className="sp-spin" /> 读取波形…
              </span>
            ) : null}
            {!loading && !line.audio ? (
              <span className="sp-trim__wave-state">
                <Scissors size={13} /> 先生成这句音频，再裁剪
              </span>
            ) : null}
          </div>

          <div className="sp-trim__inputs">
            <label>
              <span>开头</span>
              <input
                type="number"
                min={0}
                max={Math.max(0, rawDuration - trimEnd - 100)}
                step={10}
                value={Math.round(trimStart)}
                disabled={!line.audio}
                onChange={(event) => {
                  setTrimStart(clampStart(Number(event.target.value) || 0));
                  setManual(true);
                }}
              />
              <em>ms</em>
            </label>
            <label>
              <span>结尾</span>
              <input
                type="number"
                min={0}
                max={Math.max(0, rawDuration - trimStart - 100)}
                step={10}
                value={Math.round(trimEnd)}
                disabled={!line.audio}
                onChange={(event) => {
                  setTrimEnd(clampEnd(Number(event.target.value) || 0));
                  setManual(true);
                }}
              />
              <em>ms</em>
            </label>
            <span className="sp-trim__mode">
              {manual ? "手动裁剪" : "自动检测值"}
            </span>
          </div>

          {loadError ? <p className="sp-trim__error">{loadError}</p> : null}
          <p className="sp-trim__note">
            保留 40ms 呼吸边界和 8ms 淡入淡出。手动值会用于之后的整轨合成；重新生成音频后会自动切回自动检测。
          </p>
        </div>

        <footer className="sp-trim__footer">
          <Button
            variant="ghost"
            icon={RefreshCw}
            onClick={() => {
              onRegenerate();
              onClose();
            }}
            disabled={!line.text.trim()}
          >
            重新生成本句
          </Button>
          <span className="sp-ssml-dialog__spacer" />
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" icon={Check} onClick={apply} disabled={!line.audio}>
            应用裁剪
          </Button>
        </footer>
      </div>
    </Dialog>
  );
}
