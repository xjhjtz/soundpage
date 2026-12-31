import type {
  AppSettings,
  BootstrapData,
  FormattingSettings,
  ImportedMusic,
  Project,
  ProjectCreateInput,
  ProviderConfig,
  ProviderInfo,
  RenderProgress,
  RenderResult,
  GithubContributor,
  ModelList,
  SynthesisResult,
  TranscriptionResult,
  TrimInfo,
  UpdateInfo,
  VoiceOption,
} from "./types";

const STORAGE_KEY = "soundpage.preview.v1";
const LINE_STORAGE = "soundpage.preview.lines.v1";

const voice = (id: string, label: string, gender: string, locale: string): VoiceOption => ({
  id,
  label,
  gender,
  locale,
});

export const mockCatalog: ProviderInfo[] = [
  {
    id: "edge",
    name: "Microsoft Edge TTS",
    shortName: "EDGE",
    description: "微软在线神经语音，免密钥，连接稳定，适合快速备稿。",
    requiresKey: false,
    supportsAsr: false,
    defaultBaseUrl: "",
    models: ["edge"],
    asrModels: [],
    femaleVoices: [
      voice("en-GB-SoniaNeural", "Sonia · 英式", "female", "en-GB"),
      voice("en-GB-LibbyNeural", "Libby · 英式", "female", "en-GB"),
      voice("en-US-AvaMultilingualNeural", "Ava · 多语", "female", "en-US"),
      voice("en-US-AriaNeural", "Aria · 美式", "female", "en-US"),
      voice("en-US-EmmaMultilingualNeural", "Emma · 多语", "female", "en-US"),
    ],
    maleVoices: [
      voice("en-GB-RyanNeural", "Ryan · 英式", "male", "en-GB"),
      voice("en-GB-ThomasNeural", "Thomas · 英式", "male", "en-GB"),
      voice("en-US-AndrewMultilingualNeural", "Andrew · 多语", "male", "en-US"),
      voice("en-US-BrianMultilingualNeural", "Brian · 多语", "male", "en-US"),
      voice("en-US-GuyNeural", "Guy · 美式", "male", "en-US"),
    ],
    note: "无需 API Key。首次请求需要联网，Edge 服务偶有地区性波动。",
  },
  {
    id: "mimo",
    name: "小米 MiMo",
    shortName: "MIMO",
    description: "MiMo-V2.5 TTS 与 ASR，可合成英文音色，也可把录音转成文字。",
    requiresKey: true,
    supportsAsr: true,
    defaultBaseUrl: "https://api.xiaomimimo.com/v1",
    models: ["mimo-v2.5-tts"],
    asrModels: ["mimo-v2.5-asr"],
    femaleVoices: [
      voice("Mia", "Mia · 英文女声", "female", "en-US"),
      voice("Chloe", "Chloe · 英文女声", "female", "en-US"),
      voice("冰糖", "冰糖 · 中文女声", "female", "zh-CN"),
    ],
    maleVoices: [
      voice("Milo", "Milo · 英文男声", "male", "en-US"),
      voice("Dean", "Dean · 英文男声", "male", "en-US"),
      voice("苏打", "苏打 · 中文男声", "male", "zh-CN"),
    ],
    note: "TTS 走 chat/completions；ASR 也使用 chat/completions 的内联音频格式。",
  },
  {
    id: "deepseek",
    name: "DeepSeek TTS",
    shortName: "DEEPSEEK",
    description: "通过 DeepSeek 官方工具接口合成 WAV。",
    requiresKey: true,
    supportsAsr: false,
    defaultBaseUrl: "https://api.deepseek.com",
    models: ["tts"],
    asrModels: [],
    femaleVoices: [voice("stella", "Stella · 默认女声", "female", "multi")],
    maleVoices: [voice("tide", "Tide · 暗潮男声", "male", "multi")],
    note: "接口：POST /v1/tools/tts。英文由服务端自动识别，不可调节语速。",
  },
  {
    id: "minimax",
    name: "MiniMax Speech",
    shortName: "MINIMAX",
    description: "Speech 2.8 HD，剧场感强，适合角色对话与分角色朗读。",
    requiresKey: true,
    supportsAsr: false,
    defaultBaseUrl: "https://api.minimax.cn",
    models: ["speech-2.8-hd", "speech-2.8-turbo", "speech-2.6-hd", "speech-02-hd"],
    asrModels: [],
    femaleVoices: [
      voice("English_Graceful_Lady", "Graceful Lady · 英文", "female", "en-US"),
      voice("English_radiant_girl", "Radiant Girl · 英文", "female", "en-US"),
      voice("female-shaonv", "少女 · 中文", "female", "zh-CN"),
    ],
    maleVoices: [
      voice("English_Persuasive_Man", "Persuasive Man · 英文", "male", "en-US"),
      voice("English_Insightful_Speaker", "Insightful Speaker · 英文", "male", "en-US"),
      voice("male-qn-qingse", "青涩青年 · 中文", "male", "zh-CN"),
    ],
    note: "接口返回 hex 编码音频，导出前自动转 WAV。语速、音调可调。",
  },
  {
    id: "qwen",
    name: "通义 Qwen TTS / ASR",
    shortName: "QWEN",
    description: "Qwen-Audio-3.1 与 Qwen3-TTS；同一把密钥也用于 Qwen3-ASR 录音转写。",
    requiresKey: true,
    supportsAsr: true,
    defaultBaseUrl: "https://dashscope.aliyuncs.com",
    models: [
      "qwen-audio-3.1-tts-flash",
      "qwen-audio-3.1-tts-plus",
      "qwen3-tts-flash",
      "qwen-tts",
    ],
    asrModels: ["qwen3-asr-flash"],
    femaleVoices: [
      voice("longanhuan_v3.1", "龙安欢 · qwen-audio 3.1", "female", "multi"),
      voice("longanlingxin_v3.1", "龙安灵心 · qwen-audio 3.1", "female", "multi"),
      voice("longanfengyue_v3.1", "龙安丰月 · qwen-audio 3.1", "female", "multi"),
      voice("Emily_v3.1", "Emily · 英式女声 3.1", "female", "en-GB"),
      voice("Luna_v3.1", "Luna · 英式女声 3.1", "female", "en-GB"),
      voice("Ava_v3.1", "Ava · 美式女声 3.1", "female", "en-US"),
      voice("loongbella_v3.1", "Bella · 英语/新闻 3.1", "female", "en-US"),
      voice("Cherry", "Cherry · 英文/中文", "female", "multi"),
      voice("Serena", "Serena · 英文/中文", "female", "multi"),
      voice("Chelsie", "Chelsie · 英文/中文", "female", "multi"),
    ],
    maleVoices: [
      voice("xunanchuan_v3.1", "徐南川 · qwen-audio 3.1", "male", "multi"),
      voice("Eric_v3.1", "Eric · 英式男声 3.1", "male", "en-GB"),
      voice("Luca_v3.1", "Luca · 英式男声 3.1", "male", "en-GB"),
      voice("Brian_v3.1", "Brian · 美式男声 3.1", "male", "en-US"),
      voice("David_v3.1", "David · 美式男声 3.1", "male", "en-US"),
      voice("Ethan", "Ethan · 英文/中文", "male", "multi"),
      voice("Dylan", "Dylan · 英文/中文", "male", "multi"),
    ],
    note: "qwen-audio-3.1 需要 workspace 专属域名；填根地址、/api/v1 或兼容模式地址均可，接口路径会自动补齐。qwen3-asr-flash 走兼容模式。",
  },
  {
    id: "glm",
    name: "智谱 GLM-TTS",
    shortName: "GLM",
    description: "GLM-TTS 超拟人语音，情感与韵律表现好，接口与 OpenAI 相似。",
    requiresKey: true,
    supportsAsr: false,
    defaultBaseUrl: "https://open.bigmodel.cn",
    models: ["glm-tts"],
    asrModels: [],
    femaleVoices: [
      voice("tongtong", "彤彤 · 默认", "female", "zh-CN"),
      voice("female", "female · 通用女声", "female", "zh-CN"),
      voice("chuichui", "锤锤 · 女声", "female", "zh-CN"),
    ],
    maleVoices: [
      voice("xiaochen", "小陈 · 男声", "male", "zh-CN"),
      voice("jam", "Jam · 男声", "male", "zh-CN"),
      voice("douji", "Douji · 男声", "male", "zh-CN"),
    ],
    note: "接口：POST /api/paas/v4/audio/speech，直接返回音频文件。",
  },
  {
    id: "openai",
    name: "OpenAI 兼容接口",
    shortName: "OPENAI",
    description: "标准 /v1/audio/speech，可接入 OpenAI 或任意兼容网关。",
    requiresKey: true,
    supportsAsr: true,
    defaultBaseUrl: "https://api.openai.com/v1",
    models: ["gpt-4o-mini-tts", "tts-1", "tts-1-hd"],
    asrModels: ["whisper-1", "gpt-4o-mini-transcribe", "gpt-4o-transcribe"],
    femaleVoices: [
      voice("coral", "Coral · 女声", "female", "multi"),
      voice("nova", "Nova · 女声", "female", "en-US"),
      voice("shimmer", "Shimmer · 女声", "female", "en-US"),
    ],
    maleVoices: [
      voice("onyx", "Onyx · 男声", "male", "en-US"),
      voice("ash", "Ash · 男声", "male", "en-US"),
      voice("echo", "Echo · 男声", "male", "en-US"),
    ],
    note: "自定义 Base URL 时请包含 /v1；音色 ID 可由网关自行定义。",
  },
];

