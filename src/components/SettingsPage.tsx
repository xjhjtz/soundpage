import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronRight,
  Cpu,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Palette,
  RotateCcw,
  Server,
  ShieldCheck,
  Type,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { THEMES } from "../lib/theme";
import { formatTextLocally } from "../lib/textFormat";
import type {
  AppSettings,
  FormattingSettings,
  ProviderConfig,
  ProviderInfo,
  SettingsSection,
  ThemeId,
  UpdateInfo,
} from "../lib/types";
import { cn } from "../lib/utils";
import { AboutView } from "./AboutView";
import { ModelPickerDialog, type ModelPurpose } from "./ModelPickerDialog";
import { Button, Field, Select, Toggle } from "./ui";

interface SettingsPageProps {
  settings: AppSettings;
  catalog: ProviderInfo[];
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  onSave: (settings: AppSettings) => Promise<void>;
  onThemeChange: (theme: ThemeId, origin?: { x: number; y: number }) => void;
  currentVersion: string;
  updateInfo: UpdateInfo | null;
  checkingUpdate: boolean;
  updateError: string | null;
  downloadingUpdate: boolean;
  onCheckUpdate: () => void;
  onDownloadUpdate: () => void;
}

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  description: string;
  icon: typeof AudioLines;
}> = [
  { id: "providers", label: "默认模型", description: "供应商、密钥与模型", icon: AudioLines },
  { id: "formatting", label: "输入整理", description: "大小写、标点与 AI 兜底", icon: Type },
  { id: "appearance", label: "外观主题", description: "经典、浅色与深色", icon: Palette },
  { id: "about", label: "关于与更新", description: "版本与 GitHub", icon: Info },
];

const AI_PROVIDERS: Array<{ id: string; label: string; model: string }> = [
  { id: "deepseek", label: "DeepSeek", model: "deepseek-chat" },
  { id: "qwen", label: "通义 Qwen", model: "qwen-plus" },
  { id: "openai", label: "OpenAI 兼容接口", model: "gpt-4o-mini" },
  { id: "glm", label: "智谱 GLM", model: "glm-4-flash" },
];

const DEFAULT_FORMATTING: FormattingSettings = {
  enabled: false,
  aiFallback: true,
  aiProviderId: "deepseek",
  aiModel: "deepseek-chat",
};

const LOCAL_EXAMPLE = formatTextLocally("i am astudent").text;

const paneMotion = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -5 },
  transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] as const },
};

