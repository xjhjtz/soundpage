import { motion } from "framer-motion";
import { useEffect } from "react";
import {
  ArrowUpRight,
  Check,
  FileAudio,
  FolderOpen,
  KeyRound,
  Music2,
  Play,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Upload,
  Users,
  UserRound,
} from "lucide-react";
import type {
  AudioMetadata,
  AppSettings,
  ExportChannels,
  ExportFormat,
  ExportSettings,
  IntroMusic,
  Project,
  ProjectSettings,
  ProviderInfo,
} from "../lib/types";
import { chooseExportDirectory, isDesktop } from "../lib/api";
import { cn, formatBytes, formatDuration, voicesForModel } from "../lib/utils";
import { Waveform } from "./Waveform";
import { Button, Field, IconButton, Segmented, Select, Slider, Toggle, useToast } from "./ui";

const musicPresets: Array<{ id: string; name: string; detail: string; duration: number }> = [
  { id: "dawn", name: "晨光序曲", detail: "钢琴 · 舒展", duration: 8000 },
  { id: "drift", name: "纸页微风", detail: "氛围 · 轻盈", duration: 7000 },
  { id: "hush", name: "静场提示", detail: "钟声 · 克制", duration: 4500 },
];

const defaultExportSettings: ExportSettings = {
  directory: "",
  format: "wav",
  channels: "mono",
  metadata: { title: "", artist: "", album: "", comment: "" },
};

const formatSummary: Record<ExportFormat, { detail: string; hint: string }> = {
  wav: {
    detail: "无损 PCM 16-bit",
    hint: "无损、通用，适合继续剪辑或导入其他软件。24 kHz / 16-bit PCM。",
  },
  flac: {
    detail: "无损压缩",
    hint: "无损压缩，体积约为 WAV 的一半；24 kHz / 16-bit FLAC。",
  },
  mp3: {
    detail: "128 kbps",
    hint: "有损压缩，分发最方便；24 kHz / 16-bit 输入，128 kbps CBR。",
  },
};

interface InspectorProps {
  project: Project;
  catalog: ProviderInfo[];
  settings: AppSettings;
  rendering: boolean;
  onUpdateSettings: (patch: Partial<ProjectSettings>) => void;
  onUpdateIntro: (patch: Partial<IntroMusic>) => void;
  onOpenGlobalSettings: () => void;
  onSetAllPauses: (ms: number) => void;
  onPreviewIntro: (source: string) => void;
  onUploadIntro: () => void;
  onRender: () => void;
  onOpenOutput: (path: string) => void;
}

