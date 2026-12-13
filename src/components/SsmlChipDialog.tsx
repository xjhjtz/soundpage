import { Bold, BookOpen, Gauge, Languages, Repeat, Timer, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Project, ScriptLine, SsmlTag } from "../lib/types";
import { Button, Dialog, Field, Select } from "./ui";

interface SsmlChipDialogProps {
  open: boolean;
  project: Project;
  line: ScriptLine | null;
  tag: SsmlTag | null;
  onClose: () => void;
  onApply: (tag: SsmlTag) => void;
  onDelete: () => void;
}

const icons = {
  break: Timer,
  prosody: Gauge,
  emphasis: Bold,
  sayAs: BookOpen,
  sub: Repeat,
  phoneme: Languages,
};

function selectedText(line: ScriptLine, tag: SsmlTag) {
  return Array.from(line.text).slice(tag.start, tag.end).join("");
}

export function SsmlChipDialog({
  open,
  project,
  line,
  tag,
  onClose,
  onApply,
  onDelete,
}: SsmlChipDialogProps) {
  const [value, setValue] = useState("");
  const [value2, setValue2] = useState("0");

  useEffect(() => {
    if (!tag) return;
    setValue(tag.value);
    setValue2(tag.kind === "phoneme" ? tag.value2 || "" : tag.value2 || "0");
  }, [tag]);

  if (!line || !tag) return null;
  const Icon = icons[tag.kind];
  const providerId = line.providerId || project.settings.providerId;
  const edge = providerId === "edge";
  const snippet = selectedText(line, tag);

  const apply = () => {
    onApply({
      ...tag,
      value: value.trim(),
      value2:
        tag.kind === "phoneme"
          ? value2.trim()
          : tag.kind === "prosody"
            ? value2.trim() || "0"
            : tag.value2 || "0",
    });
  };

  return (
    <Dialog open={open} onClose={onClose} className="sp-ssml-dialog" labelledBy="ssml-chip-title">
      <div className="sp-ssml-dialog__inner">
        <header>
          <div>
            <span className="sp-eyebrow">VISUAL SSML · 小方块</span>
            <h2 id="ssml-chip-title">
              <Icon size={16} /> 编辑{tag.kind === "break" ? "停顿" : "语音块"}
            </h2>
          </div>
          <button className="sp-dialog-close" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </header>

        <div className="sp-ssml-dialog__body">
          {tag.kind !== "break" && snippet ? (
            <blockquote className="sp-ssml-dialog__quote">{snippet}</blockquote>
          ) : null}

          {tag.kind === "break" ? (
            <>
              <Field label="停顿时长" hint="这条停顿会插在当前光标位置；Edge 用 SSML，其他供应商用本地静音。">
                <div className="sp-ssml-presets">
                  {[200, 400, 700, 1000].map((ms) => (
                    <button
                      type="button"
                      key={ms}
                      className={value === String(ms) ? "is-active" : ""}
                      onClick={() => setValue(String(ms))}
                    >
                      {ms} ms
                    </button>
                  ))}
                </div>
                <input
                  className="sp-input"
                  type="number"
                  min={40}
                  max={10000}
                  step={50}
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                />
              </Field>
            </>
          ) : tag.kind === "prosody" ? (
            <div className="sp-ssml-dialog__grid">
              <Field label="语速倍率" hint="1.00 为原速">
                <input
                  className="sp-input"
                  type="number"
                  min={0.5}
                  max={2}
                  step={0.05}
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                />
              </Field>
              <Field label="音高（半音）" hint="-12 到 +12">
                <input
                  className="sp-input"
                  type="number"
                  min={-12}
                  max={12}
                  step={1}
                  value={value2}
                  onChange={(event) => setValue2(event.target.value)}
                />
              </Field>
            </div>
          ) : tag.kind === "emphasis" ? (
            <Field label="强调程度">
              <Select value={value} onChange={(event) => setValue(event.target.value)}>
                <option value="strong">强强调</option>
                <option value="moderate">中等强调</option>
                <option value="reduced">弱化</option>
              </Select>
            </Field>
          ) : tag.kind === "sayAs" ? (
            <Field label="读法" hint="例如把 2026 读成日期，而不是逐字读。">
              <Select value={value} onChange={(event) => setValue(event.target.value)}>
                <option value="date">日期</option>
                <option value="time">时间</option>
                <option value="telephone">电话号码</option>
                <option value="characters">逐字符</option>
                <option value="cardinal">基数</option>
                <option value="ordinal">序数</option>
                <option value="fraction">分数</option>
              </Select>
            </Field>
          ) : tag.kind === "phoneme" ? (
            <div className="sp-ssml-dialog__grid">
              <Field label="音标体系" hint="Qwen 支持 CMU 音标或拼音">
                <Select value={value} onChange={(event) => setValue(event.target.value)}>
                  <option value="cmu">CMU 音标</option>
                  <option value="py">拼音</option>
                </Select>
              </Field>
              <Field label="音素 / 拼音" hint="音节与选中文字对应">
                <input
                  className="sp-input"
                  value={value2}
                  placeholder={value === "py" ? "qū yuán" : "CH UW Y W EH N"}
                  onChange={(event) => setValue2(event.target.value)}
                />
              </Field>
            </div>
          ) : (
            <Field label="实际读法" hint="显示文本保留，送进 TTS 的会是这里的替换文本。">
              <input
                className="sp-input"
                value={value}
                placeholder="例如：World Wide Web"
                onChange={(event) => setValue(event.target.value)}
              />
            </Field>
          )}

          <p className={`sp-ssml-dialog__support ${edge ? "is-edge" : ""}`}>
            {tag.kind === "phoneme"
              ? "读音块只对 Qwen-Audio-3.1 生效：会发送 enable_ssml=true 和 <phoneme>。Edge 与其他供应商会忽略，保留原文字。"
              : edge
                ? "停顿、替换与整句语速/音高会本地生效；Edge 在线接口不接受强调/读法标签，这两类会降级为纯文本。"
                : "当前供应商不支持完整 SSML：停顿和替换会本地生效；整句语速/音高会映射到请求，强调与读法降级为纯文本。"}
          </p>
        </div>

        <footer>
          <Button variant="ghost" icon={Trash2} onClick={onDelete}>
            删除方块
          </Button>
          <span className="sp-ssml-dialog__spacer" />
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" onClick={apply}>
            保存
          </Button>
        </footer>
      </div>
    </Dialog>
  );
}

