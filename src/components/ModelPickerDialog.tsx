import { Check, Cpu, Filter, LoaderCircle, RefreshCw, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { listProviderModels } from "../lib/api";
import type { ModelList, ProviderConfig, ProviderInfo } from "../lib/types";
import { cn } from "../lib/utils";
import { Button, Dialog } from "./ui";

export type ModelPurpose = "tts" | "asr";

interface ModelPickerDialogProps {
  open: boolean;
  provider: ProviderInfo | null;
  config: ProviderConfig | null;
  purpose?: ModelPurpose;
  onClose: () => void;
  onSelect: (model: string) => void;
}

export function ModelPickerDialog({
  open,
  provider,
  config,
  purpose = "tts",
  onClose,
  onSelect,
}: ModelPickerDialogProps) {
  const [list, setList] = useState<ModelList | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const isAsr = purpose === "asr";
  const kindLabel = isAsr ? "ASR" : "TTS";
  const selectedModel = isAsr ? (config?.asrModel ?? "") : (config?.model ?? "");

  const load = async () => {
    if (!provider || !config) return;
    setLoading(true);
    setList(null);
    try {
      setList(
        await listProviderModels(provider.id, config.baseUrl, config.apiKey, purpose),
      );
    } catch (error) {
      setList({
        providerId: provider.id,
        models: isAsr ? provider.asrModels : provider.models,
        source: "builtin",
        purpose,
        hiddenCount: 0,
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setList(null);
    void load();
  }, [open, provider?.id, config?.baseUrl, config?.apiKey, purpose]);

  const filtered = useMemo(() => {
    const models = list?.models ?? [];
    const needle = query.trim().toLowerCase();
    return needle
      ? models.filter((model) => model.toLowerCase().includes(needle))
      : models;
  }, [list, query]);

  if (!provider || !config) return null;

  const hiddenCount = list?.hiddenCount ?? 0;

  return (
    <Dialog open={open} onClose={onClose} className="sp-model-dialog" labelledBy="model-title">
      <div className="sp-model-picker">
        <header>
          <div>
            <span className="sp-eyebrow">{kindLabel} 模型</span>
            <h2 id="model-title">
              选择 {provider.shortName} {isAsr ? "识别" : "合成"}模型
            </h2>
            <p>
              {isAsr
                ? "从供应商读取 ASR 模型；列表不全时自动补上内置条目。"
                : "从供应商读取 TTS 模型，并补上内置条目，包括 Qwen-Audio-3.1。"}
            </p>
          </div>
          <button className="sp-dialog-close" onClick={onClose} aria-label="关闭模型选择">
            <X size={16} />
          </button>
        </header>

        <div className="sp-model-picker__body">
          <div className="sp-model-picker__search">
            <Search size={13} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`搜索 ${kindLabel} 模型 ID`}
              spellCheck={false}
              aria-label={`搜索 ${kindLabel} 模型 ID`}
            />
            {loading ? <LoaderCircle size={13} className="sp-spin" /> : null}
          </div>

          <div className={cn("sp-model-picker__source", list?.source === "remote" && "is-remote")}>
            <Cpu size={12} />
            {loading
              ? "正在向供应商请求模型…"
              : list?.source === "remote"
                ? "实时列表 + 内置条目"
                : "使用内置模型列表"}
            {!loading ? <span className="sp-model-picker__scope">仅 {kindLabel}</span> : null}
            {list?.models.length ? (
              <em>
                {list.models.length} 个可用
                {list.builtinAdded ? ` · 新增内置 ${list.builtinAdded} 个` : ""}
                {hiddenCount > 0 ? ` · 已隐藏 ${hiddenCount} 个` : ""}
              </em>
            ) : null}
          </div>

          {list?.message ? <p className="sp-model-picker__message">{list.message}</p> : null}
          {!loading && hiddenCount > 0 && list?.source === "remote" ? (
            <p className="sp-model-picker__filter-note">
              <Filter size={11} />
              已隐藏 {hiddenCount} 个非 {kindLabel} 模型。
            </p>
          ) : null}

          <div className="sp-model-picker__list">
            {filtered.map((model) => (
              <button
                type="button"
                key={model}
                className={cn("sp-model-option", selectedModel === model && "is-active")}
                onClick={() => {
                  onSelect(model);
                  onClose();
                }}
              >
                <span className="sp-model-option__id">{model}</span>
                <span className="sp-model-option__kind">{kindLabel}</span>
                {selectedModel === model ? <Check size={14} /> : null}
              </button>
            ))}
            {!loading && filtered.length === 0 ? (
              <span className="sp-model-picker__empty">
                {query.trim()
                  ? `没有匹配的 ${kindLabel} 模型`
                  : `没有可用的 ${kindLabel} 模型`}
              </span>
            ) : null}
          </div>

          {provider.id === "qwen" && !isAsr ? (
            <p className="sp-model-picker__note">
              Qwen-Audio-3.1 系列使用专属 workspace 域名；Base URL 请填
              https://YOUR_WORKSPACE_ID.ap-southeast-1.maas.aliyuncs.com 这类地址，填根地址或
              /api/v1 均可，接口路径会自动补齐。
            </p>
          ) : null}
          {isAsr ? (
            <p className="sp-model-picker__note">
              ASR 模型用于「录音转写」。浏览器预览不会请求供应商。
            </p>
          ) : null}
        </div>

        <footer>
          <Button variant="ghost" icon={RefreshCw} onClick={() => void load()} disabled={loading}>
            刷新列表
          </Button>
          <span className="sp-ssml-dialog__spacer" />
          <Button variant="ghost" onClick={onClose}>
            关闭
          </Button>
        </footer>
      </div>
    </Dialog>
  );
}
