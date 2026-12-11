# 声页 SoundPage v0.2.0

这一版解决“拿到一张听力教材图片，怎么最快变成可编辑脚本”。

## 新增：视觉 AI 导入台词

- 应用内提供完整的结构化 Prompt，一键复制。
- 把 Prompt 和听力图片一起发给支持图片的 AI，拿回 JSON。
- 支持粘贴、拖入 `.json`、文件选择。
- 导入前预览标题、句数、男女声分布与时长。
- 可替换当前台词或追加到末尾，并可同步更新项目信息。
- 兼容 Markdown 代码块、缺失停顿字段、秒 / 毫秒写法与未标注说话人。

## 下载

- **安装版**：`SoundPage_0.2.0_x64-setup.exe`（推荐）
- **便携版**：`SoundPage_0.2.0_x64-portable.zip`（解压运行 `soundpage.exe`）

系统要求：Windows 10 / 11 x64。安装版会引导安装 WebView2 Runtime；便携版需要系统已有 WebView2。

安装包未做代码签名，Windows SmartScreen 可能提示；选择「更多信息 → 仍要运行」。

## 其他

- 项目、密钥与音频仍只保存在本机。
- 当前导出格式为 WAV；MP3 可在导出后使用 ffmpeg 压缩。
- Edge TTS 已做真实联网合成与整轨导出验证；其他供应商需要填入自己的 API Key。
- 完整配置与已知限制见仓库 README。

## 校验

`SHA256SUMS.txt` 包含安装版与便携版的 SHA-256。
