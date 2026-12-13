import { Check, Cpu, LoaderCircle, RefreshCw, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { listProviderModels } from "../lib/api";
import type { ModelList, ProviderConfig, ProviderInfo } from "../lib/types";
import { cn } from "../lib/utils";
import { Button, Dialog } from "./ui";

interface ModelPickerDialogProps {
  open: boolean;
  provider: ProviderInfo | null;
  config: ProviderConfig | null;
  onClose: () => void;
  onSelect: (model: string) => void;
}

export function ModelPickerDialog({
  open,
  provider,
  config,
  onClose,
  onSelect,
}: ModelPickerDialogProps) {
  const [list, setList] = useState<ModelList | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");

  const load = async () => {
    if (!provider || !config) return;
    setLoading(true);
    setList(null);
    try {
      setList(
        await listProviderModels(provider.id, config.baseUrl, config.apiKey),
      );
    } catch (error) {
      setList({
        providerId: provider.id,
        models: provider.models,
        source: "builtin",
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
  }, [open, provider?.id, config?.baseUrl, config?.apiKey]);

  const filtered = useMemo(() => {
    const models = list?.models ?? [];
    const needle = query.trim().toLowerCase();
    return needle
      ? models.filter((model) => model.toLowerCase().includes(needle))
      : models;
  }, [list, query]);

  if (!provider || !config) return null;

  return (
    <Dialog open={open} onClose={onClose} className="sp-model-dialog" labelledBy="model-title">
      <div className="sp-model-picker">
        <header>
          <div>
            <span className="sp-eyebrow">MODEL PICKER · 实时请求</span>
            <h2 id="model-title">选择 {provider.shortName} 模型</h2>
            <p>会直接向供应商的模型列表端点请求；失败时回退内置列表。</p>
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
              placeholder="搜索模型 ID"
              spellCheck={false}
            />
            {loading ? <LoaderCircle size={13} className="sp-spin" /> : null}
          </div>

          <div className={cn("sp-model-picker__source", list?.source === "remote" && "is-remote")}>
            <Cpu size={12} />
            {loading
              ? "正在向供应商请求模型…"
              : list?.source === "remote"
                ? "来自供应商实时返回"
                : "使用内置模型列表"}
            {list?.models.length ? <em>{list.models.length} 个模型</em> : null}
          </div>

          {list?.message ? <p className="sp-model-picker__message">{list.message}</p> : null}

          <div className="sp-model-picker__list">
            {filtered.map((model) => (
              <button
                type="button"
                key={model}
                className={cn("sp-model-option", config.model === model && "is-active")}
                onClick={() => {
                  onSelect(model);
                  onClose();
                }}
              >
                <span className="sp-model-option__id">{model}</span>
                {config.model === model ? <Check size={14} /> : null}
              </button>
            ))}
            {!loading && filtered.length === 0 ? (
              <span className="sp-model-picker__empty">没有匹配的模型</span>
            ) : null}
          </div>

          <p className="sp-model-picker__note">
            Qwen-Audio-3.1 系列使用专属 workspace 域名；Base URL 请填
            https://YOUR_WORKSPACE_ID.ap-southeast-1.maas.aliyuncs.com 这类地址，程序会拼上
            /api/v1/services/audio/tts/SpeechSynthesizer。
          </p>
        </div>

        <footer>
          <Button variant="ghost" icon={RefreshCw} onClick={() => void load()} disabled={loading}>
            重新请求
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
