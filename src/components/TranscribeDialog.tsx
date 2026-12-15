import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  AudioLines,
  Check,
  Cpu,
  FileAudio,
  FolderOpen,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  chooseRecordingFile,
  fileName,
  isDesktop,
  transcribeRecording,
} from "../lib/api";
import type {
  AppSettings,
  Project,
  ProviderConfig,
  ProviderInfo,
} from "../lib/types";
import { cn } from "../lib/utils";
import { ModelPickerDialog } from "./ModelPickerDialog";
import { Button, Dialog, Field, useToast } from "./ui";

type Destination = "append" | "after" | "replace";

interface TranscribeDialogProps {
  open: boolean;
  project: Project;
  settings: AppSettings;
  catalog: ProviderInfo[];
  activeLineId: string | null;
  onClose: () => void;
  onApply: (sentences: string[], destination: Destination) => void;
  onOpenSettings: () => void;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

const DESTINATIONS: Array<{
  id: Destination;
  label: string;
  description: string;
}> = [
  {
    id: "append",
    label: "追加到末尾",
    description: "保留现有台词，把识别出的句子接在最后。",
  },
  {
    id: "after",
    label: "插入到当前句后",
    description: "写在选中的那一句之后，其余顺序不变。",
  },
  {
    id: "replace",
    label: "替换全部台词",
    description: "清空现有台词，只保留这次转写结果。",
  },
];

function defaultAsrProvider(
  project: Project,
  settings: AppSettings,
  catalog: ProviderInfo[],
): string {
  const candidates = catalog.filter((provider) => provider.supportsAsr);
  const isConfigured = (id: string) =>
    Boolean(settings.providers.find((item) => item.id === id)?.apiKey.trim());
  const current = candidates.find((item) => item.id === project.settings.providerId);
  if (current && isConfigured(current.id)) return current.id;
  return (
    candidates.find((item) => isConfigured(item.id))?.id ??
    current?.id ??
    candidates[0]?.id ??
    ""
  );
}

export function TranscribeDialog({
  open,
  project,
  settings,
  catalog,
  activeLineId,
  onClose,
  onApply,
  onOpenSettings,
}: TranscribeDialogProps) {
  const { showToast } = useToast();
  const asrProviders = useMemo(
    () => catalog.filter((provider) => provider.supportsAsr),
    [catalog],
  );
  const [providerId, setProviderId] = useState("");
  const [model, setModel] = useState("");
  const [filePath, setFilePath] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [destination, setDestination] = useState<Destination>("append");
  const [pickerOpen, setPickerOpen] = useState(false);
  const runSeq = useRef(0);

  useEffect(() => {
    if (!open) return;
    runSeq.current += 1;
    const nextProvider = defaultAsrProvider(project, settings, catalog);
    setProviderId(nextProvider);
    const config = settings.providers.find((item) => item.id === nextProvider);
    const info = catalog.find((item) => item.id === nextProvider);
    setModel(config?.asrModel?.trim() || info?.asrModels?.[0] || "");
    setFilePath("");
    setText("");
    setError(null);
    setBusy(false);
    setDestination("append");
    setPickerOpen(false);
    // Only reset when the dialog is opened again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const provider = asrProviders.find((item) => item.id === providerId) ?? null;
  const providerConfig = settings.providers.find((item) => item.id === providerId) ?? null;
  const configured = Boolean(providerConfig?.apiKey.trim());
  const anyConfigured = asrProviders.some(
    (item) => Boolean(settings.providers.find((entry) => entry.id === item.id)?.apiKey.trim()),
  );

  const sentences = useMemo(() => splitSentences(text), [text]);
  const wordCount = useMemo(
    () => text.trim().split(/\s+/).filter(Boolean).length,
    [text],
  );
  const activeLineIndex = activeLineId
    ? project.lines.findIndex((line) => line.id === activeLineId)
    : -1;

  const pickProvider = (id: string) => {
    if (busy || id === providerId) return;
    setProviderId(id);
    const config = settings.providers.find((item) => item.id === id);
    const info = catalog.find((item) => item.id === id);
    setModel(config?.asrModel?.trim() || info?.asrModels?.[0] || "");
    setError(null);
  };

  const chooseFile = async () => {
    try {
      const selected = await chooseRecordingFile();
      if (selected) {
        setFilePath(selected);
        setError(null);
      } else if (!isDesktop) {
        showToast("录音转写需要在桌面端使用。", "default");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const run = async () => {
    if (busy) return;
    if (!filePath) {
      setError("请先选择一段录音文件。");
      return;
    }
    if (!configured) {
      setError(`请先在设置里为 ${provider?.shortName ?? "所选供应商"} 填入 API Key。`);
      return;
    }
    const seq = ++runSeq.current;
    setBusy(true);
    setError(null);
    setText("");
    try {
      const result = await transcribeRecording(providerId, filePath, model.trim() || null);
      if (seq !== runSeq.current) return;
      const clean = result.text.trim();
      if (!clean) {
        setError("录音里没有识别到英语内容，可以换一段更清晰的录音再试。");
        return;
      }
      setText(clean);
      showToast(`转写完成，识别出 ${splitSentences(clean).length} 句。`, "success");
    } catch (caught) {
      if (seq !== runSeq.current) return;
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      if (seq === runSeq.current) setBusy(false);
    }
  };

  const apply = () => {
    if (!sentences.length) return;
    onApply(sentences, destination);
    onClose();
  };

  const pickerConfig: ProviderConfig | null = provider && providerConfig
    ? { ...providerConfig, asrModel: model }
    : null;

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      className="sp-transcribe-dialog"
      labelledBy="transcribe-title"
    >
      <div className="sp-transcribe">
        <header className="sp-transcribe__header">
          <div>
            <span className="sp-eyebrow">TRANSCRIBE · 录音转写</span>
            <h2 id="transcribe-title">把录音变成台词</h2>
            <p>
              选择一段已有的英语录音，用 Qwen、MiMo 或 OpenAI 的 ASR 模型识别成句子；
              校对文字与标点后，再写入当前脚本。
            </p>
          </div>
          <button
            type="button"
            className="sp-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label="关闭录音转写"
          >
            <X size={16} />
          </button>
        </header>

        <div className="sp-transcribe__body">
          {!anyConfigured ? (
            <div className="sp-transcribe-callout is-warn">
              <AlertTriangle size={15} />
              <div>
                <strong>还没有可用的 ASR 供应商</strong>
                <span>Qwen、MiMo 与 OpenAI 支持录音转写。先在设置里配置密钥并保存。</span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
              >
                配置默认模型
              </Button>
            </div>
          ) : null}

          <section className="sp-transcribe-step">
            <header className="sp-transcribe-step__head">
              <span className="sp-transcribe-step__num">01</span>
              <div>
                <h3>选择录音</h3>
                <p>MP3 / WAV / FLAC / OGG / M4A / AAC / WebM，推荐清晰的英文录音。</p>
              </div>
            </header>
            <div className={cn("sp-transcribe-file", filePath && "has-file")}>
              <span className="sp-transcribe-file__icon">
                <FileAudio size={18} />
              </span>
              <span className="sp-transcribe-file__copy">
                <strong>{filePath ? fileName(filePath) : "还没有选择录音"}</strong>
                <em>
                  {filePath
                    ? filePath
                    : "从本机挑选一段已经录好的英语材料，或先保存到本机再选择。"}
                </em>
              </span>
              <Button variant="secondary" icon={FolderOpen} onClick={() => void chooseFile()} disabled={busy}>
                {filePath ? "更换文件" : "选择文件"}
              </Button>
            </div>
          </section>

          <section className="sp-transcribe-step">
            <header className="sp-transcribe-step__head">
              <span className="sp-transcribe-step__num">02</span>
              <div>
                <h3>识别引擎</h3>
                <p>识别与 TTS 合成互不影响：这里可以单独选择 ASR 供应商和模型。</p>
              </div>
            </header>
            <div className="sp-transcribe-providers" role="radiogroup" aria-label="ASR 供应商">
              {asrProviders.map((item) => {
                const itemConfig = settings.providers.find((entry) => entry.id === item.id);
                const ready = Boolean(itemConfig?.apiKey.trim());
                const active = item.id === providerId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={cn("sp-transcribe-provider", active && "is-active")}
                    onClick={() => pickProvider(item.id)}
                    disabled={busy}
                  >
                    <span className="sp-settings__provider-stamp">{item.shortName}</span>
                    <span className="sp-transcribe-provider__copy">
                      <strong>{item.name.replace(/ TTS.*/, "")}</strong>
                      <em>
                        <i className={`sp-dot ${ready ? "is-on" : "is-off"}`} />
                        {ready ? "已配置" : "需要密钥"}
                      </em>
                    </span>
                    {active ? (
                      <motion.span
                        layoutId="transcribe-provider-check"
                        className="sp-transcribe-provider__check"
                        transition={{ type: "spring", stiffness: 560, damping: 34 }}
                      >
                        <Check size={11} strokeWidth={2.6} />
                      </motion.span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="sp-transcribe-model-row">
              <Field label="ASR 模型">
                <div className="sp-transcribe-model">
                  <input
                    className="sp-input"
                    list="transcribe-asr-models"
                    value={model}
                    onChange={(event) => setModel(event.target.value)}
                    placeholder="例如 qwen3-asr-flash"
                    spellCheck={false}
                    disabled={busy || !provider}
                  />
                  <datalist id="transcribe-asr-models">
                    {(provider?.asrModels ?? []).map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                  <button
                    type="button"
                    className="sp-model-picker-trigger"
                    onClick={() => setPickerOpen(true)}
                    disabled={busy || !provider || !configured}
                  >
                    <Cpu size={11} /> 从供应商请求 ASR 模型…
                  </button>
                </div>
              </Field>
              <div className="sp-transcribe-run">
                {!configured && provider ? (
                  <p className="sp-transcribe-run__hint">
                    {provider.shortName} 还没有 API Key。
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSettings();
                      }}
                    >
                      去设置
                    </button>
                  </p>
                ) : (
                  <p className="sp-transcribe-run__hint">
                    <ShieldCheck size={12} /> 本机直接请求所选供应商
                  </p>
                )}
                <Button
                  variant="primary"
                  size="lg"
                  icon={busy ? LoaderCircle : AudioLines}
                  loading={busy}
                  onClick={() => void run()}
                  disabled={!filePath || !configured || busy}
                >
                  {busy ? "正在识别录音…" : text ? "重新转写" : "开始转写"}
                </Button>
              </div>
            </div>
          </section>

          <section className="sp-transcribe-step">
            <header className="sp-transcribe-step__head">
              <span className="sp-transcribe-step__num">03</span>
              <div>
                <h3>校对与写入</h3>
                <p>可以直接修改识别结果；写入时会按英文句末标点与换行切分成句。</p>
              </div>
            </header>

            <AnimatePresence initial={false}>
              {error ? (
                <motion.div
                  className="sp-transcribe-error"
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: "auto" }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                >
                  <AlertTriangle size={14} />
                  <span>{error}</span>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <div className="sp-transcribe-text-wrap">
              <textarea
                className="sp-textarea sp-transcribe-text"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={
                  busy
                    ? "正在识别录音，请稍候…"
                    : "识别结果会显示在这里。它会保留原句顺序，也可以在这里直接修改。"
                }
                rows={6}
                spellCheck={false}
                disabled={busy}
                aria-label="转写结果"
              />
              {busy ? (
                <span className="sp-transcribe-text__busy">
                  <LoaderCircle size={14} className="sp-spin" /> 正在转写，请稍候…
                </span>
              ) : null}
            </div>
            <div className="sp-transcribe-result-meta">
              <span>
                {text.trim()
                  ? `${sentences.length} 句 · ${wordCount} 个词`
                  : "还没有转写结果"}
              </span>
              <span>写入后每一句都可以继续编辑、试听与调整停顿</span>
            </div>

            <div className="sp-transcribe-destinations" role="radiogroup" aria-label="写入位置">
              {DESTINATIONS.map((option) => {
                const active = destination === option.id;
                const disabled =
                  option.id === "after" && activeLineIndex < 0;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={cn(
                      "sp-transcribe-destination",
                      active && "is-active",
                      option.id === "replace" && "is-replace",
                    )}
                    onClick={() => setDestination(option.id)}
                    disabled={disabled || busy}
                  >
                    <span className="sp-transcribe-destination__mark">
                      {active ? <motion.span layoutId="transcribe-destination-dot" /> : null}
                    </span>
                    <span>
                      <strong>{option.label}</strong>
                      <em>
                        {option.id === "after" && activeLineIndex >= 0
                          ? `将在第 ${activeLineIndex + 1} 句之后写入。`
                          : option.description}
                      </em>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <footer className="sp-transcribe__footer">
          <span>
            <Sparkles size={12} />
            识别结果只写入当前项目，不会自动合成音频。
          </span>
          <div>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              取消
            </Button>
            <Button
              variant="primary"
              icon={Check}
              onClick={apply}
              disabled={!sentences.length || busy}
            >
              {sentences.length ? `写入 ${sentences.length} 句台词` : "写入台词"}
            </Button>
          </div>
        </footer>
      </div>

      <ModelPickerDialog
        open={pickerOpen}
        purpose="asr"
        provider={provider}
        config={pickerConfig}
        onClose={() => setPickerOpen(false)}
        onSelect={(selected) => setModel(selected)}
      />
    </Dialog>
  );
}