const defaults: ProviderConfig[] = [
  { id: "edge", baseUrl: "", apiKey: "", model: "edge", asrModel: "", enabled: true },
  {
    id: "mimo",
    baseUrl: "https://api.xiaomimimo.com/v1",
    apiKey: "",
    model: "mimo-v2.5-tts",
    asrModel: "mimo-v2.5-asr",
    enabled: true,
  },
  {
    id: "deepseek",
    baseUrl: "https://api.deepseek.com",
    apiKey: "",
    model: "tts",
    asrModel: "",
    enabled: true,
  },
  {
    id: "minimax",
    baseUrl: "https://api.minimax.cn",
    apiKey: "",
    model: "speech-2.8-hd",
    asrModel: "",
    enabled: true,
  },
  {
    id: "qwen",
    baseUrl: "https://dashscope.aliyuncs.com",
    apiKey: "",
    model: "qwen3-tts-flash",
    asrModel: "qwen3-asr-flash",
    enabled: true,
  },
  {
    id: "glm",
    baseUrl: "https://open.bigmodel.cn",
    apiKey: "",
    model: "glm-tts",
    asrModel: "",
    enabled: true,
  },
  {
    id: "openai",
    baseUrl: "https://api.openai.com/v1",
    apiKey: "",
    model: "gpt-4o-mini-tts",
    asrModel: "whisper-1",
    enabled: true,
  },
];

