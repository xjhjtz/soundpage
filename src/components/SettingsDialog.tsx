import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  Server,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { AppSettings, ProviderConfig, ProviderInfo } from "../lib/types";
import { cn } from "../lib/utils";
import { ModelPickerDialog } from "./ModelPickerDialog";
import { Button, Dialog, Field } from "./ui";

interface SettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  catalog: ProviderInfo[];
  onClose: () => void;
  onSave: (settings: AppSettings) => Promise<void>;
}

export function SettingsDialog({
  open,
  settings,
  catalog,
  onClose,
  onSave,
}: SettingsDialogProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [selectedId, setSelectedId] = useState(settings.providers[0]?.id ?? "edge");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(settings);
    setSelectedId((current) =>
      settings.providers.some((provider) => provider.id === current)
        ? current
        : (settings.providers[0]?.id ?? "edge"),
    );
    setShowKey(false);
    setSaved(false);
  }, [open, settings]);

  const providerInfo = catalog.find((provider) => provider.id === selectedId);
  const config =
    draft.providers.find((provider) => provider.id === selectedId) ??
    ({
      id: selectedId,
      baseUrl: providerInfo?.defaultBaseUrl ?? "",
      apiKey: "",
      model: providerInfo?.models[0] ?? "",
      asrModel: "",
      enabled: true,
    } satisfies ProviderConfig);

  const updateProvider = (patch: Partial<ProviderConfig>) => {
    setDraft((current) => ({
      ...current,
      providers: current.providers.map((provider) =>
        provider.id === selectedId ? { ...provider, ...patch } : provider,
      ),
    }));
    setSaved(false);
  };

  const configuredCount = draft.providers.filter(
    (provider) => provider.id === "edge" || provider.apiKey.trim(),
  ).length;

  const save = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      setSaved(true);
      window.setTimeout(() => onClose(), 260);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} className="sp-settings-dialog" labelledBy="settings-title">
      <div className="sp-settings">
        <header className="sp-settings__header">
          <div>
            <span className="sp-eyebrow">VOICE ENGINES · 本机配置</span>
            <h2 id="settings-title">语音与接口设置</h2>
          </div>
          <button className="sp-dialog-close" onClick={onClose} aria-label="关闭设置">
            <X size={16} />
          </button>
        </header>

        <div className="sp-settings__body">
          <aside className="sp-settings__nav">
            <div className="sp-settings__nav-head">
              <span>供应商</span>
              <span>
                {configuredCount} / {catalog.length} 就绪
              </span>
            </div>
            {catalog.map((provider) => {
              const item = draft.providers.find((entry) => entry.id === provider.id);
              const ready = provider.id === "edge" || Boolean(item?.apiKey.trim());
              return (
                <button
                  key={provider.id}
                  className={cn("sp-settings__provider", selectedId === provider.id && "is-active")}
                  onClick={() => {
                    setSelectedId(provider.id);
                    setShowKey(false);
                  }}
                >
                  <span className="sp-settings__provider-stamp">{provider.shortName}</span>
                  <span className="sp-settings__provider-name">
                    <strong>{provider.name.replace(/ TTS.*/, "")}</strong>
                    <em>{ready ? "已配置" : "需要密钥"}</em>
                  </span>
                  <i className={`sp-dot ${ready ? "is-on" : "is-off"}`} />
                  {selectedId === provider.id ? (
                    <motion.span
                      layoutId="settings-provider-active"
                      className="sp-settings__provider-bar"
                      transition={{ type: "spring", stiffness: 440, damping: 36 }}
                    />
                  ) : null}
                </button>
              );
            })}
            <div className="sp-settings__local">
              <ShieldCheck size={15} />
              <span>
                项目、密钥与音频
                <br />
                只保存在本机
              </span>
            </div>
          </aside>

          <AnimatePresence mode="wait">
            <motion.section
              key={selectedId}
              className="sp-settings__panel"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
            >
              {providerInfo ? (
                <>
                  <div className="sp-settings__panel-head">
                    <span className="sp-settings__panel-stamp">{providerInfo.shortName}</span>
                    <div>
                      <h3>{providerInfo.name}</h3>
                      <p>{providerInfo.description}</p>
                    </div>
                  </div>

                  {providerInfo.id === "edge" ? (
                    <div className="sp-settings__no-key">
                      <span className="sp-settings__no-key-icon">
                        <Check size={15} />
                      </span>
                      <div>
                        <strong>无需 API Key</strong>
                        <p>
                          Edge TTS 通过微软在线朗读服务合成，直接生成 MP3 后转存为 WAV。
                          若所在网络限制该服务，可改用其他供应商。
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="sp-settings__form">
                      <Field
                        label="API Key"
                        hint="密钥只写入本机应用数据目录，不会上传到任何第三方。"
                      >
                        <div className="sp-secret-input">
                          <KeyRound size={14} />
                          <input
                            type={showKey ? "text" : "password"}
                            value={config.apiKey}
                            placeholder={`输入 ${providerInfo.shortName} API Key`}
                            onChange={(event) => updateProvider({ apiKey: event.target.value })}
                            spellCheck={false}
                            autoComplete="off"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKey((value) => !value)}
                            aria-label={showKey ? "隐藏密钥" : "显示密钥"}
                          >
                            {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      </Field>
                    </div>
                  )}

                  <div className="sp-settings__form">
                    {providerInfo.id !== "edge" ? (
                      <Field
                        label="Base URL"
                        hint="使用自建网关时，请保留供应商要求的路径前缀。"
                      >
                        <div className="sp-url-input">
                          <Server size={14} />
                          <input
                            value={config.baseUrl}
                            placeholder={providerInfo.defaultBaseUrl}
                            onChange={(event) => updateProvider({ baseUrl: event.target.value })}
                            spellCheck={false}
                          />
                          <button
                            type="button"
                            title="恢复默认地址"
                            onClick={() => updateProvider({ baseUrl: providerInfo.defaultBaseUrl })}
                          >
                            <RotateCcw size={13} />
                          </button>
                        </div>
                      </Field>
                    ) : null}

                    <div className="sp-settings__two">
                      <Field label="TTS 模型">
                        <input
                          className="sp-input"
                          list={`settings-models-${providerInfo.id}`}
                          value={config.model}
                          onChange={(event) => updateProvider({ model: event.target.value })}
                          spellCheck={false}
                        />
                        <datalist id={`settings-models-${providerInfo.id}`}>
                          {providerInfo.models.map((model) => (
                            <option key={model} value={model} />
                          ))}
                        </datalist>
                        <button
                          type="button"
                          className="sp-model-picker-trigger"
                          onClick={() => setModelPickerOpen(true)}
                        >
                          从供应商请求模型列表…
                        </button>
                      </Field>
                      <Field
                        label="ASR 模型"
                        optional={providerInfo.supportsAsr ? undefined : "不支持"}
                      >
                        <input
                          className="sp-input"
                          value={config.asrModel}
                          disabled={!providerInfo.supportsAsr}
                          placeholder={providerInfo.supportsAsr ? "录音转写模型" : "该供应商不支持"}
                          onChange={(event) => updateProvider({ asrModel: event.target.value })}
                          spellCheck={false}
                        />
                      </Field>
                    </div>
                  </div>

                  <div className="sp-settings__note">
                    <span>NOTE</span>
                    <p>{providerInfo.note}</p>
                    {providerInfo.id === "qwen" &&
                    config.model.startsWith("qwen-audio-3.") ? (
                      <p className="sp-settings__model-warning">
                        qwen-audio-3.1 系列需要把 Base URL 填成 workspace 专属域名
                        （如 https://YOUR_WORKSPACE_ID.ap-southeast-1.maas.aliyuncs.com），
                        程序会调用 /api/v1/services/audio/tts/SpeechSynthesizer。
                      </p>
                    ) : null}
                  </div>

                  <div className="sp-settings__status-row">
                    <span className={config.apiKey || providerInfo.id === "edge" ? "is-ready" : ""}>
                      <i
                        className={`sp-dot ${
                          config.apiKey || providerInfo.id === "edge" ? "is-on" : "is-off"
                        }`}
                      />
                      {config.apiKey || providerInfo.id === "edge"
                        ? "配置完整，可开始合成"
                        : "填写 API Key 后生效"}
                    </span>
                    <span>{providerInfo.requiresKey ? "API Key" : "免密钥"}</span>
                  </div>
                </>
              ) : null}
            </motion.section>
          </AnimatePresence>
        </div>

        <footer className="sp-settings__footer">
          <span>
            <ShieldCheck size={13} /> 所有请求由本机直接发往所选供应商
          </span>
          <div>
            <Button variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              icon={saved ? Check : undefined}
              loading={saving}
              onClick={save}
            >
              {saved ? "已保存" : "保存设置"}
            </Button>
          </div>
        </footer>
      </div>

      <ModelPickerDialog
        open={modelPickerOpen}
        provider={providerInfo ?? null}
        config={config}
        onClose={() => setModelPickerOpen(false)}
        onSelect={(model) => updateProvider({ model })}
      />
    </Dialog>
  );
}
