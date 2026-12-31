---
name: soundpage-dev
description: Develop, debug, or extend the SoundPage (声页) desktop listening-material studio at D:\Agent工作区严禁放入任何必要文件\soundpage. Use for SoundPage/声页 v0.6 tasks involving the classic/light/dark themes, TTS or ASR providers, Qwen-Audio-3.1 endpoints, input formatting, prompt audio between lines, audio rendering/export, settings copy, the Tauri/Rust backend, React UI, or browser mock preview. Trigger on 声页, soundpage, SoundPageStudio, qwen-audio-3.1, qwen3-asr-flash, 提示音频, 输入整理, 主题, 深色, 浅色.
---

# SoundPage development map

**Iron Law:** Read this map first, then only the files for the task. Never print `settings.json` or API keys; never push, tag, publish, or create a release without explicit user approval.

## Fast commands

Run from the `soundpage` repository root. On this machine `pnpm` may fail under the DSH sandbox; call the installed bins through `node` instead.

```powershell
# Frontend type-check + build
node node_modules/typescript/bin/tsc -b --pretty false
node node_modules/vite/bin/vite.js build

# Local formatter tests (7 cases, uses src/lib/english-words.txt)
node tests/textFormatCore.test.ts

# Rust unit tests (run inside src-tauri)
cargo test --lib --message-format short

# Browser preview (mock data only, does not touch real app data)
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173
# Optional quick dev UI: http://127.0.0.1:1420
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 1420

# Desktop build on this machine (writes outside workspace; request approval if denied)
$env:CARGO_TARGET_DIR = "$env:LOCALAPPDATA\SoundPageStudio\target"
node node_modules/@tauri-apps/cli/tauri.js build
```

Real app data lives at `%APPDATA%\com.soundpage.studio\soundpage`; never edit it during design work. Browser preview state is `localStorage["soundpage.preview.v1"]`.

## Read only what you need

| Task | Read these first |
|---|---|
| UI / theme / copy | `src/lib/theme.ts`, `src/components/SettingsPage.tsx`, `src/components/ProjectLibrary.tsx`; theme CSS is the **v0.6 block at the end of** `src/styles.css` (classic tokens near the top; do not read all 8k lines) |
| Workspace / script rows | `src/components/Workspace.tsx`, `src/components/ScriptEditor.tsx`, `src/components/TimelineDock.tsx`, `src/components/Inspector.tsx` |
| ASR / model picker / provider URLs | `src-tauri/src/providers/asr.rs`, `src-tauri/src/providers/qwen.rs`, `src-tauri/src/commands.rs` (`list_provider_models`, `models_endpoint`), `src/components/ModelPickerDialog.tsx`, `TranscribeDialog.tsx` |
| Local text formatting + AI fallback | `src/lib/textFormatCore.ts`, `src/lib/textFormat.ts`, `src/lib/formatService.ts`, `tests/textFormatCore.test.ts`, `src-tauri/src/ai_format.rs` |
| Prompt audio import / order / render | `src-tauri/src/models.rs` (`PromptAudio`), `src-tauri/src/audio.rs` (`ComposeLine`, `compose`, `read_prompt_audio`), `src-tauri/src/commands.rs` (`import_prompt_audio`, `render_project_inner`), `src/components/ScriptEditor.tsx`, `src/components/Workspace.tsx`, `src/components/TimelineDock.tsx` |
| Settings / about / updates copy | `src/components/SettingsPage.tsx`, `AboutView.tsx`, `src/lib/releases.ts`, `CHANGELOG.md` |
| API bridge / preview mocks | `src/lib/api.ts`, `src/lib/mock.ts`, `src/lib/types.ts` |

## Architecture in one page

