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
| [SoundPage_0.4.1_x64-setup.exe](https://github.com/xjhjtz/soundpage/releases/latest/download/SoundPage_0.4.1_x64-setup.exe) | **推荐**。安装到系统，创建开始菜单入口，包含 WebView2 引导。 |
| [SoundPage_0.4.1_x64-portable.zip](https://github.com/xjhjtz/soundpage/releases/latest/download/SoundPage_0.4.1_x64-portable.zip) | 便携版。解压后运行 `soundpage.exe`，不写注册表。 |

- 系统：Windows 10 / 11 x64；需要 WebView2 Runtime（Win11 通常已内置）。
- 当前安装包未做代码签名，Windows SmartScreen 可能出现提示；选择「更多信息 → 仍要运行」。
- 其他平台的构建请从源码执行下方命令。

![workspace](docs/screenshots/workspace.png)

## 能做什么

- **教材式对话合成**：每句独立分配男声 / 女声，也可以切换为单人朗读。
- **句间停顿可调**：逐句暂停 0–4 秒，带预设与“全部设为”；结尾留白单独设置。
- **听力前音乐**：三首原创程序化片头（晨光序曲 / 纸页微风 / 静场提示），也可导入本地 MP3 / WAV / FLAC / OGG / M4A。
- **多项目管理**：项目库、新建、行内重命名、复制、删除、最近编辑、自动保存；每个项目保存自己的脚本、声音设置与导出记录。
- **逐句缓存**：文本、供应商、模型、音色、语速、音调共同决定缓存键；改一句只重合成一句。
- **整轨导出**：按句合成 → 解码为 24 kHz 单声道 → 铺入停顿与前奏 → 峰值归一 → 16-bit WAV。
- **录音转写**：Qwen、MiMo、OpenAI 支持从录音转写英文句子，直接追加到当前脚本。
- **视觉 AI 导入台词**：内置结构化 Prompt。把 Prompt 和教材听力图片一起发给任何支持图片的 AI，再把它返回的 JSON 粘贴/拖回应用，即可预览、替换或追加台词。
- **旁白声部**：独立的 `narrator` 音色，专门处理 “Unit 1 Section A Activity 1b”、“Section B. Listen to each sentence…” 这类考试指令与画外音。
- **逐句供应商**：每一句都可以单独换供应商、模型和音色，也可以回退到项目默认；不满意时可强制重新生成该句。
- **拖拽排序**：改为 Pointer Events，按住句首手柄即可在台词之间拖动排序。
- **精确时间轴**：毫秒播放头，点击或拖动整轨直接 seek；生成时高亮当前句。
- **首尾静音裁剪**：自动裁掉 TTS 句首/句尾静音，保留 40ms 呼吸边界；每句可拖波形微调。
- **可视化 SSML**：右键插入停顿/语速/强调/读法/替换/读音音素小方块；停顿显示在文本实际位置，读音仅 Qwen-Audio-3.1 发送原生 phoneme。
- **Qwen-Audio-3.1-TTS**：支持 workspace 专属域名的 SpeechSynthesizer 端点；模型选择界面会直接向供应商请求模型列表。
- **试听互斥与中断**：句级、前奏、整轨共用停止总线；播放新音频自动暂停旧音频，顶栏可随时停止。
- **OTA 与关于页**：从 GitHub Releases 检查更新、下载安装器；关于页展示版本更新内容与贡献者。
- **7 个语音入口**：Microsoft Edge TTS、小米 MiMo、DeepSeek、MiniMax、通义 Qwen TTS/ASR、智谱 GLM-TTS、任意 OpenAI 兼容网关。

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

在设置里把 Qwen 的 Base URL 填成 workspace 专属域名；旧的 `qwen3-tts-flash` 仍走 multimodal-generation。点击「从供应商请求模型列表…」会直接请求供应商的 `/models` 端点，失败才回退内置列表。

![模型选择](docs/screenshots/model-picker.png)

## 试听互斥

句级试听、前奏和整轨播放共享停止总线。播放任意新音频时，其他音频会自动暂停；正在播放的句子按钮变成暂停图标，顶栏会出现「停止试听」。

## 关于与 OTA

侧栏 **关于与更新** 展示当前版本更新内容、贡献者、开源链接，并从 GitHub Releases 检查更新。发现新版本后可下载 Windows 安装器并启动更新；项目和密钥不会被覆盖。

OTA 从 v0.3.0 开始生效；v0.2.0 及更早版本需要手动下载一次新版。

![关于页](docs/screenshots/about.png)

## 工程截图

| 项目库 | 声音与接口 |
| --- | --- |
| ![library](docs/screenshots/library.png) | ![settings](docs/screenshots/settings.png) |

| 逐句停顿 | 合成进度 |
| --- | --- |
| ![gap](docs/screenshots/gap-editor.png) | ![render](docs/screenshots/rendering.png) |

## 技术栈

- **桌面壳**：Tauri 2.13（Rust）
- **界面**：React 19 + TypeScript + Vite 8
- **动效**：Motion / Framer Motion + 本机 Amicro 组件（`FadeUp`、`Stagger`、`CountUp`、`TextReveal`）
- **音频**：Symphonia（MP3 / WAV / FLAC / OGG / M4A 解码）+ Hound（WAV 写入）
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
# 构建 release，输出目录在 %LOCALAPPDATA%\SoundPageStudio\target
.\scripts\build.ps1

# 或只生成 Windows 安装包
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
| 小米 MiMo TTS | `https://api.xiaomimimo.com/v1` | `mimo-v2.5-tts` | OpenAI 兼容 `chat/completions`，音频在 `message.audio.data`。 |
| DeepSeek TTS | `https://api.deepseek.com` | `tts` | `POST /v1/tools/tts`，WAV 直返；不支持语速。 |
| MiniMax Speech | `https://api.minimax.cn` | `speech-2.8-hd` | `POST /v1/t2a_v2`，hex 音频自动解码。 |
| 通义 Qwen | `https://dashscope.aliyuncs.com` | `qwen3-tts-flash` | DashScope multimodal generation；ASR 使用 Qwen3-ASR。 |
| 智谱 GLM-TTS | `https://open.bigmodel.cn` | `glm-tts` | `POST /api/paas/v4/audio/speech`。 |
| OpenAI 兼容 | `https://api.openai.com/v1` | `gpt-4o-mini-tts` | 标准 `/v1/audio/speech`，可填任意兼容网关。 |

**ASR 支持**：Qwen、MiMo、OpenAI。录音转写会优先使用当前供应商；未配置密钥或供应商不支持时，界面会提示切换。

### 密钥存储

密钥保存在本机应用数据目录的 `settings.json` 中，不经过任何中转服务器。当前版本没有接入系统钥匙串，因此是**本机明文 JSON**；请勿在共享电脑上保存生产密钥。

## 音频管线

1. 每句以 `provider + model + voice + text + speed + pitch` 生成 SHA-256 缓存键。
2. 未命中缓存时调用对应 TTS；返回 MP3 / WAV / hex / Base64 / URL 等不同格式，统一解码。
3. Symphonia 解码后混合为单声道，线性重采样到 **24 kHz**，写为逐句 WAV 缓存。
4. 生成或读取片头音乐，按音量、淡入、淡出与时长裁切。
5. 按脚本顺序拼接句子与句间静音，忽略最后一句的 `pauseAfterMs`，使用项目级 `tailMs` 收尾。
6. 可选峰值归一（约 -1 dBFS），输出 **16-bit / 24 kHz / mono WAV**。

内置片头由 Rust 程序化生成（加法合成 + 延迟混响），无版权音频素材。

## 数据位置

```
%APPDATA%\com.soundpage.studio\soundpage\
  settings.json
  projects\<project-id>.json
  projects\<project-id>\assets\...
  cache\lines\<hash>.wav
  exports\<project-id>\<filename>-<timestamp>.wav
```

删除项目会同时删除它的资产目录与导出目录。

## 目录结构

```
soundpage/
  src/
    App.tsx                 应用状态、自动保存、渲染编排
    components/             工作台、项目库、设置、时间线
    amicro/                 本机 Amicro 组件副本
    lib/api.ts              Tauri 命令桥 / 浏览器 mock
    lib/mock.ts             设计预览数据
    styles.css              设计 token 与全部界面样式
  src-tauri/src/
    providers/edge.rs       Edge TTS 原生 WebSocket + 新版 token
    providers/*            其余供应商适配器
    providers/asr.rs        Qwen / MiMo / OpenAI 录音转写
    audio.rs                解码、重采样、合成、WAV 写出
    commands.rs             逐句合成、整轨渲染、进度事件
    storage.rs              本地工程与设置持久化
  scripts/                  低完整性工作区下的 dev/build/run 辅助
```

## 快捷键

| 快捷键 | 动作 |
| --- | --- |
| `Ctrl/⌘ + Enter` | 生成整轨 |
| `Ctrl/⌘ + S` | 立即保存 |
| `Enter`（在台词框） | 新建下一句并自动交替说话人 |
| `Shift + Enter` | 台词内换行 |

## 已知限制

- 当前只导出 WAV，不内置 MP3 / M4A 编码器；如需压缩可在导出后交给 ffmpeg。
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



