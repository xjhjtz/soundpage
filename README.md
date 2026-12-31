<p align="center">
  <a href="https://github.com/xjhjtz/soundpage">
    <img src="docs/brand/banner.png" alt="声页 · SoundPage — 英语听力材料合成工作台" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/xjhjtz/soundpage/releases/latest">
    <img src="https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-Windows%20%E5%AE%89%E8%A3%85%E5%8C%85-BB4C34?style=for-the-badge&logo=windows&logoColor=white" alt="下载 Windows 安装包" />
  </a>
  <a href="https://github.com/xjhjtz/soundpage/releases">
    <img src="https://img.shields.io/github/v/release/xjhjtz/soundpage?style=for-the-badge&color=405D50" alt="最新版本" />
  </a>
  <a href="https://github.com/xjhjtz/soundpage">
    <img src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-1C1A16?style=for-the-badge&logo=windows11&logoColor=white" alt="Windows 10/11 x64" />
  </a>
</p>

<p align="center">
  面向英语教材与考试听力的桌面合成工作台。<br />
  把台词、男女声、句间停顿、听力前音乐和导出整轨放在同一个工程里。
</p>

## 下载 Windows 版

| 文件 | 适用场景 |
| --- | --- |
| [SoundPage_0.6.0_x64-setup.exe](https://github.com/xjhjtz/soundpage/releases/latest/download/SoundPage_0.6.0_x64-setup.exe) | **推荐**。安装到系统，创建开始菜单入口，包含 WebView2 引导。 |
| [SoundPage_0.6.0_x64-portable.zip](https://github.com/xjhjtz/soundpage/releases/latest/download/SoundPage_0.6.0_x64-portable.zip) | 便携版。解压后运行 `soundpage.exe`，不写注册表。 |

- 系统：Windows 10 / 11 x64；需要 WebView2 Runtime（Win11 通常已内置）。
- 当前安装包未做代码签名，Windows SmartScreen 可能出现提示；选择「更多信息 → 仍要运行」。
- 其他平台的构建请从源码执行下方命令。

![workspace](docs/screenshots/workspace.png)

## 能做什么

- **教材式对话合成**：每句独立分配男声 / 女声，也可以切换为单人朗读。
- **句间停顿可调**：逐句暂停 0–4 秒，带预设与“全部设为”；结尾留白单独设置。
- **听力前音乐**：三首原创程序化片头（晨光序曲 / 纸页微风 / 静场提示），也可导入本地 MP3 / WAV / FLAC / OGG / M4A。
- **句间提示音频**：在任意两句之间插入提示音频，可试听、更换、移除；按「台词 → 提示音频 → 停顿 → 下一句」导出，并在时间轴中显示。
- **输入整理（默认关闭）**：本地规则与词表修复英文输入的大小写、标点、空格和连写（如 `i am astudent` → `I am a student.`）；本地词表不认识的单词才使用可选 AI 兜底，AI 失败仍保留本地结果。
- **多项目管理**：项目库、新建、行内重命名、复制、删除、最近编辑、自动保存；每个项目保存自己的脚本、声音设置与导出记录。
- **逐句缓存**：文本、供应商、模型、音色、语速、音调共同决定缓存键；改一句只重合成一句。
- **三套主题**：经典保留暖纸与朱砂；浅色 / 深色共用中性底、现代圆角和单一靛蓝交互强调。去掉项目与音色卡片的彩色顶部装饰条；女声玫红、男声青绿、旁白暖金，就绪绿色、未配置 / 错误红色保留。
- **统一的设置页**：默认模型（TTS / ASR 供应商、密钥、模型）、输入整理、外观主题、关于与更新都收在同一个「设置」页面里。
- **只显示 TTS 模型**：模型列表会识别供应商返回的模型类型，自动隐藏对话、向量、视觉等非 TTS 模型；DeepSeek 这类只返回对话模型的供应商自动回退内置 TTS 模型。
- **录音转写（ASR）**：选择录音 → 单独挑选 Qwen / MiMo / OpenAI 的 ASR 供应商与模型 → 校对转写文本 → 追加到末尾、插入当前句后或替换全部台词。v0.6 修复了 Qwen3-ASR-Flash 与 MiMo 的请求协议。
- **多格式导出**：按句合成 → 解码为 24 kHz → 铺入提示音频、停顿与前奏 → 峰值归一 → WAV（16-bit PCM）/ FLAC（无损压缩）/ MP3（128 kbps）；可切换单声道 / 双声道，可指定任意本机导出文件夹，并写入标题、艺术家、专辑与注释元信息。
- **视觉 AI 导入台词**：内置结构化 Prompt。把 Prompt 和教材听力图片一起发给任何支持图片的 AI，再把它返回的 JSON 粘贴/拖回应用，即可预览、替换或追加台词。
- **旁白声部**：独立的 `narrator` 音色，专门处理 “Unit 1 Section A Activity 1b”、“Section B. Listen to each sentence…” 这类考试指令与画外音。
- **逐句供应商**：每一句都可以单独换供应商、模型和音色，也可以回退到项目默认；不满意时可强制重新生成该句。
- **拖拽排序**：改为 Pointer Events，按住句首手柄即可在台词之间拖动排序。
- **精确时间轴**：毫秒播放头，点击或拖动整轨直接 seek；生成时高亮当前句。
- **首尾静音裁剪**：自动裁掉 TTS 句首/句尾静音，保留 40ms 呼吸边界；每句可拖波形微调。
- **可视化 SSML**：右键插入停顿/语速/强调/读法/替换/读音音素小方块；停顿显示在文本实际位置，读音仅 Qwen-Audio-3.1 发送原生 phoneme。
- **Qwen-Audio-3.1-TTS**：支持 workspace 专属域名的 SpeechSynthesizer 端点；模型选择器在实时列表之后合并内置模型，因此 `qwen-audio-3.1-tts-flash / plus` 始终可选；根域名、`/api/v1` 与兼容模式地址会自动归一化。
- **试听互斥与中断**：句级、前奏、整轨共用停止总线；播放新音频自动暂停旧音频，顶栏可随时停止。
- **OTA 与关于页**：从 GitHub Releases 检查更新、下载安装器；关于页展示版本更新内容与贡献者。
- **7 个语音入口**：Microsoft Edge TTS、小米 MiMo、DeepSeek、MiniMax、通义 Qwen TTS/ASR、智谱 GLM-TTS、任意 OpenAI 兼容网关。

## 设置页：默认模型、主题与关于

侧栏的 **设置** 现在是独立页面，顶栏的设置按钮也会跳到同一处。页面分成四个分区：

- **默认模型**：TTS / ASR 供应商、API Key、Base URL 与默认模型；TTS 与 ASR 都支持「从供应商请求模型列表」。
- **输入整理**：默认关闭；开启后本地规则优先，可选 AI 兜底（复用默认模型里的供应商密钥）。
- **外观主题**：经典（暖纸与朱砂）/ 浅色 / 深色。浅色与深色共用中性底、较大圆角与单一靛蓝交互强调，深色底保持中性黑；切换使用 View Transition，主题写入本机设置并在启动第一帧就应用。
- **关于与更新**：版本记录、贡献墙、GitHub 链接与 OTA 在线更新。

| 设置 · 默认模型（经典） | 设置 · 主题设置（经典） |
| --- | --- |
| ![设置 · 默认模型](docs/screenshots/settings.png) | ![设置 · 主题设置](docs/screenshots/theme.png) |

| 浅色工作台与时间轴 | 深色工作台与时间轴 |
| --- | --- |
| ![浅色工作台](docs/screenshots/workspace-light.png) | ![深色工作台](docs/screenshots/workspace-dark.png) |

## 输入整理与句间提示音频

- **输入整理**默认关闭。开启后，离开台词输入框会自动修复大小写、标点、空格、常见缩写与连写；本地词表不认识的单词才会使用 AI 兜底，AI 失败也保留本地结果。
- 每两句之间的停顿条上点击 **提示音频**，选择本机音频即可插入。插入后可以试听、更换、移除；整轨按「台词 → 提示音频 → 停顿 → 下一句」合成。

| 输入整理（深色） | 句间提示音频（深色） |
| --- | --- |
| ![输入整理](docs/screenshots/v0.6-settings-formatting-dark.png) | ![句间提示音频](docs/screenshots/v0.6-workspace-cue-dark.png) |

## 从听力图片导入台词

不需要手写 JSON：

1. 在台词工具栏点击 **导入台词**。
2. 复制内置 Prompt，和听力图片一起发给支持视觉的 AI（ChatGPT、Claude、Gemini、豆包等均可）。
3. 把 AI 返回的 JSON 粘贴回来，或直接拖入 `.json` 文件。
4. 预览标题、句数、女 / 男 / 旁白分布，选择 **替换现有台词** 或 **追加到末尾**，导入。

导入器兼容 Markdown 代码块、缺失的停顿字段、`pause` 秒数写法和未标注说话人的情况；替换与追加都会保留当前工程的声音、片头与导出设置。

![导入台词](docs/screenshots/import-script.png)

## 旁白与逐句供应商

在台词工具栏点击 **旁白** 插入一条旁白；也可以点击句子左侧的 `F / M / N` 标记循环切换说话人。旁白在右侧使用独立音色。

每句的齿轮按钮打开 **本句声音**：可以为这一句单独选择供应商、模型和音色，或切回项目默认。句末菜单里的 **重新生成本句** 会绕过缓存，用当前设置重新取音。

![本句声音](docs/screenshots/line-voice-custom.png)

## 时间轴、静音与可视化 SSML

- 整轨播放头精确到毫秒；点击时间轴或拖动播放头直接 seek，生成时另有黄色进度标记和当前句高亮。
- TTS 句首/句尾静音自动裁掉，并保留 40ms 呼吸边界。每句可以在波形上拖动左右把手，只保留正确区间；内置“音频偏长/偏短”的检测报告。
- 在台词上右键可以插入停顿、语速/音高、强调、读法、替换。停顿和替换在所有供应商上本地生效；停顿方块显示在文本中的实际位置。

| 首尾静音裁剪 | 可视化 SSML |
| --- | --- |
| ![裁剪静音](docs/screenshots/trim-dialog.png) | ![SSML 小方块](docs/screenshots/ssml-chips.png) |

| 自定义右键菜单 | 关于与贡献墙 |
| --- | --- |
| ![右键菜单](docs/screenshots/context-menu.png) | ![关于页](docs/screenshots/about.png) |

## Qwen-Audio-3.1 与模型选择

Qwen 的 `qwen-audio-3.1-tts-flash` / `qwen-audio-3.1-tts-plus` 不再走旧的 multimodal 接口，而是：

```text
POST https://{WorkspaceId}.{region}.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer
```

在设置里把 Qwen 的 Base URL 填成 workspace 专属域名（填根地址、`/api/v1` 或 `/compatible-mode/v1` 均可，路径会自动补齐）；旧的 `qwen3-tts-flash` 仍走 multimodal-generation。点击「获取 TTS 模型列表」会请求供应商的兼容模式 `/models`，实时列表之后始终合并内置模型，因此 `/models` 没有列出的 `qwen-audio-3.1` 系列仍然可选；请求失败时直接使用内置列表。

![模型选择](docs/screenshots/model-picker.png)

### 只显示可用的 TTS 模型

聚合网关常在同一个 `/models` 里返回几百个对话、视觉、向量与语音模型。v0.5 起，TTS 模型列表会先看供应商返回的结构化能力字段（`type`、`task`、`capabilities`、`modalities` 等），字段缺失时再按模型 ID 识别：

- 含 `tts`、`text-to-speech`、`speech-synth`、`cosyvoice` 等标记 → 识别为 TTS，显示在 TTS 模型选择器中；
- 含 `asr`、`whisper`、`transcribe`、`sensevoice` 等标记 → 识别为 ASR，只显示在 ASR 模型选择器中；
- `realtime`、`voice-clone`、`voice-design` 等当前同步适配器无法驱动的模型 → 隐藏；
- 其余模型不显示，选择器会标注「已隐藏 N 个非 TTS 模型」。

如果供应商实时返回的列表里没有任何 TTS 模型，会自动回退内置 TTS 列表。只要有实时结果，也会把内置条目合并进去。DeepSeek 的 `/models` 只返回对话模型，因此会直接使用内置的 TTS 模型 `tts`；Edge 的模型由客户端固定为 `edge`。

ASR 模型选择器使用同一套能力识别，只保留识别模型（如 `qwen3-asr-flash`、`mimo-v2.5-asr`、`whisper-1`、`gpt-4o-transcribe`），并在识别不到时回退各供应商的内置 ASR 模型列表。

## 试听互斥

句级试听、前奏和整轨播放共享停止总线。播放任意新音频时，其他音频会自动暂停；正在播放的句子按钮变成暂停图标，顶栏会出现「停止试听」。

## 录音转写（ASR）

台词工具栏的 **录音转写** 会打开一个完整的转写对话框，而不是立即把结果塞进脚本：

1. 选择一段本机录音：MP3 / WAV / FLAC / OGG / M4A / AAC / WebM。
2. 单独选择 ASR 供应商（Qwen / MiMo / OpenAI）和模型；也可以从供应商实时请求 ASR 模型列表。ASR 选择与当前项目的 TTS 供应商互不影响。
3. 点击「开始转写」，识别完成后可以在文本框里校对、修改文字与标点。
4. 选择写入位置：**追加到末尾**、**插入到当前句后**，或**替换全部台词**；确认后按英文句末标点与换行切分成句写入脚本，男女声在对话模式下自动交替。

转写请求由本机直接发往供应商。v0.6 起：

- **Qwen3-ASR-Flash** 使用 OpenAI 兼容的 `/compatible-mode/v1/chat/completions`，音频放在 `input_audio`，语言选项在顶层 `asr_options`；失败时回退 DashScope 原生 `content: [{ "audio": dataUrl }]` 格式。
- **MiMo-V2.5-ASR** 使用 `/v1/chat/completions` 的内联音频格式，不再调用 OpenAI 的 multipart `/audio/transcriptions`。
- 余额不足、Key 无效、权限不足会转换成可操作的中文提示；其他错误会保留供应商返回的详情。

![录音转写](docs/screenshots/transcribe.png)

## 关于与 OTA

**设置 → 关于与更新** 展示当前版本更新内容、贡献者、开源链接，并从 GitHub Releases 检查更新。发现新版本后可下载 Windows 安装器并启动更新；项目和密钥不会被覆盖。

OTA 从 v0.3.0 开始生效；v0.2.0 及更早版本需要手动下载一次新版。

![关于页](docs/screenshots/about.png)

## 工程截图

| 导出：格式 / 声道 / 位置 / 元信息 | 录音转写（深色） |
| --- | --- |
| ![导出设置](docs/screenshots/export.png) | ![录音转写 · 深色](docs/screenshots/transcribe-dark.png) |

| 设置 · 默认模型（浅色） | 设置 · 默认模型（深色） |
| --- | --- |
| ![设置 · 浅色](docs/screenshots/settings-light.png) | ![设置 · 深色](docs/screenshots/settings-dark.png) |

| 项目库（深色） | 主题设置（经典） |
| --- | --- |
| ![library · 深色](docs/screenshots/library-dark.png) | ![主题设置](docs/screenshots/theme.png) |

| 逐句停顿 | 合成进度 |
| --- | --- |
| ![gap](docs/screenshots/gap-editor.png) | ![render](docs/screenshots/rendering.png) |

## 技术栈

- **桌面壳**：Tauri 2.13（Rust）
- **界面**：React 19 + TypeScript + Vite 8
- **动效**：Motion / Framer Motion 的弹簧与布局动效 + View Transitions API + 本机 Amicro 组件（`FadeUp`、`Stagger`、`CountUp`、`TextReveal`）
- **主题**：经典 / 浅色 / 深色三套语义 token；RGB 通道 token 让所有透明叠色随主题变化，`data-theme` 同时用于页面与主题预览卡
- **音频**：Symphonia（MP3 / WAV / FLAC / OGG / M4A 解码）+ Hound（WAV 写入）+ flacenc（FLAC 编码）+ LAME / mp3lame-encoder（MP3 编码）+ id3（ID3v2.4 标签）
- **网络**：Reqwest + SChannel（Windows 原生 TLS，避免 C 工具链依赖）+ Tokio Tungstenite（Edge TTS WebSocket）
- **存储**：本地 JSON 工程 + 本地逐句 WAV 缓存，不依赖云数据库

## 本地启动

### 环境

- Node.js 20+、pnpm 10+
- Rust stable（1.92+）
- Windows：Visual Studio Build Tools（C++ 桌面开发）+ WebView2 Runtime
- 首次运行 Edge TTS 需要联网；其他供应商需要各自的 API Key

### 从源码运行

```powershell
git clone https://github.com/xjhjtz/soundpage.git
cd soundpage
pnpm install
```

### 浏览器设计预览（合成会使用模拟数据）

```powershell
pnpm dev
# http://127.0.0.1:1420
```

浏览器模式用于查看与调整界面，不会真正调用 TTS。右下角会显示 `DESIGN PREVIEW`。

### 运行完整桌面端

```powershell
.\scripts\dev.ps1
```

或：

```powershell
pnpm tauri:dev
```

### 构建与启动

```powershell
# 构建 release（默认只生成 NSIS，不生成 MSI，也不下载 WiX）
.\scripts\build.ps1

# 等价于显式指定 NSIS；工具链使用 %LOCALAPPDATA%\tauri 的本地缓存
.\scripts\build.ps1 --bundles nsis

# 从已构建的 exe 启动（会先复制到普通目录）
.\启动声页.cmd
```

安装包默认会安装到普通目录，不受上述低完整性限制。

## 供应商配置

在应用顶部打开 **语音与接口设置**，选择供应商后填写 API Key / Base URL / 模型。

| 供应商 | 默认 Base URL | 默认 TTS 模型 | 说明 |
| --- | --- | --- | --- |
| Microsoft Edge TTS | — | `edge` | 免密钥。原生 WebSocket 实现，含 Sec-MS-GEC v2 鉴权。 |
| 小米 MiMo | `https://api.xiaomimimo.com/v1` | `mimo-v2.5-tts` | OpenAI 兼容 `chat/completions`，音频在 `message.audio.data`；ASR 同样走 chat/completions。 |
| DeepSeek TTS | `https://api.deepseek.com` | `tts` | `POST /v1/tools/tts`，WAV 直返；不支持语速。 |
| MiniMax Speech | `https://api.minimax.cn` | `speech-2.8-hd` | `POST /v1/t2a_v2`，hex 音频自动解码。 |
| 通义 Qwen | `https://dashscope.aliyuncs.com` | `qwen3-tts-flash` | TTS 与 ASR 端点自动归一化；支持 workspace 专属域名与兼容模式地址。 |
| 智谱 GLM-TTS | `https://open.bigmodel.cn` | `glm-tts` | `POST /api/paas/v4/audio/speech`。 |
| OpenAI 兼容 | `https://api.openai.com/v1` | `gpt-4o-mini-tts` | 标准 `/v1/audio/speech`，可填任意兼容网关。 |

**ASR 支持**：Qwen、MiMo、OpenAI（默认 `qwen3-asr-flash` / `mimo-v2.5-asr` / `whisper-1`，可在设置里修改，也可以在转写对话框里单独挑选）。录音转写与 TTS 供应商互不影响；未配置密钥时会提示到「设置 → 默认模型」填写。

### 密钥存储

密钥保存在本机应用数据目录的 `settings.json` 中，不经过任何中转服务器。当前版本没有接入系统钥匙串，因此是**本机明文 JSON**；请勿在共享电脑上保存生产密钥。

## 音频管线

1. 每句以 `provider + model + voice + text + speed + pitch` 生成 SHA-256 缓存键。
2. 未命中缓存时调用对应 TTS；返回 MP3 / WAV / hex / Base64 / URL 等不同格式，统一解码。
3. Symphonia 解码后混合为单声道，线性重采样到 **24 kHz**，写为逐句 WAV 缓存。
4. 生成或读取片头音乐，按音量、淡入、淡出与时长裁切。
5. 按脚本顺序拼接：每句语音 → 可选提示音频（复制在项目 `assets`）→ 句间静音；忽略最后一句的提示音频与 `pauseAfterMs`，使用项目级 `tailMs` 收尾。
6. 可选峰值归一（约 -1 dBFS），按导出设置写出最终整轨：
   - 格式：**WAV**（16-bit PCM）/ **FLAC**（16-bit 无损压缩）/ **MP3**（24 kHz、128 kbps CBR）；
   - 声道：**单声道**，或**双声道**（左右声道写入同一份混音，即 dual-mono）；
   - 位置：默认写入应用数据目录的 `exports/<项目 ID>/`，也可以选择任意本机文件夹；
   - 元信息：标题（留空取项目标题）、艺术家（留空取 `SoundPage`）、专辑、注释，以及自动写入的编码软件信息。
     WAV 写入 RIFF `LIST / INFO`，FLAC 写入 `VORBIS_COMMENT` 块，MP3 写入 ID3v2.4 标签。

内置片头由 Rust 程序化生成（加法合成 + 延迟混响），无版权音频素材。

## 数据位置

```
%APPDATA%\com.soundpage.studio\soundpage\
  settings.json
  projects\<project-id>.json
  projects\<project-id>\assets\...
  cache\lines\<hash>.wav
  exports\<project-id>\<filename>-<timestamp>.<wav|flac|mp3>
  ↓ 也可以选择任意外部文件夹作为该项目的导出位置
```

删除项目会同时删除它的资产目录与默认导出目录；手动选到其他文件夹的成品不会删除，需要自己清理。

## 目录结构

```
soundpage/
  src/
    App.tsx                 应用状态、自动保存、渲染编排
    components/
      SettingsPage.tsx      设置页：默认模型 / 输入整理 / 外观主题 / 关于与更新
      TranscribeDialog.tsx  录音转写流程
      ModelPickerDialog.tsx TTS / ASR 模型选择器
      ...                   工作台、项目库、时间线、对话框
    amicro/                 本机 Amicro 组件副本
    lib/api.ts              Tauri 命令桥 / 浏览器 mock
    lib/mock.ts             设计预览数据
    lib/theme.ts            主题定义、首帧恢复与 View Transition
    lib/textFormatCore.ts   本地英文输入整理（规则 + 词表分段）
    lib/formatService.ts    本地优先、AI 兜底与失败回退
    styles.css              设计 token 与全部界面样式
  src-tauri/src/
    providers/edge.rs       Edge TTS 原生 WebSocket + 新版 token
    providers/*            其余供应商适配器
    providers/asr.rs        Qwen / MiMo / OpenAI 录音转写
    ai_format.rs            可选的 AI 整理请求与端点
    audio.rs                解码、重采样、合成、逐句缓存写出
    export.rs               WAV / FLAC / MP3 编码、声道展开与元信息
    model_filter.rs         模型能力识别与 TTS / ASR 过滤
    commands.rs             逐句合成、整轨渲染、进度事件
    storage.rs              本地工程与设置持久化
  scripts/                  低完整性工作区下的 dev/build/run 辅助
  .agents/skills/soundpage-dev/  项目开发 skill：架构地图、协议、约束与验证命令
```

## 快捷键

| 快捷键 | 动作 |
| --- | --- |
| `Ctrl/⌘ + Enter` | 生成整轨 |
| `Ctrl/⌘ + S` | 立即保存 |
| `Enter`（在台词框） | 新建下一句并自动交替说话人 |
| `Shift + Enter` | 台词内换行 |

## 已知限制

- MP3 使用 24 kHz / 128 kbps CBR；FLAC 为 16-bit 无损；不内置 M4A / AAC 编码器。双声道为左右相同内容的 dual-mono，不做左右声道分离或声像处理。
- 模型过滤优先参考供应商返回的能力字段与模型名中的 TTS / ASR 关键词；如果供应商使用了完全不含语义的自定义模型名且没有能力字段，可能会被隐藏，此时可在设置里手动输入模型 ID。
- WAV / FLAC / MP3 的内嵌元信息为文本字段（标题、艺术家、专辑、注释），不包含封面图片。FLAC 与 MP3 在应用内试听依赖 WebView2 自带解码能力。
- Edge TTS 使用的是非官方在线朗读接口；微软调整 endpoint 或 token 版本时可能短时失效，接口实现集中在 `providers/edge.rs`。
- MiniMax、Qwen、GLM、MiMo、DeepSeek 的接口格式按 2026-12 文档实现，供应商更新后可在设置中修改 Base URL 与模型，必要时调整对应适配器。
- 录音转写是辅助导入流程，句间切分基于英文标点；导入后请人工校对。
- 浏览器预览模式没有真实音频，仅用于 UI 评审。

## 项目与反馈

- GitHub：<https://github.com/xjhjtz/soundpage>
- 问题反馈：<https://github.com/xjhjtz/soundpage/issues>
- 版本记录：[CHANGELOG.md](CHANGELOG.md)

## 第三方与许可

- 本项目代码：MIT。
- Amicro 组件遵循其 MIT 许可；仅保留本项目实际使用的 `FadeUp`、`Stagger`、`CountUp`、`TextReveal`。
- Outfit 字体许可 SIL Open Font License。
- `flacenc`（Apache-2.0）用于 FLAC 编码，`id3`（MIT）用于 MP3 标签。
- `mp3lame-encoder` / LAME（LGPL-3.0）用于 MP3 编码；再分发二进制时请遵守 LGPL 的相应义务。