const lineId = (n: number) => `ln_seed_${n}`;

const defaultExport = (): Project["settings"]["export"] => ({
  directory: "",
  format: "wav",
  channels: "mono",
  metadata: { title: "", artist: "", album: "", comment: "" },
});

const baseSettings = (): Project["settings"] => ({
  mode: "dialogue",
  providerId: "edge",
  model: "edge",
  voices: {
    male: "en-GB-RyanNeural",
    female: "en-GB-SoniaNeural",
    single: "en-GB-SoniaNeural",
    narrator: "en-GB-SoniaNeural",
  },
  speed: 1,
  pitch: 0,
  defaultPauseMs: 700,
  tailMs: 800,
  normalize: true,
  filename: "listening",
  intro: {
    enabled: true,
    source: "dawn",
    name: "晨光序曲",
    path: "",
    gainDb: -14,
    fadeInMs: 1200,
    fadeOutMs: 2200,
    durationMs: 8000,
  },
  export: defaultExport(),
});

function lines(items: Array<[SpeakerAlias, string, number]>, offset = 0) {
  return items.map(([speaker, text, pauseAfterMs], index) => ({
    id: lineId(offset + index + 1),
    speaker,
    text,
    pauseAfterMs,
    audio: null,
  }));
}

type SpeakerAlias = "male" | "female" | "narrator";

