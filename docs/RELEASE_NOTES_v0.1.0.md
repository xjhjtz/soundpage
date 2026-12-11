# 声页 SoundPage v0.1.0

首个公开版本：面向英语教材与考试听力的桌面合成工作台。

## 下载

- **安装版**：`SoundPage_0.1.0_x64-setup.exe`（推荐）
- **便携版**：`SoundPage_0.1.0_x64-portable.zip`（解压运行 `soundpage.exe`）

系统要求：Windows 10 / 11 x64。安装版会引导安装 WebView2 Runtime；便携版需要系统已有 WebView2。

当前安装包未做代码签名，Windows SmartScreen 可能提示；选择「更多信息 → 仍要运行」。

## 亮点

- 七个语音入口：Edge TTS、小米 MiMo、DeepSeek、MiniMax、Qwen TTS/ASR、GLM-TTS、OpenAI 兼容接口。
- 逐句男 / 女声交叉朗读，也可切换为单人；每句独立音色与缓存。
- 句间停顿可视化编辑，支持批量应用与结尾留白。
- 三首原创听力前音乐，支持本地音频导入、音量与淡出。
- 多项目库、自动保存、行内重命名、复制与删除。
- 整轨导出 24 kHz / 16-bit / mono WAV，应用内直接试听。

## 说明

- Edge TTS 已做真实联网合成与整轨导出验证；其他供应商需要填入自己的 API Key。
- API Key 仅保存在本机应用数据目录，未接入系统钥匙串。
- 当前导出格式为 WAV；MP3 可在导出后使用 ffmpeg 压缩。
- 完整配置与已知限制见仓库 README。

## 校验

`SHA256SUMS.txt` 包含安装版与便携版的 SHA-256。