export function SettingsPage({
  settings,
  catalog,
  section,
  onSectionChange,
  onSave,
  onThemeChange,
  currentVersion,
  updateInfo,
  checkingUpdate,
  updateError,
  downloadingUpdate,
  onCheckUpdate,
  onDownloadUpdate,
}: SettingsPageProps) {
  const [draft, setDraft] = useState<ProviderConfig[]>(settings.providers);
  const [formatting, setFormatting] = useState<FormattingSettings>(
    settings.formatting ?? DEFAULT_FORMATTING,
  );
  const [selectedId, setSelectedId] = useState(settings.providers[0]?.id ?? "edge");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [picker, setPicker] = useState<ModelPurpose | null>(null);

  useEffect(() => {
    setDraft(settings.providers);
  }, [settings.providers]);

  useEffect(() => {
    setFormatting(settings.formatting ?? DEFAULT_FORMATTING);
  }, [settings.formatting]);

  useEffect(() => {
    if (settings.providers.some((provider) => provider.id === selectedId)) return;
    setSelectedId(settings.providers[0]?.id ?? "edge");
  }, [settings.providers, selectedId]);

  const providerInfo = catalog.find((provider) => provider.id === selectedId);
  const config =
    draft.find((provider) => provider.id === selectedId) ??
    ({
      id: selectedId,
      baseUrl: providerInfo?.defaultBaseUrl ?? "",
      apiKey: "",
      model: providerInfo?.models[0] ?? "",
      asrModel: providerInfo?.asrModels?.[0] ?? "",
      enabled: true,
    } satisfies ProviderConfig);

  const providersDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings.providers),
    [draft, settings.providers],
  );
  const formattingDirty = useMemo(
    () =>
      JSON.stringify(formatting) !==
      JSON.stringify(settings.formatting ?? DEFAULT_FORMATTING),
    [formatting, settings.formatting],
  );
  const dirty = providersDirty || formattingDirty;

  const aiProvider = catalog.find((item) => item.id === formatting.aiProviderId);
  const aiProviderConfig = settings.providers.find(
    (item) => item.id === formatting.aiProviderId,
  );

  const updateProvider = (patch: Partial<ProviderConfig>) => {
    setDraft((current) =>
      current.some((provider) => provider.id === selectedId)
        ? current.map((provider) =>
            provider.id === selectedId ? { ...provider, ...patch } : provider,
          )
        : [...current, { ...config, ...patch }],
    );
    setSaved(false);
  };

  const updateFormatting = (patch: Partial<FormattingSettings>) => {
    setFormatting((current) => ({ ...current, ...patch }));
    setSaved(false);
  };

  const configuredCount = draft.filter(
    (provider) => provider.id === "edge" || provider.apiKey.trim(),
  ).length;

  const resetDrafts = () => {
    setDraft(settings.providers);
    setFormatting(settings.formatting ?? DEFAULT_FORMATTING);
    setSaved(false);
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ ...settings, providers: draft, formatting });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch {
      // App reports the failure through a toast.
    } finally {
      setSaving(false);
    }
  };

  const chooseTheme = (theme: ThemeId, event: React.MouseEvent<HTMLButtonElement>) => {
    if (theme === settings.theme) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const touched = event.clientX || event.clientY;
    const origin = touched
      ? { x: event.clientX, y: event.clientY }
      : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    onThemeChange(theme, origin);
  };

  const saveFooter = (
    <footer className={cn("sp-settings__footer", section === "providers" && "sp-providers-footer")}>
      <span>
        {dirty ? (
          <>
            <i className="sp-dot is-off" /> 有未保存的改动
          </>
        ) : (
          "设置保存在本机"
        )}
      </span>
      <div>
        <Button variant="ghost" onClick={resetDrafts} disabled={!dirty || saving}>
          放弃改动
        </Button>
        <Button
          variant="primary"
          icon={saved ? Check : undefined}
          loading={saving}
          onClick={() => void save()}
          disabled={!dirty && !saved}
        >
          {saved ? "已保存" : "保存设置"}
        </Button>
      </div>
    </footer>
  );

  return (
    <div className="sp-settings-page">
      <header className="sp-settings-page__hero">
        <div className="sp-settings-page__title-block">
          <h1>设置</h1>
          <p>模型与密钥、输入整理和外观。</p>
        </div>
        <span className="sp-settings-page__privacy">
          <ShieldCheck size={14} />
          数据保存在本机
        </span>
      </header>

      <div className="sp-settings-page__layout">
        <nav className="sp-settings-nav" role="tablist" aria-label="设置分区" aria-orientation="vertical">
          {SECTIONS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`settings-tab-${item.id}`}
                aria-selected={active}
                aria-controls={`settings-panel-${item.id}`}
                className={cn("sp-settings-nav__item", active && "is-active")}
                onClick={() => onSectionChange(item.id)}
              >
                {active ? (
                  <motion.span
                    layoutId="settings-nav-active"
                    className="sp-settings-nav__thumb"
                    transition={{ type: "spring", stiffness: 520, damping: 40 }}
                  />
                ) : null}
                <span className="sp-settings-nav__icon">
                  <Icon size={17} strokeWidth={1.7} />
                </span>
                <span className="sp-settings-nav__copy">
                  <strong>{item.label}</strong>
                  <em>{item.description}</em>
                </span>
                <ChevronRight size={14} className="sp-settings-nav__chevron" />
              </button>
            );
          })}
        </nav>

        <div className="sp-settings-page__content">
          <AnimatePresence mode="wait" initial={false}>
            {section === "providers" ? (
              <motion.section
                key="providers"
                id="settings-panel-providers"
                role="tabpanel"
                aria-labelledby="settings-tab-providers"
                className="sp-settings-pane sp-providers-pane"
                {...paneMotion}
              >
                <header className="sp-settings-pane__head">
                  <div>
                    <h2>默认模型</h2>
                    <p>配置 TTS、ASR 的供应商、接口、密钥和默认模型。项目和单句仍可单独覆盖。</p>
                  </div>
                  <span className="sp-settings-pane__badge">
                    {configuredCount} / {catalog.length} 已配置
                  </span>
                </header>

                <div className="sp-providers-layout">
                  <aside className="sp-providers-list" role="tablist" aria-label="供应商" aria-orientation="vertical">
                    <div className="sp-providers-list__head">
                      <span>供应商</span>
                      <span>状态</span>
                    </div>
                    {catalog.map((provider) => {
                      const item = draft.find((entry) => entry.id === provider.id);
                      const ready = provider.id === "edge" || Boolean(item?.apiKey.trim());
                      const active = selectedId === provider.id;
                      return (
                        <button
                          key={provider.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          className={cn("sp-settings__provider", active && "is-active")}
                          onClick={() => {
                            setSelectedId(provider.id);
                            setShowKey(false);
                          }}
                        >
                          <span className="sp-settings__provider-stamp">{provider.shortName}</span>
                          <span className="sp-settings__provider-name">
                            <strong>{provider.name.replace(/ TTS.*/, "")}</strong>
                            <em>{ready ? "已配置" : "未配置"}</em>
                          </span>
                          <i className={`sp-dot ${ready ? "is-on" : "is-off"}`} />
                        </button>
                      );
                    })}
                    <div className="sp-settings__local">
                      <ShieldCheck size={15} />
                      <span>密钥仅保存在本机。</span>
                    </div>
                  </aside>

                  <div className="sp-provider-detail">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={selectedId}
                        className="sp-provider-panel"
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -6 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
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
                                  <p>Edge TTS 使用微软在线朗读服务；若当前网络无法连接，可改用其他供应商。</p>
                                </div>
                              </div>
                            ) : (
                              <div className="sp-settings__form">
                                <Field label="API Key">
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
                                  hint="填写控制台给出的地址；程序会补全接口路径。"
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
                                    onClick={() => setPicker("tts")}
                                  >
                                    <Cpu size={12} /> 获取 TTS 模型列表
                                  </button>
                                </Field>
                                <Field
                                  label="ASR 模型"
                                  optional={providerInfo.supportsAsr ? undefined : "不支持"}
                                >
                                  <input
                                    className="sp-input"
                                    list={`settings-asr-models-${providerInfo.id}`}
                                    value={config.asrModel}
                                    disabled={!providerInfo.supportsAsr}
                                    placeholder={
                                      providerInfo.supportsAsr ? "录音转写模型" : "该供应商不支持"
                                    }
                                    onChange={(event) => updateProvider({ asrModel: event.target.value })}
                                    spellCheck={false}
                                  />
                                  <datalist id={`settings-asr-models-${providerInfo.id}`}>
                                    {(providerInfo.asrModels ?? []).map((model) => (
                                      <option key={model} value={model} />
                                    ))}
                                  </datalist>
                                  {providerInfo.supportsAsr ? (
                                    <button
                                      type="button"
                                      className="sp-model-picker-trigger"
                                      onClick={() => setPicker("asr")}
                                    >
                                      <Cpu size={12} /> 获取 ASR 模型列表
                                    </button>
                                  ) : null}
                                </Field>
                              </div>
                            </div>

                            <div className="sp-settings__note">
                              <span>说明</span>
                              <div>
                                <p>{providerInfo.note}</p>
                                {providerInfo.id === "qwen" &&
                                config.model.startsWith("qwen-audio-3.") ? (
                                  <p className="sp-settings__model-warning">
                                    qwen-audio-3.1 需要 workspace 专属域名（例如
                                    https://YOUR_WORKSPACE_ID.ap-southeast-1.maas.aliyuncs.com）。
                                    填根地址或 /api/v1 即可，路径会自动补齐。
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            <div className="sp-settings__status-row">
                              <span className={config.apiKey || providerInfo.id === "edge" ? "is-ready" : ""}>
                                <i
                                  className={`sp-dot ${
                                    config.apiKey || providerInfo.id === "edge" ? "is-on" : "is-off"
                                  }`}
                                />
                                {config.apiKey || providerInfo.id === "edge"
                                  ? "已配置"
                                  : "未配置 API Key"}
                              </span>
                              <span>
                                {providerInfo.requiresKey ? "需要 API Key" : "免密钥"} ·{" "}
                                {providerInfo.supportsAsr ? "TTS 与 ASR" : "仅 TTS"}
                              </span>
                            </div>
                          </>
                        ) : null}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>

                {saveFooter}

                <ModelPickerDialog
                  open={picker !== null}
                  purpose={picker ?? "tts"}
                  provider={providerInfo ?? null}
                  config={providerInfo ? config : null}
                  onClose={() => setPicker(null)}
                  onSelect={(model) =>
                    updateProvider(picker === "asr" ? { asrModel: model } : { model })
                  }
                />
              </motion.section>
            ) : section === "formatting" ? (
              <motion.section
                key="formatting"
                id="settings-panel-formatting"
                role="tabpanel"
                aria-labelledby="settings-tab-formatting"
                className="sp-settings-pane sp-format-pane"
                {...paneMotion}
              >
                <header className="sp-settings-pane__head">
                  <div>
                    <h2>输入整理</h2>
                    <p>离开台词输入框时，自动补齐大小写、标点和词间空格。默认关闭。</p>
                  </div>
                  <span className="sp-settings-pane__badge">
                    {formatting.enabled ? "已开启" : "默认关闭"}
                  </span>
                </header>

                <div className="sp-format-body">
                  <section className={cn("sp-format-card", formatting.enabled && "is-on")}>
                    <Toggle
                      checked={formatting.enabled}
                      onChange={(enabled) => updateFormatting({ enabled })}
                      label="自动整理台词输入"
                      description="只整理输入的文字，不会自动合成音频。含读音 / 停顿标记的句子会跳过。"
                    />
                    <div className="sp-format-example" aria-label="本地整理示例">
                      <span className="sp-format-example__label">本地规则</span>
                      <code>i am astudent</code>
                      <ArrowRight size={14} />
                      <strong>{LOCAL_EXAMPLE}</strong>
                    </div>
                  </section>

                  <section className="sp-format-card">
                    <div className="sp-format-card__head">
                      <div>
                        <h3>AI 兜底</h3>
                        <p>
                          常见拼写和连写由本地规则处理。只有本地词表不认识的单词，才会把这一句发给所选供应商。
                        </p>
                      </div>
                    </div>
                    <Toggle
                      checked={formatting.aiFallback}
                      onChange={(aiFallback) => updateFormatting({ aiFallback })}
                      label="本地处理不了时使用 AI"
                      description="关闭后只使用本地规则。AI 只接收当前这一句，不接收项目内容或密钥。"
                    />
                    <div className={cn("sp-format-ai", (!formatting.aiFallback || !formatting.enabled) && "is-muted")}>
                      <div className="sp-settings__two">
                        <Field label="AI 供应商">
                          <Select
                            value={formatting.aiProviderId}
                            disabled={!formatting.aiFallback}
                            aria-label="AI 兜底供应商"
                            onChange={(event) => {
                              const next = AI_PROVIDERS.find((item) => item.id === event.target.value);
                              if (next) updateFormatting({ aiProviderId: next.id, aiModel: next.model });
                            }}
                          >
                            {AI_PROVIDERS.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.label}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="模型">
                          <input
                            className="sp-input"
                            value={formatting.aiModel}
                            disabled={!formatting.aiFallback}
                            onChange={(event) => updateFormatting({ aiModel: event.target.value })}
                            placeholder="对话模型 ID"
                            spellCheck={false}
                          />
                        </Field>
                      </div>
                      <p className="sp-format-ai__status">
                        {aiProvider && aiProviderConfig?.apiKey.trim() ? (
                          <>
                            <Check size={12} /> 复用「默认模型」中 {aiProvider.name.replace(/ TTS.*/, "")} 的密钥和 Base URL
                          </>
                        ) : (
                          <>
                            <Info size={12} /> {aiProvider?.name.replace(/ TTS.*/, "") ?? "该供应商"} 还没有 API Key；本地整理仍可用，AI 兜底会跳过
                          </>
                        )}
                      </p>
                    </div>
                  </section>
                </div>

                {saveFooter}
              </motion.section>
            ) : section === "appearance" ? (
              <motion.section
                key="appearance"
                id="settings-panel-appearance"
                role="tabpanel"
                aria-labelledby="settings-tab-appearance"
                className="sp-settings-pane sp-theme-pane"
                {...paneMotion}
              >
                <header className="sp-settings-pane__head">
                  <div>
                    <h2>外观主题</h2>
                    <p>经典保留暖纸与朱砂；浅色与深色共用一套蓝色强调和更大的圆角。</p>
                  </div>
                  <span className="sp-settings-pane__badge">
                    当前 · {THEMES.find((theme) => theme.id === settings.theme)?.label ?? "经典"}
                  </span>
                </header>

                <div className="sp-theme-grid" role="radiogroup" aria-label="外观主题">
                  {THEMES.map((theme) => {
                    const active = settings.theme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={cn("sp-theme-card", active && "is-active")}
                        onClick={(event) => chooseTheme(theme.id, event)}
                      >
                        <span className="sp-theme-preview" data-theme={theme.id} aria-hidden>
                          <span className="sp-theme-preview__rail">
                            <i className="sp-theme-preview__mark" />
                            <i className="sp-theme-preview__nav is-active" />
                            <i className="sp-theme-preview__nav" />
                            <i className="sp-theme-preview__nav" />
                          </span>
                          <span className="sp-theme-preview__main">
                            <span className="sp-theme-preview__bar">
                              <i />
                              <i />
                              <b />
                            </span>
                            <span className="sp-theme-preview__title" />
                            <span className="sp-theme-preview__lines">
                              <i />
                              <i />
                              <i />
                            </span>
                            <span className="sp-theme-preview__row">
                              <i />
                              <em />
                            </span>
                            <span className="sp-theme-preview__row is-active">
                              <i />
                              <em />
                            </span>
                          </span>
                        </span>
                        <span className="sp-theme-card__meta">
                          <span className="sp-theme-card__copy">
                            <span className="sp-theme-card__name">
                              <strong>{theme.label}</strong>
                              <em>{theme.english}</em>
                            </span>
                            <span className="sp-theme-card__tagline">{theme.tagline}</span>
                          </span>
                          <span className={cn("sp-theme-card__radio", active && "is-active")}>
                            {active ? <Check size={11} strokeWidth={2.6} /> : null}
                          </span>
                        </span>
                        <span className="sp-theme-card__desc">{theme.description}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.section>
            ) : (
              <motion.section
                key="about"
                id="settings-panel-about"
                role="tabpanel"
                aria-labelledby="settings-tab-about"
                className="sp-settings-pane sp-about-pane"
                {...paneMotion}
              >
                <AboutView
                  embedded
                  currentVersion={currentVersion}
                  updateInfo={updateInfo}
                  checkingUpdate={checkingUpdate}
                  updateError={updateError}
                  downloadingUpdate={downloadingUpdate}
                  onCheckUpdate={onCheckUpdate}
                  onDownloadUpdate={onDownloadUpdate}
                />
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