function seedProjects(): Project[] {
  const now = new Date().toISOString();
  const sports: Project = {
    id: "prj_sports",
    title: "A Place on the Court",
    subtitle: "Listening & Speaking · 校园体育",
    level: "高中英语",
    unit: "必修一 · Unit 3",
    description: "一段发生在学校体育中心的报名对话。语速自然，适合作为 Section A 的导入听力。",
    accent: "clay",
    createdAt: now,
    updatedAt: now,
    settings: { ...baseSettings(), filename: "a-place-on-the-court" },
    renders: [],
    lines: lines([
      ["narrator", "Unit 3. Section A. Activity 1b. Listen to the conversation and choose the best answer.", 900],
      ["female", "Good morning, everyone. Welcome to the school sports centre.", 650],
      ["male", "Excuse me, I'd like to join the badminton club. Is there still a place available?", 700],
      ["female", "Yes, we have a few places left. Are you a student here?", 550],
      ["male", "I am. I'm in Grade Ten. How often does the club meet?", 500],
      ["female", "Every Tuesday and Thursday, from four thirty to six.", 650],
      ["male", "That works for me. Do I need to bring my own racket?", 500],
      ["female", "You can borrow one from the front desk, but it's better to bring your own.", 700],
      ["male", "Great. How much is the membership fee?", 450],
      ["female", "It's forty yuan a term. You can pay online or at the office.", 650],
      ["male", "Thanks for your help. I'll sign up this afternoon.", 550],
      ["female", "You're welcome. See you on the court.", 900],
    ]),
  };

  const languages: Project = {
    id: "prj_languages",
    title: "Words That Travel",
    subtitle: "Reading & Listening · 语言与世界",
    level: "高中英语",
    unit: "必修一 · Unit 5",
    description: "单人朗读材料。围绕语言学习与旅行展开，句间留白较长，适合做精听填空。",
    accent: "pine",
    createdAt: now,
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
    settings: {
      ...baseSettings(),
      mode: "single",
      filename: "words-that-travel",
      voices: { ...baseSettings().voices, single: "en-US-AvaMultilingualNeural" },
      intro: {
        enabled: true,
        source: "drift",
        name: "纸页微风",
        path: "",
        gainDb: -16,
        fadeInMs: 1400,
        fadeOutMs: 2400,
        durationMs: 7000,
      },
    },
    renders: [],
    lines: lines(
      [
        ["female", "When I was twelve, my family moved to a small town near the coast.", 850],
        ["female", "At first, I could not understand the local accent at all.", 900],
        ["female", "My neighbour, Mrs Lane, gave me a notebook and a simple piece of advice.", 700],
        ["female", "She told me to write down one new word every day, and to use it before sunset.", 850],
        ["female", "Some days I forgot. Some days I was too shy to speak.", 650],
        ["female", "But by the end of that year, the notebook was full, and the town no longer felt foreign.", 950],
        ["female", "That is how a language begins to travel with you.", 1200],
      ],
      30,
    ),
  };

  const exam: Project = {
    id: "prj_exam",
    title: "景听辨 · 周末计划",
    subtitle: "中考听力模拟 · 场景专项",
    level: "初中英语",
    unit: "模拟卷 01 · Section B",
    description: "短对话场景听辨：时间、地点与交通方式。已按考场节奏预设较短的句间停顿。",
    accent: "slate",
    createdAt: now,
    updatedAt: new Date(Date.now() - 172800000).toISOString(),
    settings: {
      ...baseSettings(),
      defaultPauseMs: 500,
      filename: "weekend-plan-listening",
      voices: {
        male: "en-US-AndrewMultilingualNeural",
        female: "en-US-AvaMultilingualNeural",
        single: "en-US-AvaMultilingualNeural",
        narrator: "en-US-AvaMultilingualNeural",
      },
      intro: {
        enabled: true,
        source: "hush",
        name: "静场提示",
        path: "",
        gainDb: -18,
        fadeInMs: 400,
        fadeOutMs: 900,
        durationMs: 4500,
      },
    },
    renders: [],
    lines: lines(
      [
        ["narrator", "Section B. Listen to each sentence and choose the best response.", 850],
        ["male", "Hey, Lily. Are we still meeting at the library on Saturday?", 380],
        ["female", "I thought we changed it to the science museum.", 320],
        ["male", "Right, sorry. What time should we meet?", 350],
        ["female", "Let's meet at the north gate at nine fifteen. The bus takes about twenty minutes.", 380],
        ["male", "Perfect. I'll bring the tickets.", 300],
        ["female", "And don't forget your student card. It's cheaper that way.", 500],
      ],
      60,
    ),
  };

  return [sports, languages, exam];
}

