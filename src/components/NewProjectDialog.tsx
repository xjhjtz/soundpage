import { Check, FolderPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  AppSettings,
  ProjectCreateInput,
  ProviderInfo,
  ReadingMode,
} from "../lib/types";
import { cn } from "../lib/utils";
import { Button, Dialog, Field, Segmented, Select } from "./ui";

interface NewProjectDialogProps {
  open: boolean;
  catalog: ProviderInfo[];
  settings: AppSettings;
  onClose: () => void;
  onCreate: (input: ProjectCreateInput) => Promise<void>;
}

const accents = [
  { id: "clay", label: "陶土红" },
  { id: "pine", label: "松针绿" },
  { id: "slate", label: "石板蓝" },
  { id: "amber", label: "琥珀黄" },
];

export function NewProjectDialog({
  open,
  catalog,
  settings,
  onClose,
  onCreate,
}: NewProjectDialogProps) {
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("Listening & Speaking · 新编听力");
  const [level, setLevel] = useState("高中英语");
  const [unit, setUnit] = useState("必修一 · Unit 1");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<ReadingMode>("dialogue");
  const [providerId, setProviderId] = useState("edge");
  const [accent, setAccent] = useState("clay");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setSubtitle("Listening & Speaking · 新编听力");
    setLevel("高中英语");
    setUnit("必修一 · Unit 1");
    setDescription("");
    setMode("dialogue");
    setProviderId("edge");
    setAccent("clay");
    setCreating(false);
  }, [open]);

  const submit = async () => {
    if (!title.trim()) return;
    setCreating(true);
    try {
      await onCreate({
        title: title.trim(),
        subtitle: subtitle.trim(),
        level: level.trim(),
        unit: unit.trim(),
        description: description.trim(),
        accent,
        mode,
        providerId,
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} className="sp-new-dialog" labelledBy="new-project-title">
      <div className="sp-new">
        <header className="sp-new__header">
          <div>
            <span className="sp-eyebrow">NEW PROJECT · 新建工程</span>
            <h2 id="new-project-title">建立一份听力材料</h2>
          </div>
          <button className="sp-dialog-close" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </header>

        <div className="sp-new__body">
          <Field label="项目标题" hint="英文标题更有教材目录感，也会用于默认文件名。">
            <input
              className="sp-input sp-input--title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. A Room with a View"
              autoFocus
              spellCheck={false}
            />
          </Field>

          <div className="sp-new__grid">
            <Field label="层级 / 学段">
              <Select value={level} onChange={(event) => setLevel(event.target.value)}>
                <option>初中英语</option>
                <option>高中英语</option>
                <option>雅思 / 托福</option>
                <option>自定义</option>
              </Select>
            </Field>
            <Field label="教材单元">
              <input
                className="sp-input"
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                placeholder="必修一 · Unit 1"
              />
            </Field>
          </div>

          <Field label="副标题">
            <input
              className="sp-input"
              value={subtitle}
              onChange={(event) => setSubtitle(event.target.value)}
              placeholder="Listening & Speaking · 主题"
            />
          </Field>

          <Field label="项目说明" optional="可留空">
            <textarea
              className="sp-textarea"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="这段材料的使用场景、难度，或听力训练目标。"
              rows={2}
            />
          </Field>

          <div className="sp-new__grid">
            <Field label="朗读方式">
              <Segmented
                value={mode}
                ariaLabel="新建朗读方式"
                fullWidth
                options={[
                  { value: "dialogue", label: "男女对话" },
                  { value: "single", label: "单人朗读" },
                ]}
                onChange={setMode}
              />
            </Field>
            <Field label="语音供应商">
              <Select
                value={providerId}
                onChange={(event) => setProviderId(event.target.value)}
              >
                {catalog.map((provider) => {
                  const configured =
                    provider.id === "edge" ||
                    Boolean(settings.providers.find((p) => p.id === provider.id)?.apiKey);
                  return (
                    <option key={provider.id} value={provider.id}>
                      {provider.shortName} · {provider.name.replace(/ TTS.*/, "")}
                      {configured ? "" : "（未配置）"}
                    </option>
                  );
                })}
              </Select>
            </Field>
          </div>

          <div className="sp-new__accents">
            <span>项目标记</span>
            <div>
              {accents.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={cn("sp-accent-swatch", `is-${item.id}`, accent === item.id && "is-active")}
                  onClick={() => setAccent(item.id)}
                  title={item.label}
                  aria-label={item.label}
                >
                  {accent === item.id ? <Check size={11} strokeWidth={2.4} /> : null}
                </button>
              ))}
            </div>
          </div>
        </div>

        <footer className="sp-new__footer">
          <span>创建后会自动打开脚本编辑器。</span>
          <div>
            <Button variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              icon={FolderPlus}
              loading={creating}
              onClick={submit}
              disabled={!title.trim()}
            >
              创建项目
            </Button>
          </div>
        </footer>
      </div>
    </Dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "确认删除",
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={onCancel} className="sp-confirm-dialog">
      <div className="sp-confirm">
        <span className="sp-confirm__kicker">PLEASE CONFIRM</span>
        <h3>{title}</h3>
        <p>{description}</p>
        <div className="sp-confirm__actions">
          <Button variant="ghost" onClick={onCancel}>
            取消
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
