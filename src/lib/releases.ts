export interface ReleaseNote {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const RELEASES: ReleaseNote[] = [
  {
    version: "0.4.1",
    date: "2026-12-13",
    title: "Qwen-Audio-3.1、实时模型选择与试听中断",
    highlights: [
      "支持 qwen-audio-3.1-tts-flash / plus：独立 SpeechSynthesizer 端点、workspace Base URL 与新的请求/响应格式。",
      "新增模型选择界面：直接向供应商请求模型列表，失败时回退内置列表。",
      "新增「读音 / 音素」方块：右键选区插入 CMU/拼音 phoneme，仅 Qwen-Audio-3.1 走 enable_ssml。",
      "试听可以随时中断；播放新音频时自动停止句级、前奏与整轨的旧音频。",
      "合成进度改为按实际台词时长映射到时间轴，不再用粗粒度百分比猜测位置。",
    ],
  },
  {
    version: "0.4.0",
    date: "2026-12-12",
    title: "精确时间轴、首尾静音裁剪与 GitHub 贡献墙",
    highlights: [
      "时间轴播放头精确到毫秒，点击或拖动整轨即可跳到任意一秒。",
      "TTS 句首/句尾静音自动裁剪，并保留 40ms 呼吸边界；每句可用波形手动微调。",
      "生成进度在时间轴上显示独立标记，并高亮正在合成的句子。",
      "关于页直接读取 GitHub Contributors API，显示真实贡献墙；作者名修正为 xjhjtzac。",
      "WebView2 原生右键菜单替换为应用菜单，支持复制、粘贴与全选。",
      "侧栏版本号改为读取实际版本，不再显示写死的 v0.1。",
    ],
  },
  {
    version: "0.3.0",
    date: "2026-12-12",
    title: "旁白、逐句供应商、OTA 与关于页",
    highlights: [
      "新增 narrator 旁白声部与独立旁白音色，适合 “Unit 1 Section A Activity 1b” 这类考试指令。",
      "每一句都可以单独指定供应商、模型和音色，也可以一键回到项目默认设置。",
      "句子支持拖拽排序；单句可以绕过缓存强制重新生成。",
      "关于页展示当前版本更新内容、贡献者与开源信息。",
      "OTA 从 GitHub Releases 检查更新，下载 Windows 安装器并启动。",
      "修复活动句左侧朱砂竖线溢出圆角卡片的问题。",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-12-11",
    title: "从听力图片导入台词",
    highlights: [
      "内置结构化 Prompt，把图片交给视觉 AI 即可生成可导入 JSON。",
      "支持粘贴、拖放与 .json 文件；导入前预览并选择替换或追加。",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-12-11",
    title: "首个公开版本",
    highlights: [
      "Tauri + Rust + React 桌面工作台。",
      "七个 TTS 入口、男女声对话、句间停顿、听力前音乐与整轨 WAV。",
      "多项目库与逐句音频缓存。",
    ],
  },
];

export const CONTRIBUTORS = [
  {
    name: "xjhjtzac",
    role: "产品设计 / Rust / React",
    url: "https://github.com/xjhjtz",
    initials: "XJ",
  },
];

export const CREDITS = [
  {
    name: "Subhan",
    role: "Amicro 动效组件",
    url: "https://github.com/Subhan-code",
    initials: "SU",
  },
  {
    name: "Open Source",
    role: "Tauri · React · Symphonia · Outfit",
    url: "https://github.com/xjhjtz/soundpage#技术栈",
    initials: "OS",
  },
];