- **Desktop:** Tauri 2.13 + Rust. `src-tauri/src/lib.rs` registers commands. Frontend only talks to `lib/api.ts`, which invokes Rust in desktop or calls `lib/mock.ts` in browser.
- **Data:** `models.rs` defines camelCase JSON structs (`#[serde(rename_all = "camelCase", default)]` for optional additions), provider catalog (built-in models/voices), seed projects. `storage.rs` reads/writes `settings.json` and `projects/<id>.json`; project assets are `projects/<id>/assets`. `settings.json` contains API keys — inspect only booleans/IDs, never dump it.
- **Audio:** everything is 24 kHz mono `f32`; `audio::compose` order is intro → for each line: line samples → optional prompt clip → pause → tail. `render_project_inner` trims TTS edges, then mixes with `normalize_peak`.
- **Audio cache:** `line_hash` hashes provider, model, voice, text, ssml, speed, pitch. Editing a line invalidates its hash automatically; `line.audio` is only a cache reference. Prompt audio is not part of the line hash and is read fresh at render time.
- **Providers:** `providers/mod.rs` dispatch for TTS; `providers/asr.rs` handles ASR. `providers/qwen.rs` has Qwen TTS endpoint normalization. `ai_format.rs` is only the optional AI fallback for text cleanup.
- **State flow:** `App.tsx` owns projects, global settings, theme (View Transition), OTA state and autosave. `Workspace.tsx` maps script edits to `onProjectChange`; `ScriptEditor.tsx` is presentational line UI; `TimelineDock.tsx` computes visual durations; `Inspector.tsx` edits per-project audio settings.
- **Theme CSS:** classic is the original warm-paper palette (`[data-theme="classic"]` near top). Light/dark v0.6 tokens + rounded geometry live at the bottom after `v0.6 · light / dark themes`. Theme values are `classic | light | dark`; UI labels are 经典 / 浅色 / 深色.

## v0.6 invariants (do not regress)

1. **Classic one family; light/dark another.** Light and dark share neutral surfaces, larger rounded corners, and modern sans headings. Dark surfaces stay neutral charcoal/black — never tint the whole theme navy/blue. The single interactive accent is indigo (`--accent`) used sparingly.
2. **Functional colour is required.** Female = rose, male = teal/mint, narrator = warm gold, single = slate blue. Status: `--ok` green = ready; `--danger` red = off/error; amber = warning. These are intentionally colour-coded (the user explicitly rejected pure grayscale and rejected navy-tinted "black"). No multi-coloured decorative top strips on project cards or voice cards; `.sp-project-card::before` and voice-card top borders are removed. Speaker colours live on tokens, timeline blocks and subtle card tints.
3. **No repeated or ornamental copy.** One check-update action in `AboutView` (footer meta). Do not re-add "重新检查" inside the current-version state. Avoid stacked reassurance lines ("密钥只…", "所有请求…", "数据保存在本机") in more than one place per pane; no View-Transition / token explainer cards. No marketing sentences or bilingual all-caps eyebrow labels unless functional.
4. **ASR protocols.** Qwen3-ASR-Flash: OpenAI-compatible `/compatible-mode/v1/chat/completions` with `input_audio` + top-level `asr_options`; fallback to DashScope native `/api/v1/services/aigc/multimodal-generation/generation` using `content: [{ "audio": dataUrl }]` and `parameters.asr_options`. MiMo: `/v1/chat/completions` with `input_audio` and `asr_options.language`; MiMo does **not** use `/audio/transcriptions`. Only generic OpenAI uses multipart `/audio/transcriptions`.
5. **Qwen endpoints.** Strip `/compatible-mode/v1` before native TTS calls; route Qwen TTS to `/api/v1/services/audio/tts/SpeechSynthesizer` (3.1) or `/api/v1/services/aigc/multimodal-generation/generation`; chat/ASR/model-list alias to `origin/compatible-mode/v1/...`. Accept base host, `/api/v1`, `/compatible-mode/v1`, or a full endpoint. `list_provider_models` must **merge built-in models** first; `/models` omits qwen-audio-3.1, which is otherwise manually callable.
6. **Input formatting is off by default.** `AppSettings.formatting.enabled = false`. Local algorithm (TS, synchronous) runs on textarea `focusout`/blur: punctuation/casing/spacing/contractions + dictionary segmentation (`astudent → a student`, `iamastudent → I am a student.`). It skips lines containing `ssml` to protect offsets. AI is only called if `needsAi` is true (unknown lowercase word), `aiFallback` is on, and provider has a key. AI failure returns local text. Default AI config is DeepSeek `deepseek-chat` (verified working); Qwen `qwen-plus` may be quota-gated.
7. **Prompt audio between lines.** `ScriptLine.promptAudio?: {path,name,durationMs,gainDb}`. UI button `提示音频` sits in every inter-line gap; imported clip copied to project assets. Playback order: line → prompt → `pauseAfterMs` → next line. Last line's prompt is ignored. Duplicating a project clears prompt refs. Timeline shows separate `.sp-segment.is-cue` and `.is-gap`; total duration includes prompt. `ComposeLine.prompt` is optional; audio tests cover order and pause.

