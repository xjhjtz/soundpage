import { Check, KeyRound, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  AppSettings,
  Project,
  ProviderInfo,
  ScriptLine,
  Speaker,
  VoiceOption,
} from "../lib/types";
import { cn, voicesForModel } from "../lib/utils";
import { Button, Dialog, Field, Segmented, Select } from "./ui";

interface LineVoiceDialogProps {
  open: boolean;
  project: Project;
  line: ScriptLine | null;
  catalog: ProviderInfo[];
  settings: AppSettings;
  onClose: () => void;
  onApply: (patch: Partial<ScriptLine>) => void;
}

function preferredVoice(
  provider: ProviderInfo,
  speaker: Speaker,
  mode: Project["settings"]["mode"],
  model: string,
): string {
  const voices = voicesForModel(provider, model);
  if (mode === "single" || speaker === "narrator") {
    return voices.female[0]?.id ?? voices.male[0]?.id ?? "";
  }
  if (speaker === "male") {
    return voices.male[0]?.id ?? voices.female[0]?.id ?? "";
  }
  return voices.female[0]?.id ?? voices.male[0]?.id ?? "";
}

function voiceList(provider: ProviderInfo, model: string): VoiceOption[] {
  const voices = voicesForModel(provider, model);
  return [...voices.female, ...voices.male];
}