const listeners = new Set<(progress: RenderProgress) => void>();

function readState(): { projects: Project[]; settings: AppSettings } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { projects: Project[]; settings: AppSettings };
      if (parsed.projects?.length) {
        // Normalize preview data written by pre-narrator versions.
        parsed.projects = parsed.projects.map((project) => ({
          ...project,
          settings: {
            ...project.settings,
            voices: {
              ...project.settings.voices,
              narrator:
                project.settings.voices.narrator ||
                project.settings.voices.single ||
                project.settings.voices.female,
            },
            export: {
              ...defaultExport(),
              ...(project.settings.export ?? {}),
              metadata: {
                ...defaultExport().metadata,
                ...(project.settings.export?.metadata ?? {}),
              },
            },
          },
          lines: project.lines.map((line) => ({
            providerId: null,
            model: null,
            voice: null,
            ...line,
          })),
        }));
        const savedFormatting =
          (parsed.settings as { formatting?: Partial<FormattingSettings> } | undefined)
            ?.formatting ?? {};
        parsed.settings = {
          ...parsed.settings,
          theme: parsed.settings?.theme ?? "classic",
          formatting: {
            enabled: false,
            aiFallback: true,
            aiProviderId: "deepseek",
            aiModel: "deepseek-chat",
            ...savedFormatting,
          },
        };
        return parsed;
      }
    }
  } catch {
    // Ignore malformed preview state.
  }
  const projects = seedProjects();
  const settings: AppSettings = {
    providers: defaults,
    lastProjectId: projects[0].id,
    theme: "classic",
    formatting: {
      enabled: false,
      aiFallback: true,
      aiProviderId: "deepseek",
      aiModel: "deepseek-chat",
    },
  };
  writeState(projects, settings);
  return { projects, settings };
}

function writeState(projects: Project[], settings: AppSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ projects, settings }));
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function durationFor(text: string) {
  return Math.max(1100, Math.round((text.split(/\s+/).length / 2.55) * 1000));
}

export async function mockBootstrap(): Promise<BootstrapData> {
  const state = readState();
  const settings = {
    ...state.settings,
    providers: defaults.map(
      (provider) => state.settings.providers.find((item) => item.id === provider.id) ?? provider,
    ),
  };
  return { projects: state.projects, settings, catalog: mockCatalog };
}

export async function mockSaveProject(project: Project): Promise<Project> {
  const state = readState();
  const next = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  const projects = state.projects.map((item) => (item.id === project.id ? next : item));
  writeState(projects, state.settings);
  return next;
}

export async function mockCreateProject(input: ProjectCreateInput): Promise<Project> {
  const state = readState();
  const project = seedProjects()[0];
  const now = new Date().toISOString();
  const created: Project = {
    ...project,
    id: `prj_${Date.now()}`,
    title: input.title,
    subtitle: input.subtitle || "新建听力材料",
    level: input.level,
    unit: input.unit,
    description: input.description,
    accent: input.accent,
    createdAt: now,
    updatedAt: now,
    renders: [],
    lines: [{ id: `ln_${Date.now()}`, speaker: "female", text: "", pauseAfterMs: 700, audio: null }],
    settings: {
      ...baseSettings(),
      mode: input.mode,
      providerId: input.providerId,
      model: mockCatalog.find((p) => p.id === input.providerId)?.models[0] ?? "edge",
      filename: input.title.toLowerCase().replace(/\s+/g, "-"),
      intro: { ...baseSettings().intro, enabled: false },
    },
  };
  writeState([created, ...state.projects], state.settings);
  return created;
}