## Recipes

### Add or change a persisted field
1. Rust struct in `models.rs`: `#[serde(default)]` + update every literal constructor (`seed`, `storage.rs` create project, helpers/test fixtures).
2. TS interface in `src/lib/types.ts` (camelCase).
3. Mock defaults/migration in `src/lib/mock.ts` (remember `readState()` migration for old localStorage).
4. New command: `commands.rs`, register in `lib.rs`, wrapper in `api.ts`, browser mock in `mock.ts`.
5. Use frontend state via `onProjectChange` or settings draft; verify build + browser preview.

### Add a theme / UI tweak
- Edit tokens at the bottom of `styles.css` (v0.6 block) so they override both legacy v0.5 blocks. Browser preview theme cards are `sp-theme-card`; test all `classic`, `light`, `dark` plus settings / library / workspace / cue clip.
- Changing a label also change `src/lib/theme.ts` and `SettingsPage.tsx` appearance copy; don't say monochrome-only.
- Use `node node_modules/vite/bin/vite.js build` then hard-refresh/preview; `vite preview` serves `dist` and does not hot reload.

### Add a provider endpoint variant
- Endpoint helpers live in `providers/qwen.rs` (TTS), `providers/asr.rs` (ASR), `ai_format.rs` (chat cleanup), `commands.rs::models_endpoint` (model list). Add unit tests for each accepted base URL form.

### Test the real desktop
- `src-tauri/target` default is OK for `cargo check/test`; Tauri release/bundle on this machine uses `%LOCALAPPDATA%\SoundPageStudio\target`. The installed app/staged exe live under `%LOCALAPPDATA%\声页` or `%LOCALAPPDATA%\SoundPageStudio\app`. Do not overwrite user projects/settings. If UI automation/file dialog is needed, prefer a disposable project.

## Anti-patterns

- Reading `src/styles.css` end-to-end (8k lines); use class names from the TSX and grep for the selector.
- Dumping `settings.json`, API keys, request headers or full base64 audio into logs/tool results.
- Turning light/dark into pure grayscale or into a blue-tinted theme; user feedback rejected both. Keep neutral surfaces + purposeful rose/teal/gold + green/red status + restrained indigo accent.
- Putting decorative multicolour bars back on project cards / voice cards; speaker colours belong to speaker tokens + timeline.
- Returning AI-formatted text on top of local output or losing local result when AI errors.
- Forgetting `Builtin` merge or old endpoint shapes for Qwen; Qwen `/models` does not list workspace-only `qwen-audio-3.1` models.
- Editing text on SSML-tagged lines automatically (offset corruption).
- `git push`, tag, release or overwrite installed release artifacts without explicit approval. Leave changes local and report generated builds.

## Verify before finish

```powershell
node tests/textFormatCore.test.ts                 # local formatter
node node_modules/typescript/bin/tsc -b --pretty false
node node_modules/vite/bin/vite.js build
Set-Location src-tauri; cargo test --lib --message-format short; Set-Location ..
git diff --check
```

Manual browser preview checks: default formatting off → toggle/save → blur `i am astudent` becomes `I am a student.`; prompt clip chip + timeline cue visible; About has one `检查更新/重新检查` action; theme switch persists; window 1440x940 shows no overflow. For desktop: after building, verify real ASR with user's configured Qwen key and a short WAV; MiMo may return 402 insufficient balance (report the error, not a code bug).