export function LineVoiceDialog({
  open,
  project,
  line,
  catalog,
  settings,
  onClose,
  onApply,
}: LineVoiceDialogProps) {
  const [custom, setCustom] = useState(false);
  const [providerId, setProviderId] = useState(project.settings.providerId);
  const [voice, setVoice] = useState("");
  const [model, setModel] = useState("");

  const lineIndex = line
    ? project.lines.findIndex((item) => item.id === line.id)
    : -1;
  const defaultProvider =
    catalog.find((provider) => provider.id === project.settings.providerId) ?? catalog[0];
  const provider =
    catalog.find((item) => item.id === providerId) ?? defaultProvider;
  const options = useMemo(() => voiceList(provider, model), [provider, model]);

  useEffect(() => {
    if (!open || !line) return;
    const hasOverride = Boolean(line.providerId || line.model || line.voice);
    setCustom(hasOverride);
    const initialProviderId = line.providerId || project.settings.providerId;
    const initialProvider =
      catalog.find((item) => item.id === initialProviderId) ?? defaultProvider;
    const useProjectVoices = initialProviderId === project.settings.providerId;
    const initialModel = line.model ||
      (useProjectVoices
        ? project.settings.model
        : initialProvider.models[0] ?? "");
    const defaultVoice = useProjectVoices
      ? project.settings.mode === "single"
        ? project.settings.voices.single
        : line.speaker === "male"
          ? project.settings.voices.male
          : line.speaker === "narrator"
            ? project.settings.voices.narrator || project.settings.voices.single
            : project.settings.voices.female
      : preferredVoice(initialProvider, line.speaker, project.settings.mode, initialModel);
    const available = voiceList(initialProvider, initialModel);
    const resolvedVoice = available.some((item) => item.id === defaultVoice)
      ? defaultVoice
      : (available[0]?.id ?? defaultVoice);
    setProviderId(initialProviderId);
    setVoice(available.some((item) => item.id === (line.voice || resolvedVoice))
      ? (line.voice || resolvedVoice)
      : resolvedVoice);
    setModel(initialModel);
  }, [open, line, project, catalog, defaultProvider]);

  if (!line || !provider) return null;

  const chooseProvider = (id: string) => {
    const next = catalog.find((item) => item.id === id) ?? defaultProvider;
    setProviderId(id);
    const useProjectVoices = id === project.settings.providerId;
    const nextModel = useProjectVoices ? project.settings.model : next.models[0] ?? "";
    const available = voiceList(next, nextModel);
    const requested = useProjectVoices
      ? project.settings.mode === "single"
        ? project.settings.voices.single
        : line.speaker === "male"
          ? project.settings.voices.male
          : line.speaker === "narrator"
            ? project.settings.voices.narrator || project.settings.voices.single
            : project.settings.voices.female
      : preferredVoice(next, line.speaker, project.settings.mode, nextModel);
    setVoice(
      available.some((item) => item.id === requested)
        ? requested
        : (available[0]?.id ?? requested),
    );
    setModel(nextModel);
  };

  const apply = () => {
    if (!custom) {
      onApply({ providerId: null, model: null, voice: null, audio: null });
    } else {
      onApply({
        providerId,
        model,
        voice,
        audio: null,
      });
    }
    onClose();
  };

  const effectiveProvider = custom ? provider : defaultProvider;
  const effectiveConfig = settings.providers.find(
    (item) => item.id === effectiveProvider.id,
  );
  const effectiveReady =
    effectiveProvider.id === "edge" || Boolean(effectiveConfig?.apiKey.trim());

  return (
    <Dialog open={open} onClose={onClose} className="sp-line-voice-dialog" labelledBy="line-voice-title">
      <div className="sp-line-voice">
        <header className="sp-line-voice__header">
          <div>
            <span className="sp-eyebrow">LINE VOICE · 第 {String(lineIndex + 1).padStart(2, "0")} 句</span>
            <h2 id="line-voice-title">本句声音</h2>
            <p>默认跟随项目。也可以给这一句单独换供应商、模型和音色，不影响其他句子。</p>
          </div>
          <button className="sp-dialog-close" onClick={onClose} aria-label="关闭本句声音">
            <X size={16} />
          </button>
        </header>

        <div className="sp-line-voice__body">
          <blockquote className="sp-line-voice__quote">
            <span className={cn("sp-line-voice__token", `is-${line.speaker}`)}>
              {line.speaker === "male" ? "M" : line.speaker === "narrator" ? "N" : "F"}
            </span>
            <p>{line.text || "这句还没有填写台词。"}</p>
          </blockquote>

          <Segmented
            value={custom ? "custom" : "default"}
            ariaLabel="本句声音来源"
            fullWidth
            options={[
              { value: "default", label: "跟随项目默认" },
              { value: "custom", label: "单独设置本句" },
            ]}
            onChange={(value) => setCustom(value === "custom")}
          />

          {custom ? (
            <div className="sp-line-voice__form">
              <Field label="供应商">
                <Select value={providerId} onChange={(event) => chooseProvider(event.target.value)}>
                  {catalog.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.shortName} · {item.name.replace(/ TTS.*/, "")}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="音色" hint="这里选中的音色只用于这一句。">
                <Select value={voice} onChange={(event) => setVoice(event.target.value)}>
                  {options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="模型">
                <input
                  className="sp-input"
                  list={`line-models-${line.id}`}
                  value={model}
                  onChange={(event) => {
                    const nextModel = event.target.value;
                    setModel(nextModel);
                    const available = voiceList(provider, nextModel);
                    if (!available.some((item) => item.id === voice)) {
                      setVoice(available[0]?.id ?? voice);
                    }
                  }}
                  spellCheck={false}
                />
                <datalist id={`line-models-${line.id}`}>
                  {provider.models.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </Field>
            </div>
          ) : (
            <div className="sp-line-voice__default">
              <span className="sp-line-voice__default-icon">
                <SlidersHorizontal size={16} />
              </span>
              <div>
                <strong>{defaultProvider.name}</strong>
                <span>使用项目当前的供应商、模型与音色设置，随项目变更。</span>
              </div>
              <Check size={15} />
            </div>
          )}

          <div className={cn("sp-line-voice__status", !effectiveReady && "is-warn")}>
            {effectiveReady ? <Check size={13} /> : <KeyRound size={13} />}
            <span>
              {effectiveReady
                ? `${effectiveProvider.shortName} 已就绪`
                : `${effectiveProvider.shortName} 尚未配置 API Key`}
            </span>
          </div>

          <p className="sp-line-voice__note">
            修改后本句缓存会失效；点击「重新生成本句」即可用新设置取音。
          </p>
        </div>

        <footer className="sp-line-voice__footer">
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" icon={Check} onClick={apply}>
            应用本句声音
          </Button>
        </footer>
      </div>
    </Dialog>
  );
}