export async function mockDuplicateProject(id: string): Promise<Project> {
  const state = readState();
  const original = state.projects.find((p) => p.id === id);
  if (!original) throw new Error("找不到项目");
  const copy: Project = {
    ...original,
    id: `prj_${Date.now()}`,
    title: `${original.title} · 副本`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    renders: [],
    lines: original.lines.map((line, index) => ({
      ...line,
      id: `ln_copy_${Date.now()}_${index}`,
      audio: null,
      promptAudio: null,
    })),
  };
  writeState([copy, ...state.projects], state.settings);
  return copy;
}

export async function mockDeleteProject(id: string): Promise<void> {
  const state = readState();
  writeState(
    state.projects.filter((p) => p.id !== id),
    state.settings,
  );
}

export async function mockSaveSettings(settings: AppSettings): Promise<AppSettings> {
  const state = readState();
  writeState(state.projects, settings);
  return settings;
}

export async function mockSynthesizeLine(project: Project, lineIdValue: string): Promise<SynthesisResult> {
  const line = project.lines.find((item) => item.id === lineIdValue);
  if (!line) throw new Error("找不到该句");
  await wait(900);
  const rawDurationMs = durationFor(line.text) + 480;
  return {
    path: "",
    durationMs: rawDurationMs - 240 - 180,
    rawDurationMs,
    trimStartMs: 240,
    trimEndMs: 180,
    providerId: project.settings.providerId,
    voiceId: project.settings.voices.female,
    sizeBytes: 0,
    cached: false,
    hash: `preview-${line.id}`,
  };
}

export async function mockAutoTrimLine(
  project: Project,
  lineId: string,
): Promise<TrimInfo> {
  const line = project.lines.find((item) => item.id === lineId);
  if (!line?.audio) throw new Error("这句话还没有生成音频");
  await wait(260);
  const rawDurationMs = line.audio.rawDurationMs ?? line.audio.durationMs + 420;
  const trimStartMs = Math.min(240, Math.max(0, rawDurationMs - 400));
  const trimEndMs = Math.min(180, Math.max(0, rawDurationMs - trimStartMs - 300));
  return {
    rawDurationMs,
    durationMs: rawDurationMs - trimStartMs - trimEndMs,
    trimStartMs,
    trimEndMs,
  };
}

export async function mockListProviderModels(
  providerId: string,
  purpose: "tts" | "asr" = "tts",
): Promise<ModelList> {
  const provider = mockCatalog.find((item) => item.id === providerId);
  await wait(320);
  if (providerId === "deepseek" && purpose === "tts") {
    return {
      providerId,
      models: provider?.models ?? ["tts"],
      source: "builtin",
      purpose,
      hiddenCount: 0,
      message: "DeepSeek 的 /models 只返回对话模型，已直接使用内置 TTS 模型「tts」。",
    };
  }
  const models =
    purpose === "asr"
      ? (provider?.asrModels ?? [])
      : (provider?.models ?? []);
  return {
    providerId,
    models,
    source: "builtin",
    purpose,
    hiddenCount: 0,
    message:
      purpose === "asr" && !provider?.supportsAsr
        ? "该供应商暂不支持录音转写，可改用 Qwen、MiMo 或 OpenAI。"
        : "浏览器设计预览使用内置模型列表；桌面端会直接向供应商请求并筛掉非 TTS 模型。",
  };
}

export async function mockGithubContributors(): Promise<GithubContributor[]> {
  await wait(380);
  return [
    {
      login: "xjhjtz",
      avatarUrl: "https://avatars.githubusercontent.com/u/193331203?v=4",
      htmlUrl: "https://github.com/xjhjtz",
      contributions: 8,
    },
  ];
}

