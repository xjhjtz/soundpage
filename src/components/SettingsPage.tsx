import { AnimatePresence, motion } from "framer-motion";
import {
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
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { THEMES } from "../lib/theme";
import type {
  AppSettings,
  ProviderConfig,
  ProviderInfo,
  SettingsSection,
  ThemeId,
  UpdateInfo,
} from "../lib/types";
import { cn } from "../lib/utils";
import { AboutView } from "./AboutView";
import { ModelPickerDialog, type ModelPurpose } from "./ModelPickerDialog";
import { Button, Field } from "./ui";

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
  english: string;
  description: string;
  icon: typeof AudioLines;
}> = [
  {
    id: "providers",
    label: "默认模型",
    english: "MODELS",
    description: "TTS / ASR 供应商、模型与密钥",
    icon: AudioLines,
  },
  {
    id: "appearance",
    label: "主题设置",
    english: "APPEARANCE",
    description: "经典 / 浅色 / 深色外观",
    icon: Palette,
  },
  {
    id: "about",
    label: "关于与更新",
    english: "ABOUT",
    description: "版本、更新与贡献者",
    icon: Info,
  },
];

const paneMotion = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { type: "spring" as const, stiffness: 420, damping: 38, mass: 0.8 },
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
  const [selectedId, setSelectedId] = useState(settings.providers[0]?.id ?? "edge");
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [picker, setPicker] = useState<ModelPurpose | null>(null);

  useEffect(() => {
    setDraft(settings.providers);
  }, [settings.providers]);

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

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings.providers),
    [draft, settings.providers],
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

  const configuredCount = draft.filter(
    (provider) => provider.id === "edge" || provider.apiKey.trim(),
  ).length;

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ ...settings, providers: draft });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch {
      // The app layer already reports the failure via toast.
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

  return (
    <div className="sp-settings-page">
      <header className="sp-settings-page__hero">
        <div className="sp-settings-page__title-block">
          <span className="sp-eyebrow">SETTINGS · 本机偏好</span>
          <h1>设置</h1>
          <p>默认模型、主题与关于更新，现在都收在同一个安静的页面里。</p>
        </div>
        <span className="sp-settings-page__privacy">
          <ShieldCheck size={14} />
          密钥、项目与音频只保存在这台电脑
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
                  <span className="sp-settings-nav__english">{item.english}</span>
                  <strong>{item.label}</strong>
                  <em>{item.description}</em>
                </span>
                <ChevronRight size={14} className="sp-settings-nav__chevron" />
              </button>
            );
          })}
          <div className="sp-settings-nav__spacer" />
          <div className="sp-settings-nav__foot">
            <Sparkles size={13} />
            <span>主题切换使用 View Transition 与弹簧动效；系统开启「减少动态效果」时会自动降级为淡入。</span>
          </div>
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
                    <span className="sp-settings-pane__kicker">DEFAULT MODELS</span>
                    <h2>默认模型</h2>
                    <p>
                      配置 TTS 与 ASR 的供应商、接口地址、密钥和默认模型。每个项目与每一句仍可单独覆盖。
                    </p>
                  </div>
                  <span className="sp-settings-pane__badge">
                    {configuredCount} / {catalog.length} 个供应商就绪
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
                            <em>{ready ? "已配置" : "需要密钥"}</em>
                          </span>
                          <i className={`sp-dot ${ready ? "is-on" : "is-off"}`} />
                        </button>
                      );
                    })}
                    <div className="sp-settings__local">
                      <ShieldCheck size={15} />
                      <span>
                        密钥只写入本机应用数据目录，
                        <br />
                        不会上传到任何第三方。
                      </span>
                    </div>
                  </aside>

                  <div className="sp-provider-detail">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={selectedId}
                        className="sp-provider-panel"
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ type: "spring", stiffness: 460, damping: 40, mass: 0.7 }}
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
                                    onClick={() => setPicker("tts")}
                                  >
                                    <Cpu size={11} /> 从供应商请求 TTS 模型…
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
                                      <Cpu size={11} /> 从供应商请求 ASR 模型…
                                    </button>
                                  ) : null}
                                </Field>
                              </div>
                            </div>

                            <div className="sp-settings__note">
                              <span>NOTE</span>
                              <div>
                                <p>{providerInfo.note}</p>
                                {providerInfo.id === "qwen" &&
                                config.model.startsWith("qwen-audio-3.") ? (
                                  <p className="sp-settings__model-warning">
                                    qwen-audio-3.1 系列需要把 Base URL 填成 workspace 专属域名
                                    （如 https://YOUR_WORKSPACE_ID.ap-southeast-1.maas.aliyuncs.com），
                                    程序会调用 /api/v1/services/audio/tts/SpeechSynthesizer。
                                  </p>
                                ) : null}
                                <p className="sp-settings__filter-hint">
                                  模型列表会识别并只显示 TTS（或 ASR）模型。DeepSeek 的 /models
                                  只返回对话模型，因此会自动回退到内置 TTS 模型「tts」。
                                </p>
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
                                  ? "配置完整，可开始合成"
                                  : "填写 API Key 后生效"}
                              </span>
                              <span>
                                {providerInfo.requiresKey ? "API Key" : "免密钥"} ·{" "}
                                {providerInfo.supportsAsr ? "支持 TTS / ASR" : "仅 TTS"}
                              </span>
                            </div>
                          </>
                        ) : null}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>

                <footer className="sp-settings__footer sp-providers-footer">
                  <span>
                    {dirty ? (
                      <>
                        <i className="sp-dot is-off" /> 有未保存的改动，保存后才会用于新合成与转写
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={13} /> 所有请求由本机直接发往所选供应商
                      </>
                    )}
                  </span>
                  <div>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setDraft(settings.providers);
                        setSaved(false);
                      }}
                      disabled={!dirty || saving}
                    >
                      放弃改动
                    </Button>
                    <Button
                      variant="primary"
                      icon={saved ? Check : undefined}
                      loading={saving}
                      onClick={() => void save()}
                      disabled={!dirty && !saved}
                    >
                      {saved ? "已保存" : "保存模型设置"}
                    </Button>
                  </div>
                </footer>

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
                    <span className="sp-settings-pane__kicker">APPEARANCE</span>
                    <h2>主题设置</h2>
                    <p>
                      经典保留现在的纸页与朱砂；浅色与深色采用 Apple 式材质、层级与克制的强调色。
                      切换即时生效，并跟随这台电脑记住选择。
                    </p>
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
                            {active ? (
                              <motion.span
                                layoutId="theme-active-check"
                                transition={{ type: "spring", stiffness: 620, damping: 34 }}
                              >
                                <Check size={11} strokeWidth={2.6} />
                              </motion.span>
                            ) : null}
                          </span>
                        </span>
                        <span className="sp-theme-card__desc">{theme.description}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="sp-theme-notes">
                  <div>
                    <strong>统一而不千篇一律</strong>
                    <span>
                      按钮、输入框、对话框、时间轴和编辑器共用同一套语义 token，三套主题只是替换材质与色板。
                    </span>
                  </div>
                  <div>
                    <strong>会被记住</strong>
                    <span>主题写入本机设置，并在下次启动的第一帧就应用，不闪回旧配色。</span>
                  </div>
                  <div>
                    <strong>尊重系统偏好</strong>
                    <span>开启「减少动态效果」后，主题切换自动退化为短淡入。</span>
                  </div>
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
