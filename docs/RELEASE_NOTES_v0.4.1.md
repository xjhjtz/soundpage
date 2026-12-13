# 声页 SoundPage v0.4.1

这一版集中解决供应商与试听体验。

## Qwen-Audio-3.1

- 新增 `qwen-audio-3.1-tts-flash`、`qwen-audio-3.1-tts-plus`。
- 这些模型使用独立端点：
  `https://{WorkspaceId}.{region}.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer`
- 在设置里把 Qwen 的 Base URL 改成你的 workspace 专属域名；旧的 `qwen3-tts-flash` 继续走 multimodal-generation。
- 请求会发送 `format: wav`、`sample_rate: 24000`、语速、音高和 `language_hints`。
- 新增 Qwen-Audio-3.1 音色表（Longanhuan / Longanlingxin / Emily / Luna / Ava / Bella / Xunanchuan / Eric / Luca / Brian / David 等）。切换模型会自动收窄音色列表；旧项目里的 Cherry 等旧音色会在合成前自动映射到 Emily/Eric/longanhuan，避免 `InvalidParameter 411`。

## 读音 / 音素

- 在台词上选中单词，右键「读音 / 音素」插入可见小方块。
- 支持 Qwen 的 CMU 音标和拼音字母表，例如：
  `<phoneme alphabet="cmu" ph="CH UW Y W EH N">Qu Yuan</phoneme>`
- 只有 Qwen-Audio-3.1 会发送 `enable_ssml=true` 和真正的 `<phoneme>`；Edge 与其他供应商会保留原文，不会发送可能被拒绝的 SSML。
- 方块可点击编辑音标体系、音素串，或删除。

## 模型选择

- 设置里的「从供应商请求模型列表…」会直接请求供应商 `/models` 端点。
- 支持搜索、重新请求。
- 请求失败时回退内置模型列表，并显示原因。
- Qwen-Audio-3.1 的 workspace 地址提示会随模型选择显示。

## 试听

- 句级、前奏、整轨共用一条音频停止总线。
- 点击正在播放的句子会暂停；顶栏提供「停止试听」。
- 播放新的句子、前奏或整轨时，其他音频自动停止。

## 进度

- 时间轴合成标记按当前句在整轨中的实际开始时间移动，不再把 4%–82% 的粗进度直接当成时间。
- 顶栏改成显示当前句数，例如 `7/18 句`。

## 下载

- **安装版**：`SoundPage_0.4.1_x64-setup.exe`
- **便携版**：`SoundPage_0.4.1_x64-portable.zip`

系统要求：Windows 10 / 11 x64。安装包未做代码签名，SmartScreen 提示时选择「更多信息 → 仍要运行」。