export async function mockRenderProject(project: Project): Promise<RenderResult> {
  const total = project.lines.length;
  for (let index = 0; index < total; index += 1) {
    await wait(240);
    listeners.forEach((listener) =>
      listener({
        stage: "synthesize",
        current: index + 1,
        total,
        percent: 4 + (index / total) * 78,
        message: `正在合成第 ${index + 1} / ${total} 句`,
        lineId: project.lines[index].id,
      }),
    );
  }
  listeners.forEach((listener) =>
    listener({
      stage: "mix",
      current: total,
      total,
      percent: 88,
      message: "正在铺排前奏与句间停顿",
    }),
  );
  await wait(700);
  listeners.forEach((listener) =>
    listener({
      stage: "write",
      current: total,
      total,
      percent: 96,
      message: `正在写入整轨 ${(project.settings.export?.format ?? "wav").toUpperCase()}`,
    }),
  );
  await wait(450);
  const durationMs =
    (project.settings.intro.enabled ? project.settings.intro.durationMs : 0) +
    project.lines.reduce(
      (sum, line, index) =>
        sum +
        durationFor(line.text) +
        (index === project.lines.length - 1 ? 0 : (line.promptAudio?.durationMs ?? 0)) +
        (index === project.lines.length - 1 ? 0 : line.pauseAfterMs),
      0,
    ) +
    project.settings.tailMs;
  const exportSettings = project.settings.export ?? defaultExport();
  const format = exportSettings.format ?? "wav";
  const channels = exportSettings.channels ?? "mono";
  const bytesPerSecond = format === "wav" ? 48000 : format === "flac" ? 26000 : 16000;
  const record = {
    id: `render_${Date.now()}`,
    filename: `${project.settings.filename || "listening"}-${new Date()
      .toISOString()
      .slice(0, 10)}.${format}`,
    path: "",
    durationMs,
    sizeBytes: Math.round((durationMs / 1000) * bytesPerSecond * (channels === "stereo" ? 2 : 1)),
    createdAt: new Date().toISOString(),
    lineCount: total,
    providerId: project.settings.providerId,
    mode: project.settings.mode,
    format,
    channels,
  };
  listeners.forEach((listener) =>
    listener({
      stage: "done",
      current: total,
      total,
      percent: 100,
      message: "整轨已生成",
      previewPath: "",
    }),
  );
  return { record, cachedLines: 0, synthesizedLines: total };
}

export function mockOnRenderProgress(handler: (progress: RenderProgress) => void) {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

export function mockCancelRender() {
  // Preview backend is intentionally short; cancellation simply ends progress updates.
}

export async function mockPreviewMusic(source: string): Promise<string> {
  await wait(400);
  return `${LINE_STORAGE}:${source}`;
}

export async function mockImportMusic(path: string): Promise<ImportedMusic> {
  return {
    path,
    name: path.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "") || "自定义前奏",
    durationMs: 12000,
  };
}

export async function mockImportPromptAudio(path: string): Promise<ImportedMusic> {
  await wait(180);
  return {
    path,
    name: path.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "") || "提示音频",
    durationMs: 2800,
  };
}

export async function mockTranscribe(
  providerId = "qwen",
  _model?: string | null,
): Promise<TranscriptionResult> {
  await wait(1500);
  return {
    text: "I'd like to join the badminton club. Is there still a place available?",
    providerId,
  };
}

export async function mockAiFormatText(
  text: string,
  _providerId: string,
  _model: string,
): Promise<string> {
  await wait(420);
  return text;
}

export async function mockCheckForUpdate(): Promise<UpdateInfo> {
  await wait(700);
  return {
    currentVersion: "0.6.0",
    latestVersion: "0.6.0",
    hasUpdate: false,
    releaseName: "声页 SoundPage v0.6.0",
    notes: "当前为浏览器设计预览，更新检查在桌面端从 GitHub Releases 读取。",
    releaseUrl: "https://github.com/xjhjtz/soundpage/releases/latest",
    publishedAt: new Date().toISOString(),
    installer: null,
  };
}

export async function mockDownloadUpdate(): Promise<string> {
  throw new Error("浏览器预览无法下载安装器，请使用桌面端。");
}
