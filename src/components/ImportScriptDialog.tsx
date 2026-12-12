import {
  AlertTriangle,
  Check,
  ChevronRight,
  ClipboardPaste,
  Copy,
  FileUp,
  Image as ImageIcon,
  ScanText,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  parseScriptImport,
  ScriptImportError,
  VISION_SCRIPT_PROMPT,
  type ParsedScriptImport,
} from "../lib/scriptImport";
import { cn, formatDuration } from "../lib/utils";
import { Button, Dialog, Segmented, Toggle, useToast } from "./ui";

export interface ImportApplyOptions {
  destination: "replace" | "append";
  updateMeta: boolean;
}

interface ImportScriptDialogProps {
  open: boolean;
  onClose: () => void;
  onImport: (parsed: ParsedScriptImport, options: ImportApplyOptions) => void;
}

function estimateDuration(parsed: ParsedScriptImport): number {
  return parsed.lines.reduce((sum, line) => {
    const words = line.text.split(/\s+/).filter(Boolean).length;
    const punctuation = (line.text.match(/[,.;:!?]/g) || []).length;
    return sum + Math.max(900, Math.round((words / 2.55) * 1000 + punctuation * 90)) + line.pauseAfterMs;
  }, 0);
}

export function ImportScriptDialog({ open, onClose, onImport }: ImportScriptDialogProps) {
  const { showToast } = useToast();
  const [raw, setRaw] = useState("");
  const [parsed, setParsed] = useState<ParsedScriptImport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [copied, setCopied] = useState(false);
  const [destination, setDestination] = useState<"replace" | "append">("replace");
  const [updateMeta, setUpdateMeta] = useState(true);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setRaw("");
    setParsed(null);
    setError(null);
    setFileName("");
    setCopied(false);
    setDestination("replace");
    setUpdateMeta(true);
    setDragging(false);
  }, [open]);

  useEffect(() => {
    if (!raw.trim()) {
      setParsed(null);
      setError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        setParsed(parseScriptImport(raw));
        setError(null);
      } catch (parseError) {
        setParsed(null);
        setError(parseError instanceof ScriptImportError ? parseError.message : "JSON 解析失败。");
      }
    }, 240);
    return () => window.clearTimeout(timer);
  }, [raw]);

  useEffect(() => {
    return () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(VISION_SCRIPT_PROMPT);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = VISION_SCRIPT_PROMPT;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    setCopied(true);
    showToast("Prompt 已复制，和听力图片一起发给视觉 AI。", "success");
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 2200);
  };

  const readFile = async (file: File) => {
    if (!/\.json$/i.test(file.name) && file.type !== "application/json") {
      showToast("请选择 .json 文件。", "error");
      return;
    }
    try {
      const text = await file.text();
      setFileName(file.name);
      setRaw(text);
    } catch {
      showToast("读取文件失败。", "error");
    }
  };

  const onFilePicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) await readFile(file);
    event.target.value = "";
  };

  const onDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) await readFile(file);
  };

  const femaleCount = parsed?.lines.filter((line) => line.speaker === "female").length ?? 0;
  const maleCount = parsed?.lines.filter((line) => line.speaker === "male").length ?? 0;
  const narratorCount =
    parsed?.lines.filter((line) => line.speaker === "narrator").length ?? 0;
  const duration = parsed ? estimateDuration(parsed) : 0;

  const confirm = () => {
    if (!parsed) return;
    onImport(parsed, { destination, updateMeta });
  };

  return (
    <Dialog open={open} onClose={onClose} className="sp-import-dialog" labelledBy="import-title">
      <div className="sp-import">
        <header className="sp-import__header">
          <div className="sp-import__heading">
            <span className="sp-eyebrow">FROM IMAGE TO SCRIPT · 视觉 AI 导入</span>
            <h2 id="import-title">导入台词</h2>
            <p>不用手写 JSON。把听力图片和下面的 Prompt 一起交给视觉 AI，再把返回内容贴回来。</p>
          </div>
          <button className="sp-dialog-close" onClick={onClose} aria-label="关闭导入台词">
            <X size={16} />
          </button>
        </header>

        <div className="sp-import__body">
          <section className="sp-import__left">
            <div className="sp-import-step">
              <span className="sp-import-step__number">01</span>
              <div className="sp-import-step__copy">
                <h3>复制 Prompt，和听力图片一起发给视觉 AI</h3>
                <p>ChatGPT、Claude、Gemini、豆包等支持图片的模型都可以。整段复制，不要只复制示例。</p>
              </div>
              <Button
                variant={copied ? "secondary" : "primary"}
                size="sm"
                icon={copied ? Check : ClipboardPaste}
                onClick={() => void copyPrompt()}
              >
                {copied ? "已复制" : "复制 Prompt"}
              </Button>
            </div>

            <div className="sp-prompt-box">
              <div className="sp-prompt-box__bar">
                <span>PROMPT · 结构化提取</span>
                <span>{VISION_SCRIPT_PROMPT.length} 字符</span>
              </div>
              <pre>{VISION_SCRIPT_PROMPT}</pre>
            </div>

            <div className="sp-import-step">
              <span className="sp-import-step__number">02</span>
              <div className="sp-import-step__copy">
                <h3>把 AI 返回的 JSON 贴回来</h3>
                <p>支持直接粘贴、拖入文件或选择 .json；带 Markdown 代码块也能识别。</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon={FileUp}
                onClick={() => fileInput.current?.click()}
              >
                选择 JSON
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(event) => void onFilePicked(event)}
              />
            </div>

            <div
              className={cn("sp-json-drop", dragging && "is-dragging", parsed && "is-valid", error && "is-invalid")}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => void onDrop(event)}
            >
              <textarea
                className="sp-json-input"
                value={raw}
                onChange={(event) => {
                  setRaw(event.target.value);
                  if (fileName) setFileName("");
                }}
                placeholder={`在这里粘贴 AI 返回的 JSON…\n\n例如：\n{\n  "title": "A Place on the Court",\n  "mode": "dialogue",\n  "lines": [\n    { "speaker": "female", "text": "Good morning.", "pauseAfterMs": 650 }\n  ]\n}`}
                spellCheck={false}
                aria-label="AI 返回的 JSON"
              />
              <div className="sp-json-drop__foot">
                <span>
                  {fileName ? (
                    <>
                      <FileUp size={12} /> {fileName}
                    </>
                  ) : parsed ? (
                    <>
                      <Check size={12} /> 已解析 {parsed.lines.length} 句
                    </>
                  ) : raw.trim() ? (
                    "正在解析…"
                  ) : (
                    "支持拖放 .json 文件"
                  )}
                </span>
                {raw ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRaw("");
                      setFileName("");
                    }}
                  >
                    清空
                  </button>
                ) : null}
              </div>
            </div>

            {error ? (
              <div className="sp-import-error">
                <AlertTriangle size={14} />
                <span>{error}</span>
              </div>
            ) : null}
            {parsed?.warnings.length ? (
              <div className="sp-import-warnings">
                <AlertTriangle size={13} />
                <ul>
                  {parsed.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <aside className="sp-import__right">
            <div className="sp-import__right-head">
              <span className="sp-import__right-kicker">PREVIEW · 预览</span>
              <span className={cn("sp-import__status", parsed ? "is-ready" : "")}>
                <i className={`sp-dot ${parsed ? "is-on" : "is-off"}`} />
                {parsed ? "可以导入" : "等待 JSON"}
              </span>
            </div>

            {parsed ? (
              <div className="sp-import-preview">
                <div className="sp-import-preview__title">
                  <h3>{parsed.title || "未命名听力"}</h3>
                  <span>
                    {parsed.unit || parsed.subtitle || "未填写单元"}
                  </span>
                </div>
                <div className="sp-import-preview__stats">
                  <div>
                    <strong>{parsed.lines.length}</strong>
                    <span>句台词</span>
                  </div>
                  <div>
                    <strong>{formatDuration(duration)}</strong>
                    <span>预计时长</span>
                  </div>
                  <div>
                    <strong>{femaleCount} / {maleCount} / {narratorCount}</strong>
                    <span>女 / 男 / 旁白</span>
                  </div>
                </div>
                <div className="sp-import-preview__mode">
                  <span>{parsed.mode === "dialogue" ? "男女对话" : "单人朗读"}</span>
                  <span>{parsed.level || "学段未标注"}</span>
                </div>
                <div className="sp-import-preview__lines">
                  {parsed.lines.slice(0, 5).map((line, index) => (
                    <div key={`${line.text}-${index}`} className="sp-import-preview__line">
                      <span className={cn("sp-import-preview__token", `is-${line.speaker}`)}>
                        {line.speaker === "male" ? "M" : line.speaker === "narrator" ? "N" : "F"}
                      </span>
                      <p>{line.text}</p>
                    </div>
                  ))}
                  {parsed.lines.length > 5 ? (
                    <span className="sp-import-preview__more">
                      <ChevronRight size={12} /> 还有 {parsed.lines.length - 5} 句
                    </span>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="sp-import-preview-empty">
                <span className="sp-import-preview-empty__icon">
                  <ScanText size={21} />
                </span>
                <h3>等一份结构化台词</h3>
                <p>
                  粘贴有效的 JSON 后，这里会显示标题、句数、男女声分布和前几句预览。
                </p>
                <span className="sp-import-preview-empty__hint">
                  <ImageIcon size={12} /> 图片 → Prompt → JSON
                </span>
              </div>
            )}

            <div className="sp-import__options">
              <div className="sp-import__option-head">
                <span>导入方式</span>
                <span>当前工程</span>
              </div>
              <Segmented
                value={destination}
                ariaLabel="导入方式"
                fullWidth
                options={[
                  { value: "replace", label: "替换现有台词" },
                  { value: "append", label: "追加到末尾" },
                ]}
                onChange={setDestination}
              />
              <p className="sp-import__option-note">
                {destination === "replace"
                  ? "替换会清空当前脚本的句子，但保留项目的声音和片头设置。"
                  : "追加会保留当前脚本，把新台词接在最后一句之后。"}
              </p>
              <Toggle
                checked={updateMeta}
                onChange={setUpdateMeta}
                label="同步更新项目信息"
                description="标题、单元、说明与朗读方式"
              />
            </div>

            <div className="sp-import__no-json">
              <Copy size={12} />
              <span>JSON 只包含文本和结构，不包含图片、账号或隐私信息。</span>
            </div>
          </aside>
        </div>

        <footer className="sp-import__footer">
          <span>
            <span className="sp-import__footer-dot" />
            {parsed ? `将导入 ${parsed.lines.length} 句` : "先在左侧完成两步"}
          </span>
          <div>
            <Button variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              icon={ScanText}
              disabled={!parsed}
              onClick={confirm}
            >
              {parsed
                ? `${destination === "replace" ? "导入" : "追加"} ${parsed.lines.length} 句`
                : "导入台词"}
            </Button>
          </div>
        </footer>
      </div>
    </Dialog>
  );
}