function Section({
  label,
  title,
  action,
  children,
}: {
  label: string;
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="sp-inspector__section">
      <div className="sp-inspector__section-head">
        <div>
          <span className="sp-inspector__kicker">{label}</span>
          {title ? <h3>{title}</h3> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Inspector({
  project,
  catalog,
  settings,
  rendering,
  onUpdateSettings,
  onUpdateIntro,
  onOpenGlobalSettings,
  onSetAllPauses,
  onPreviewIntro,
  onUploadIntro,
  onRender,
  onOpenOutput,
}: InspectorProps) {
  const provider = catalog.find((item) => item.id === project.settings.providerId) ?? catalog[0];
  const providerConfig = settings.providers.find((item) => item.id === provider.id);
  const configured = provider.id === "edge" || Boolean(providerConfig?.apiKey.trim());
  const mode = project.settings.mode;
  const voices = voicesForModel(provider, project.settings.model);

  useEffect(() => {
    const current = project.settings.voices;
    const combined = [...voices.female, ...voices.male];
    const pick = (list: { id: string }[], value: string) =>
      list.some((voice) => voice.id === value) ? value : (list[0]?.id ?? value);
    const next = {
      female: pick(voices.female, current.female),
      male: pick(voices.male, current.male),
      single: pick(combined, current.single),
      narrator: pick(combined, current.narrator),
    };
    if (
      next.female !== current.female ||
      next.male !== current.male ||
      next.single !== current.single ||
      next.narrator !== current.narrator
    ) {
      onUpdateSettings({ voices: next });
    }
  }, [provider.id, project.settings.model, project.settings.voices, onUpdateSettings]);

  const femaleVoice =
    voices.female.find((voice) => voice.id === project.settings.voices.female) ??
    voices.female[0];
  const maleVoice =
    voices.male.find((voice) => voice.id === project.settings.voices.male) ??
    voices.male[0];
  const singleVoice =
    [...voices.female, ...voices.male].find(
      (voice) => voice.id === project.settings.voices.single,
    ) ?? voices.female[0];
  const narratorVoice =
    [...voices.female, ...voices.male].find(
      (voice) => voice.id === project.settings.voices.narrator,
    ) ?? singleVoice;
  const selectedVoice = mode === "single" ? singleVoice : femaleVoice;

  const chooseProvider = (id: string) => {
    const next = catalog.find((item) => item.id === id);
    if (!next) return;
    const firstModel = next.models[0] ?? "";
    const nextVoices = voicesForModel(next, firstModel);
    onUpdateSettings({
      providerId: next.id,
      model: firstModel,
      voices: {
        female: nextVoices.female[0]?.id ?? "",
        male: nextVoices.male[0]?.id ?? "",
        single: nextVoices.female[0]?.id ?? nextVoices.male[0]?.id ?? "",
        narrator: nextVoices.female[0]?.id ?? nextVoices.male[0]?.id ?? "",
      },
    });
  };

  const pickPreset = (preset: (typeof musicPresets)[number]) => {
    onUpdateIntro({
      enabled: true,
      source: preset.id,
      name: preset.name,
      path: "",
      durationMs: preset.duration,
    });
    onPreviewIntro(preset.id);
  };

  const latestRender = project.renders[0];
  const { showToast } = useToast();
  const exportSettings = project.settings.export ?? defaultExportSettings;
  const metadata = exportSettings.metadata ?? defaultExportSettings.metadata;
  const formatInfo = formatSummary[exportSettings.format] ?? formatSummary.wav;

  const updateExport = (patch: Partial<ExportSettings>) => {
    onUpdateSettings({ export: { ...exportSettings, ...patch } });
  };

  const updateMetadata = (patch: Partial<AudioMetadata>) => {
    updateExport({ metadata: { ...metadata, ...patch } });
  };

  const pickExportDirectory = async () => {
    try {
      const chosen = await chooseExportDirectory(exportSettings.directory);
      if (chosen) {
        updateExport({ directory: chosen });
        showToast("导出位置已更新，生成整轨时会直接写入这个文件夹。", "success");
      } else if (!isDesktop) {
        showToast("浏览器预览无法选择文件夹，请在桌面端使用。", "default");
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), "error");
    }
  };

  return (
    <aside className="sp-inspector">
      <div className="sp-inspector__scroll">
        <div className="sp-inspector__top">
          <div>
            <span className="sp-inspector__eyebrow">SETTINGS · 本工程</span>
            <h2>声音与成品</h2>
          </div>
          <IconButton
            icon={Settings2}
            label="打开设置"
            onClick={onOpenGlobalSettings}
          />
        </div>

        <Section
          label="01 / 朗读方式"
          action={
            <span className="sp-inspector__section-badge">
              {mode === "dialogue" ? "双人" : "单人"}
            </span>
          }
        >
          <Segmented
            value={mode}
            ariaLabel="朗读方式"
            fullWidth
            options={[
              { value: "dialogue", label: "男女对话", icon: Users },
              { value: "single", label: "单人朗读", icon: UserRound },
            ]}
            onChange={(value) => onUpdateSettings({ mode: value })}
          />
          <p className="sp-inspector__note">
            {mode === "dialogue"
              ? "按句切换男声 / 女声，适合教材对话与角色朗读。"
              : "全部句子使用同一音色，适合短文、独白与说明文。"}
          </p>
        </Section>

        <Section
          label="02 / 语音引擎"
          action={
            <button className="sp-text-link" onClick={onOpenGlobalSettings}>
              <KeyRound size={12} /> 接口
            </button>
          }
        >
          <div className="sp-provider-card">
            <span className="sp-provider-card__stamp">{provider.shortName}</span>
            <div className="sp-provider-card__copy">
              <strong>{provider.name}</strong>
              <span>
                <i className={`sp-dot ${configured ? "is-on" : "is-off"}`} />
                {configured ? "已就绪" : "未配置 API Key"}
              </span>
            </div>
            <IconButton
              icon={Settings2}
              label={`打开设置 · 配置 ${provider.name}`}
              size="sm"
              onClick={onOpenGlobalSettings}
            />
          </div>
          <div className="sp-provider-fields">
            <Field label="供应商" htmlFor="provider-select">
              <Select
                id="provider-select"
                value={provider.id}
                onChange={(event) => chooseProvider(event.target.value)}
              >
                {catalog.map((item) => {
                  const itemConfig = settings.providers.find((entry) => entry.id === item.id);
                  const ready = item.id === "edge" || Boolean(itemConfig?.apiKey.trim());
                  return (
                    <option key={item.id} value={item.id}>
                      {item.shortName} · {item.name.replace(/ TTS.*/, "")}
                      {ready ? "" : "（未配置）"}
                    </option>
                  );
                })}
              </Select>
            </Field>
            <Field label="模型" htmlFor="model-input">
              <input
                id="model-input"
                className="sp-input"
                list={`models-${provider.id}`}
                value={project.settings.model}
                onChange={(event) => {
                  const nextModel = event.target.value;
                  const nextVoices = voicesForModel(provider, nextModel);
                  const combined = [...nextVoices.female, ...nextVoices.male];
                  const pick = (list: { id: string }[], value: string) =>
                    list.some((voice) => voice.id === value)
                      ? value
                      : (list[0]?.id ?? value);
                  onUpdateSettings({
                    model: nextModel,
                    voices: {
                      female: pick(nextVoices.female, project.settings.voices.female),
                      male: pick(nextVoices.male, project.settings.voices.male),
                      single: pick(combined, project.settings.voices.single),
                      narrator: pick(combined, project.settings.voices.narrator),
                    },
                  });
                }}
                spellCheck={false}
              />
              <datalist id={`models-${provider.id}`}>
                {provider.models.map((model) => (
                  <option key={model} value={model} />
                ))}
              </datalist>
            </Field>
          </div>
          {!configured ? (
            <button className="sp-inspector-warning" onClick={onOpenGlobalSettings}>
              <KeyRound size={14} />
              <span>
                <strong>{provider.name} 需要 API Key</strong>
                点击配置后才可合成；密钥只保存在本机。
              </span>
              <ArrowUpRight size={13} />
            </button>
          ) : null}
        </Section>

        <Section
          label="03 / 音色"
          action={<span className="sp-inspector__section-badge">{selectedVoice?.locale ?? "EN"}</span>}
        >
          {mode === "dialogue" ? (
            <>
            <div className="sp-voice-pair">
              <div className="sp-voice-card is-female">
                <div className="sp-voice-card__head">
                  <span className="sp-voice-card__token">F</span>
                  <span>
                    <strong>女声</strong>
                    <em>{femaleVoice?.locale ?? "—"}</em>
                  </span>
                  <span className="sp-voice-card__meta">FEMALE</span>
                </div>
                <Select
                  value={project.settings.voices.female}
                  onChange={(event) =>
                    onUpdateSettings({
                      voices: { ...project.settings.voices, female: event.target.value },
                    })
                  }
                  aria-label="女声音色"
                >
                  {voices.female.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="sp-voice-card is-male">
                <div className="sp-voice-card__head">
                  <span className="sp-voice-card__token">M</span>
                  <span>
                    <strong>男声</strong>
                    <em>{maleVoice?.locale ?? "—"}</em>
                  </span>
                  <span className="sp-voice-card__meta">MALE</span>
                </div>
                <Select
                  value={project.settings.voices.male}
                  onChange={(event) =>
                    onUpdateSettings({
                      voices: { ...project.settings.voices, male: event.target.value },
                    })
                  }
                  aria-label="男声音色"
                >
                  {voices.male.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="sp-voice-card is-narrator is-wide">
              <div className="sp-voice-card__head">
                <span className="sp-voice-card__token">N</span>
                <span>
                  <strong>旁白 / 考试指令</strong>
                  <em>{narratorVoice?.locale ?? "—"} · 放在音乐后或题与题之间</em>
                </span>
                <span className="sp-voice-card__meta">NARRATOR</span>
              </div>
              <Select
                value={project.settings.voices.narrator}
                onChange={(event) =>
                  onUpdateSettings({
                    voices: { ...project.settings.voices, narrator: event.target.value },
                  })
                }
                aria-label="旁白音色"
              >
                {[...voices.female, ...voices.male].map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </Select>
            </div>
            </>
          ) : (
            <div className="sp-voice-card is-single">
              <div className="sp-voice-card__head">
                <span className="sp-voice-card__token">N</span>
                <span>
                  <strong>旁白音色</strong>
                  <em>{singleVoice?.locale ?? "—"}</em>
                </span>
                <span className="sp-voice-card__meta">NARRATOR</span>
              </div>
              <Select
                value={project.settings.voices.single}
                onChange={(event) =>
                  onUpdateSettings({
                    voices: { ...project.settings.voices, single: event.target.value },
                  })
                }
                aria-label="旁白音色"
              >
                {[...voices.female, ...voices.male].map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <p className="sp-inspector__note">
            {provider.id === "deepseek"
              ? "DeepSeek TTS 不支持语速、音调参数，相关滑杆仅对其他供应商生效。"
              : "语速与音调会写入逐句缓存键，修改后下次合成会重新取音。"}
          </p>
          <Slider
            label="语速"
            display={`${project.settings.speed.toFixed(2)}×`}
            min={0.7}
            max={1.35}
            step={0.05}
            value={project.settings.speed}
            onChange={(value) => onUpdateSettings({ speed: value })}
          />
          <Slider
            label="音调"
            display={`${project.settings.pitch > 0 ? "+" : ""}${project.settings.pitch.toFixed(1)} st`}
            min={-4}
            max={4}
            step={0.5}
            value={project.settings.pitch}
            onChange={(value) => onUpdateSettings({ pitch: value })}
          />
        </Section>

        <Section
          label="04 / 节奏"
          action={
            <button
              type="button"
              className="sp-text-link"
              onClick={() => onSetAllPauses(project.settings.defaultPauseMs)}
            >
              应用到全部
            </button>
          }
        >
          <div className="sp-pace-row">
            <div>
              <span className="sp-pace-row__label">默认句间停顿</span>
              <p>用于新句子与“应用到全部”</p>
            </div>
            <div className="sp-number-control">
              <input
                type="number"
                min={0}
                max={4}
                step={0.05}
                value={(project.settings.defaultPauseMs / 1000).toFixed(2)}
                onChange={(event) =>
                  onUpdateSettings({
                    defaultPauseMs: Math.round(Number(event.target.value) * 1000),
                  })
                }
                aria-label="默认句间停顿秒数"
              />
              <span>s</span>
            </div>
          </div>
          <div className="sp-pace-presets">
            {[0.3, 0.5, 0.8, 1.2, 1.8].map((value) => (
              <button
                key={value}
                type="button"
                className={Math.abs(project.settings.defaultPauseMs / 1000 - value) < 0.001 ? "is-active" : ""}
                onClick={() => {
                  onUpdateSettings({ defaultPauseMs: value * 1000 });
                  onSetAllPauses(value * 1000);
                }}
              >
                {value.toFixed(1)}s
              </button>
            ))}
          </div>
          <div className="sp-tail-row">
            <span>结尾留白</span>
            <div className="sp-number-control is-compact">
              <input
                type="number"
                min={0}
                max={8}
                step={0.1}
                value={(project.settings.tailMs / 1000).toFixed(1)}
                onChange={(event) =>
                  onUpdateSettings({ tailMs: Math.round(Number(event.target.value) * 1000) })
                }
                aria-label="结尾留白秒数"
              />
              <span>s</span>
            </div>
          </div>
        </Section>

        <Section
          label="05 / 听力前音乐"
          action={
            <Toggle
              checked={project.settings.intro.enabled}
              onChange={(enabled) => onUpdateIntro({ enabled })}
              label=""
            />
          }
        >
          <div className="sp-music-grid">
            {musicPresets.map((preset) => {
              const active = project.settings.intro.source === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={cn("sp-music-card", active && "is-active")}
                  onClick={() => pickPreset(preset)}
                >
                  <span className="sp-music-card__wave">
                    <Waveform seed={preset.id} bars={11} />
                  </span>
                  <strong>{preset.name}</strong>
                  <span>{preset.detail}</span>
                  {active ? (
                    <motion.span layoutId="music-active" className="sp-music-card__check">
                      <Check size={10} strokeWidth={2.4} />
                    </motion.span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className={cn("sp-music-custom", project.settings.intro.source === "custom" && "is-active")}>
            <div className="sp-music-custom__copy">
              <Music2 size={14} />
              <span>
                <strong>{project.settings.intro.source === "custom" ? project.settings.intro.name : "自定义前奏"}</strong>
                <em>
                  {project.settings.intro.source === "custom"
                    ? formatDuration(project.settings.intro.durationMs)
                    : "MP3 / WAV / FLAC"}
                </em>
              </span>
            </div>
            <div className="sp-music-custom__actions">
              {project.settings.intro.source === "custom" ? (
                <IconButton
                  icon={Play}
                  label="试听自定义前奏"
                  size="sm"
                  onClick={() => onPreviewIntro("custom")}
                />
              ) : null}
              <Button size="sm" variant="quiet" icon={Upload} onClick={onUploadIntro}>
                {project.settings.intro.source === "custom" ? "替换" : "导入"}
              </Button>
            </div>
          </div>

          {project.settings.intro.enabled ? (
            <>
              <Slider
                label="音乐音量"
                display={`${project.settings.intro.gainDb.toFixed(0)} dB`}
                min={-30}
                max={-4}
                step={1}
                value={project.settings.intro.gainDb}
                onChange={(gainDb) => onUpdateIntro({ gainDb })}
              />
              <div className="sp-two-col">
                <Field label="前奏时长" optional="秒">
                  <input
                    className="sp-input"
                    type="number"
                    min={3}
                    max={15}
                    step={0.5}
                    value={(project.settings.intro.durationMs / 1000).toFixed(1)}
                    onChange={(event) =>
                      onUpdateIntro({
                        durationMs: Math.round(Number(event.target.value) * 1000),
                      })
                    }
                  />
                </Field>
                <Field label="淡出" optional="秒">
                  <input
                    className="sp-input"
                    type="number"
                    min={0}
                    max={6}
                    step={0.1}
                    value={(project.settings.intro.fadeOutMs / 1000).toFixed(1)}
                    onChange={(event) =>
                      onUpdateIntro({
                        fadeOutMs: Math.round(Number(event.target.value) * 1000),
                      })
                    }
                  />
                </Field>
              </div>
            </>
          ) : null}
        </Section>

        <Section label="06 / 成品" action={<FileAudio size={14} className="sp-muted-icon" />}>
          <Field label="文件名" htmlFor="filename-input">
            <div className="sp-file-input">
              <input
                id="filename-input"
                className="sp-input"
                value={project.settings.filename}
                onChange={(event) =>
                  onUpdateSettings({
                    filename: event.target.value
                      .replace(/[\\/:*?"<>|]/g, "-")
                      .replace(/\s+/g, "-"),
                  })
                }
                spellCheck={false}
              />
              <span>.{exportSettings.format}</span>
            </div>
          </Field>

          <div className="sp-export-block">
            <span className="sp-export-block__label">音频格式</span>
            <Segmented
              value={exportSettings.format}
              ariaLabel="导出格式"
              fullWidth
              options={[
                { value: "wav", label: "WAV" },
                { value: "flac", label: "FLAC" },
                { value: "mp3", label: "MP3" },
              ]}
              onChange={(format) => updateExport({ format: format as ExportFormat })}
            />
            <p className="sp-export-hint">{formatInfo.hint}</p>
          </div>

          <div className="sp-export-block">
            <span className="sp-export-block__label">声道</span>
            <Segmented
              value={exportSettings.channels}
              ariaLabel="导出声道"
              fullWidth
              options={[
                { value: "mono", label: "单声道" },
                { value: "stereo", label: "双声道" },
              ]}
              onChange={(channels) => updateExport({ channels: channels as ExportChannels })}
            />
            <p className="sp-export-hint">
              {exportSettings.channels === "stereo"
                ? "左右声道写入相同内容（由单声道整轨展开），适合要求双声道的播放设备。"
                : "单声道 24 kHz，适合听力播放、剪辑与继续加工。"}
            </p>
          </div>

          <div className="sp-export-location">
            <div className="sp-export-location__head">
              <span className="sp-export-block__label">导出位置</span>
              {exportSettings.directory ? (
                <button
                  type="button"
                  className="sp-text-link"
                  onClick={() => updateExport({ directory: "" })}
                >
                  <RotateCcw size={11} /> 恢复默认
                </button>
              ) : (
                <span className="sp-export-location__auto">应用默认位置</span>
              )}
            </div>
            <div className="sp-export-location__row">
              <input
                className="sp-input"
                readOnly
                value={exportSettings.directory || "由声页管理的默认导出文件夹"}
                title={exportSettings.directory || "由声页管理的默认导出文件夹"}
                aria-label="导出文件夹"
              />
              <Button size="sm" variant="secondary" icon={FolderOpen} onClick={() => void pickExportDirectory()}>
                选择…
              </Button>
            </div>
            <p className="sp-export-hint">
              {exportSettings.directory
                ? "成品会直接写入这个文件夹；同名文件会自动追加时间与序号。"
                : "保存在本机应用数据目录的 exports/<项目 ID>/ 下；选择其他文件夹可以让成品直接进入你的资料库。"}
            </p>
          </div>

          <div className="sp-export-block sp-export-meta">
            <span className="sp-export-block__label">
              元信息 <em>写入音频文件标签</em>
            </span>
            <div className="sp-two-col">
              <Field label="标题">
                <input
                  className="sp-input"
                  value={metadata.title}
                  placeholder={project.title}
                  onChange={(event) => updateMetadata({ title: event.target.value })}
                  spellCheck={false}
                />
              </Field>
              <Field label="艺术家">
                <input
                  className="sp-input"
                  value={metadata.artist}
                  placeholder="SoundPage"
                  onChange={(event) => updateMetadata({ artist: event.target.value })}
                  spellCheck={false}
                />
              </Field>
              <Field label="专辑">
                <input
                  className="sp-input"
                  value={metadata.album}
                  placeholder="可选"
                  onChange={(event) => updateMetadata({ album: event.target.value })}
                  spellCheck={false}
                />
              </Field>
              <Field label="注释">
                <input
                  className="sp-input"
                  value={metadata.comment}
                  placeholder="可选"
                  onChange={(event) => updateMetadata({ comment: event.target.value })}
                  spellCheck={false}
                />
              </Field>
            </div>
            <p className="sp-export-hint">
              WAV 写入 RIFF INFO，FLAC 写入 Vorbis Comment，MP3 写入 ID3v2.4。留空时标题取项目标题、艺术家取 SoundPage。
            </p>
          </div>

          <div className="sp-format-row">
            <span><strong>{exportSettings.format.toUpperCase()}</strong> {formatInfo.detail}</span>
            <span><strong>24</strong> kHz</span>
            <span>
              <strong>{exportSettings.channels === "mono" ? "MONO" : "STEREO"}</strong>{" "}
              {exportSettings.channels === "mono" ? "单声道" : "双声道"}
            </span>
          </div>
          <Toggle
            checked={project.settings.normalize}
            onChange={(normalize) => onUpdateSettings({ normalize })}
            label="整轨峰值归一"
            description="将最终音频峰值统一到 -1 dB"
          />
          <Button
            variant="primary"
            size="lg"
            className="sp-render-button"
            icon={FileAudio}
            loading={rendering}
            disabled={rendering || project.lines.every((line) => !line.text.trim())}
            onClick={onRender}
          >
            {rendering ? "正在生成整轨" : `生成整轨 ${exportSettings.format.toUpperCase()}`}
          </Button>

          {latestRender ? (
            <div className="sp-latest-render">
              <div className="sp-latest-render__head">
                <span>最近输出</span>
                <span>{formatDuration(latestRender.durationMs)}</span>
              </div>
              <strong>{latestRender.filename}</strong>
              <div className="sp-latest-render__meta">
                <span>{formatBytes(latestRender.sizeBytes)}</span>
                <span>{latestRender.lineCount} 句</span>
                <span>
                  {(latestRender.format ?? "wav").toUpperCase()} ·{" "}
                  {latestRender.channels === "stereo" ? "双声道" : "单声道"}
                </span>
                <button type="button" onClick={() => onOpenOutput(latestRender.path)}>
                  <FolderOpen size={12} /> 打开位置
                </button>
              </div>
            </div>
          ) : (
            <div className="sp-latest-render is-empty">
              <SlidersHorizontal size={14} />
              <span>生成后的整轨会保存在上方选择的导出位置。</span>
            </div>
          )}
        </Section>

        <div className="sp-inspector__footer">
          <span className="sp-dot is-on" />
          <span>所有项目、密钥与音频仅保存在本机</span>
        </div>
      </div>
    </aside>
  );
}
