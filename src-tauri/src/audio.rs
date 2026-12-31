use hound::{SampleFormat, WavSpec, WavWriter};
use std::f32::consts::PI;
use std::io::Cursor;
use std::path::Path;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

pub const SAMPLE_RATE: u32 = 24_000;

pub fn decode_audio(bytes: &[u8], extension_hint: &str) -> Result<Vec<f32>, String> {
    let source = MediaSourceStream::new(Box::new(Cursor::new(bytes.to_vec())), Default::default());
    let mut hint = Hint::new();
    if !extension_hint.is_empty() {
        hint.with_extension(extension_hint);
    }
    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            source,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|e| format!("无法识别音频格式：{e}"))?;
    let mut format = probed.format;
    let track = format
        .tracks()
        .iter()
        .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        .ok_or_else(|| "音频中没有可解码的音轨".to_string())?
        .id;
    let mut decoder = symphonia::default::get_codecs()
        .make(
            &format
                .tracks()
                .iter()
                .find(|t| t.id == track)
                .ok_or_else(|| "音轨缺失".to_string())?
                .codec_params,
            &DecoderOptions::default(),
        )
        .map_err(|e| format!("音频解码器初始化失败：{e}"))?;

    let mut mono: Vec<f32> = Vec::new();
    let mut source_rate = 0u32;
    loop {
        let packet = match format.next_packet() {
            Ok(packet) => packet,
            Err(SymphoniaError::IoError(err))
                if err.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(SymphoniaError::ResetRequired) => break,
            Err(e) => return Err(format!("读取音频帧失败：{e}")),
        };
        if packet.track_id() != track {
            continue;
        }
        match decoder.decode(&packet) {
            Ok(decoded) => {
                let spec = *decoded.spec();
                source_rate = spec.rate;
                let channels = spec.channels.count().max(1);
                let mut sample_buffer = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
                sample_buffer.copy_interleaved_ref(decoded);
                let samples = sample_buffer.samples();
                mono.reserve(samples.len() / channels);
                for frame in samples.chunks(channels) {
                    let sum: f32 = frame.iter().sum();
                    mono.push(sum / channels as f32);
                }
            }
            Err(SymphoniaError::DecodeError(_)) => continue,
            Err(e) => return Err(format!("解码音频失败：{e}")),
        }
    }
    if mono.is_empty() {
        return Err("音频为空".into());
    }
    if source_rate == 0 {
        source_rate = SAMPLE_RATE;
    }
    Ok(resample_linear(&mono, source_rate, SAMPLE_RATE))
}

pub fn read_audio_file(path: &str) -> Result<Vec<f32>, String> {
    let p = Path::new(path);
    let bytes = std::fs::read(p).map_err(|e| format!("读取音频文件失败：{e}"))?;
    let ext = p
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    decode_audio(&bytes, &ext)
}

pub fn duration_ms(samples: &[f32]) -> u32 {
    ((samples.len() as f64 / SAMPLE_RATE as f64) * 1000.0).round() as u32
}

/// Detect silence at the very start and end of a TTS clip.
///
/// This deliberately only touches the edges: pauses inside the sentence are
/// performance, not padding. The detector uses short-time RMS with an adaptive
/// threshold based on the clip's noise floor and its loudest frame. A short
/// cushion is left around speech so breaths and soft onsets survive.
pub fn detect_edge_trim(samples: &[f32]) -> (u32, u32) {
    const FRAME_MS: u32 = 10;
    let frame_len = (SAMPLE_RATE / 1000 * FRAME_MS) as usize;
    if samples.len() < frame_len * 3 {
        return (0, 0);
    }
    let frames = samples.len().div_ceil(frame_len);
    let mut levels = Vec::with_capacity(frames);
    for frame in 0..frames {
        let start = frame * frame_len;
        let end = (start + frame_len).min(samples.len());
        let slice = &samples[start..end];
        if slice.is_empty() {
            levels.push(0.0);
            continue;
        }
        let sum: f32 = slice.iter().map(|sample| sample * sample).sum();
        levels.push((sum / slice.len() as f32).sqrt());
    }

    let peak = levels
        .iter()
        .copied()
        .fold(0.0_f32, |acc, value| acc.max(value));
    if peak < 1e-4 {
        return (0, 0);
    }

    let mut sorted = levels.clone();
    sorted.sort_by(f32::total_cmp);
    let noise_floor = sorted[(sorted.len() / 10).min(sorted.len() - 1)];
    let threshold = (peak * 0.008).max(noise_floor * 2.2).max(0.00035);
    let first = levels.iter().position(|level| *level > threshold);
    let last = levels.iter().rposition(|level| *level > threshold);
    let (Some(first), Some(last)) = (first, last) else {
        return (0, 0);
    };

    let padding_ms = 40;
    let start = (first as u32 * FRAME_MS).saturating_sub(padding_ms);
    let end = ((frames - 1 - last) as u32 * FRAME_MS).saturating_sub(padding_ms);
    let raw = duration_ms(samples);
    if start + end + 100 >= raw {
        return (0, 0);
    }
    (start, end)
}

/// Clamp manual edge trims so the result always keeps a tiny audible core.
pub fn clamp_edge_trim(samples: &[f32], start_ms: u32, end_ms: u32) -> (u32, u32) {
    let raw = duration_ms(samples);
    if raw <= 100 {
        return (0, 0);
    }
    let start = start_ms.min(raw.saturating_sub(100));
    let end = end_ms.min(raw.saturating_sub(start + 100));
    (start, end)
}

/// Copy the kept span and apply a short click-free fade at both edges.
pub fn trim_audio(samples: &[f32], start_ms: u32, end_ms: u32) -> Vec<f32> {
    let (start_ms, end_ms) = clamp_edge_trim(samples, start_ms, end_ms);
    let start = (start_ms as usize * SAMPLE_RATE as usize / 1000).min(samples.len());
    let end = samples
        .len()
        .saturating_sub(end_ms as usize * SAMPLE_RATE as usize / 1000)
        .max(start);
    let mut trimmed = samples[start..end].to_vec();
    let fade = ((SAMPLE_RATE as usize * 8) / 1000).min(trimmed.len() / 2);
    if fade > 0 {
        for index in 0..fade {
            let gain = index as f32 / fade as f32;
            trimmed[index] *= gain;
            let tail = trimmed.len() - 1 - index;
            trimmed[tail] *= gain;
        }
    }
    trimmed
}

pub fn write_wav(path: &Path, samples: &[f32]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let spec = WavSpec {
        channels: 1,
        sample_rate: SAMPLE_RATE,
        bits_per_sample: 16,
        sample_format: SampleFormat::Int,
    };
    let mut writer = WavWriter::create(path, spec).map_err(|e| format!("创建 WAV 失败：{e}"))?;
    for &sample in samples {
        let value = (sample.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
        writer
            .write_sample(value)
            .map_err(|e| format!("写入 WAV 失败：{e}"))?;
    }
    writer
        .finalize()
        .map_err(|e| format!("完成 WAV 失败：{e}"))?;
    Ok(())
}

fn resample_linear(input: &[f32], from: u32, to: u32) -> Vec<f32> {
    if from == to || input.is_empty() {
        return input.to_vec();
    }
    let ratio = from as f64 / to as f64;
    let out_len = ((input.len() as f64) / ratio).round().max(1.0) as usize;
    let mut out = Vec::with_capacity(out_len);
    for i in 0..out_len {
        let pos = i as f64 * ratio;
        let idx = pos.floor() as usize;
        let frac = (pos - idx as f64) as f32;
        let a = input.get(idx).copied().unwrap_or(0.0);
        let b = input.get(idx + 1).copied().unwrap_or(a);
        out.push(a + (b - a) * frac);
    }
    out
}

pub fn silence(ms: u32) -> Vec<f32> {
    vec![0.0; ((SAMPLE_RATE as f64 * ms as f64) / 1000.0).round() as usize]
}

pub struct ComposeLine<'a> {
    pub samples: &'a [f32],
    /// Optional prompt clip placed right after the line and before its pause.
    pub prompt: Option<&'a [f32]>,
    pub pause_after_ms: u32,
}

pub struct IntroSpec {
    pub enabled: bool,
    pub source: String,
    pub path: String,
    pub gain_db: f32,
    pub fade_in_ms: u32,
    pub fade_out_ms: u32,
    pub duration_ms: u32,
}

pub fn render_intro(spec: &IntroSpec) -> Result<Option<Vec<f32>>, String> {
    if !spec.enabled {
        return Ok(None);
    }
    let mut samples = if spec.source == "custom" && !spec.path.is_empty() {
        read_audio_file(&spec.path)?
    } else {
        builtin_music(&spec.source, spec.duration_ms.max(3000))
    };
    if spec.duration_ms > 0 {
        let target = ((SAMPLE_RATE as f64 * spec.duration_ms as f64) / 1000.0) as usize;
        samples.resize(target, 0.0);
    }
    let gain = 10f32.powf(spec.gain_db / 20.0);
    for sample in &mut samples {
        *sample *= gain;
    }
    apply_fades(&mut samples, spec.fade_in_ms, spec.fade_out_ms);
    Ok(Some(samples))
}

pub fn compose(
    lines: &[ComposeLine<'_>],
    intro: Option<&[f32]>,
    tail_ms: u32,
    normalize: bool,
) -> Vec<f32> {
    let total: usize = intro.map(|i| i.len()).unwrap_or(0)
        + lines.iter().map(|line| line.samples.len()).sum::<usize>()
        + lines
            .iter()
            .filter_map(|line| line.prompt)
            .map(|prompt| prompt.len())
            .sum::<usize>()
        + lines
            .iter()
            .map(|line| silence(line.pause_after_ms).len())
            .sum::<usize>()
        + silence(tail_ms).len();
    let mut out = Vec::with_capacity(total);
    if let Some(intro) = intro {
        out.extend_from_slice(intro);
    }
    for line in lines {
        out.extend_from_slice(line.samples);
        if let Some(prompt) = line.prompt {
            out.extend_from_slice(prompt);
        }
        out.extend(std::iter::repeat_n(0.0, silence(line.pause_after_ms).len()));
    }
    out.extend(std::iter::repeat_n(0.0, silence(tail_ms).len()));
    if normalize {
        normalize_peak(&mut out, 0.89);
    }
    out
}

/// Decode an imported prompt clip and apply its trim gain with short fades at
/// both edges so concatenation never clicks. The decoded samples are already
/// at the mix sample rate because `read_audio_file` resamples them.
pub fn read_prompt_audio(path: &str, gain_db: f32) -> Result<Vec<f32>, String> {
    let mut samples = read_audio_file(path)?;
    let gain = 10f32.powf(gain_db.clamp(-24.0, 12.0) / 20.0);
    for sample in &mut samples {
        *sample *= gain;
    }
    apply_fades(&mut samples, 6, 12);
    Ok(samples)
}

pub fn normalize_peak(samples: &mut [f32], target: f32) {
    let peak = samples
        .iter()
        .fold(0.0f32, |acc, sample| acc.max(sample.abs()));
    if peak > 0.0001 {
        let gain = target / peak;
        for sample in samples {
            *sample = (*sample * gain).clamp(-1.0, 1.0);
        }
    }
}

fn apply_fades(samples: &mut [f32], fade_in_ms: u32, fade_out_ms: u32) {
    let fade_in = ((SAMPLE_RATE as f64 * fade_in_ms as f64) / 1000.0) as usize;
    let fade_out = ((SAMPLE_RATE as f64 * fade_out_ms as f64) / 1000.0) as usize;
    let len = samples.len();
    for (i, sample) in samples.iter_mut().enumerate() {
        let mut gain = 1.0;
        if fade_in > 0 && i < fade_in {
            gain *= i as f32 / fade_in as f32;
        }
        if fade_out > 0 && i + fade_out > len {
            let remaining = len.saturating_sub(i);
            gain *= remaining as f32 / fade_out as f32;
        }
        *sample *= gain.clamp(0.0, 1.0);
    }
}

pub fn builtin_music(source: &str, duration_ms: u32) -> Vec<f32> {
    let duration = ((SAMPLE_RATE as f64 * duration_ms as f64) / 1000.0) as usize;
    let mut out = match source {
        "drift" => render_drift(duration),
        "hush" => render_hush(duration),
        _ => render_dawn(duration),
    };
    let mut reverb = out.clone();
    apply_echo(&mut reverb, (SAMPLE_RATE as f32 * 0.19) as usize, 0.26, 2);
    for (i, sample) in out.iter_mut().enumerate() {
        *sample = *sample * 0.78 + reverb[i] * 0.22;
    }
    normalize_peak(&mut out, 0.72);
    apply_fades(&mut out, 450, 900);
    out
}

fn render_dawn(len: usize) -> Vec<f32> {
    let mut out = vec![0.0f32; len];
    let chord = [130.81f32, 196.00, 246.94, 329.63];
    for (i, sample) in out.iter_mut().enumerate() {
        let t = i as f32 / SAMPLE_RATE as f32;
        let mut value = 0.0;
        for (index, freq) in chord.iter().enumerate() {
            let detune = 1.0 + index as f32 * 0.0013;
            value += (2.0 * PI * freq * detune * t).sin() * 0.018;
        }
        *sample = value;
    }
    let notes = [
        (0.15, 523.25, 2.0),
        (0.85, 659.25, 1.9),
        (1.55, 783.99, 2.1),
        (2.25, 987.77, 2.4),
        (3.10, 659.25, 2.2),
        (3.85, 783.99, 2.3),
        (4.60, 1046.50, 2.6),
        (5.50, 783.99, 2.4),
        (6.30, 659.25, 2.6),
    ];
    for (start, freq, decay) in notes {
        add_piano(&mut out, start, freq, decay, 0.13);
        add_piano(&mut out, start + 0.012, freq * 2.0, decay * 1.2, 0.028);
    }
    add_pad(&mut out, 0.0, 330.0, 0.012);
    out
}

fn render_drift(len: usize) -> Vec<f32> {
    let mut out = vec![0.0f32; len];
    for (i, sample) in out.iter_mut().enumerate() {
        let t = i as f32 / SAMPLE_RATE as f32;
        let swell = (1.0 - (-t * 0.8).exp()) * (0.8 + 0.2 * (t * 0.35).sin());
        let pad = (2.0 * PI * 146.83 * t).sin() * 0.02
            + (2.0 * PI * 220.0 * t).sin() * 0.014
            + (2.0 * PI * 293.66 * t).sin() * 0.01
            + (2.0 * PI * 369.99 * t).sin() * 0.008;
        let air = pseudo_noise(i as u64) * 0.0025;
        *sample = (pad * swell + air) * 0.9;
    }
    let plucks = [
        (0.5, 587.33, 0.08),
        (1.8, 880.0, 0.06),
        (3.0, 739.99, 0.07),
        (4.4, 587.33, 0.06),
        (5.6, 987.77, 0.05),
        (6.6, 880.0, 0.06),
    ];
    for (start, freq, amp) in plucks {
        add_pluck(&mut out, start, freq, amp);
    }
    out
}

fn render_hush(len: usize) -> Vec<f32> {
    let mut out = vec![0.0f32; len];
    for (i, sample) in out.iter_mut().enumerate() {
        let t = i as f32 / SAMPLE_RATE as f32;
        let drone = (2.0 * PI * 98.0 * t).sin() * 0.014 + (2.0 * PI * 146.83 * t).sin() * 0.009;
        *sample = drone * (1.0 - (-t * 1.2).exp());
    }
    add_chime(&mut out, 0.25, 1046.5, 0.11);
    add_chime(&mut out, 0.28, 1568.0, 0.04);
    add_chime(&mut out, 2.35, 783.99, 0.09);
    add_chime(&mut out, 2.38, 1174.66, 0.035);
    out
}

fn add_piano(out: &mut [f32], start: f32, freq: f32, decay: f32, amp: f32) {
    let start_idx = (start * SAMPLE_RATE as f32) as usize;
    if start_idx >= out.len() {
        return;
    }
    for i in start_idx..out.len() {
        let t = (i - start_idx) as f32 / SAMPLE_RATE as f32;
        if t > 6.0 {
            break;
        }
        let envelope = (1.0 - (-t * 90.0).exp()) * (-t * (1.5 / decay)).exp();
        let tone = (2.0 * PI * freq * t).sin() * 0.62
            + (2.0 * PI * freq * 2.005 * t).sin() * 0.22
            + (2.0 * PI * freq * 3.01 * t).sin() * 0.1
            + (2.0 * PI * freq * 4.02 * t).sin() * 0.045;
        out[i] += (tone * envelope * amp).tanh() * 0.85;
    }
}

fn add_pluck(out: &mut [f32], start: f32, freq: f32, amp: f32) {
    let start_idx = (start * SAMPLE_RATE as f32) as usize;
    for i in start_idx..out.len() {
        let t = (i - start_idx) as f32 / SAMPLE_RATE as f32;
        if t > 4.0 {
            break;
        }
        let env = (1.0 - (-t * 60.0).exp()) * (-t * 1.4).exp();
        let tone = (2.0 * PI * freq * t).sin() + 0.25 * (2.0 * PI * freq * 2.01 * t).sin();
        out[i] += tone * env * amp;
    }
}

fn add_pad(out: &mut [f32], start: f32, freq: f32, amp: f32) {
    let start_idx = (start * SAMPLE_RATE as f32) as usize;
    for i in start_idx..out.len() {
        let t = (i - start_idx) as f32 / SAMPLE_RATE as f32;
        let env = (1.0 - (-t * 0.7).exp()) * (-t * 0.08).exp();
        let vibrato = 1.0 + 0.002 * (2.0 * PI * 0.28 * t).sin();
        out[i] += (2.0 * PI * freq * vibrato * t).sin() * env * amp;
    }
}

fn add_chime(out: &mut [f32], start: f32, freq: f32, amp: f32) {
    let start_idx = (start * SAMPLE_RATE as f32) as usize;
    for i in start_idx..out.len() {
        let t = (i - start_idx) as f32 / SAMPLE_RATE as f32;
        if t > 5.0 {
            break;
        }
        let env = (1.0 - (-t * 120.0).exp()) * (-t * 0.9).exp();
        let tone = (2.0 * PI * freq * t).sin() * 0.75
            + (2.0 * PI * freq * 2.76 * t).sin() * 0.18
            + (2.0 * PI * freq * 5.4 * t).sin() * 0.06;
        out[i] += tone * env * amp;
    }
}

fn apply_echo(samples: &mut [f32], delay: usize, feedback: f32, repeats: usize) {
    if delay == 0 {
        return;
    }
    for repeat in 1..=repeats {
        let offset = delay * repeat;
        if offset >= samples.len() {
            break;
        }
        let gain = feedback.powi(repeat as i32);
        for i in offset..samples.len() {
            samples[i] += samples[i - offset] * gain * 0.18;
        }
    }
}

fn pseudo_noise(seed: u64) -> f32 {
    let mut x = seed
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1442695040888963407);
    x ^= x >> 33;
    x = x.wrapping_mul(0xff51afd7ed558ccd);
    x ^= x >> 33;
    ((x & 0xffff) as f32 / 32768.0) - 1.0
}

pub fn save_generated_preview(path: &Path, source: &str, length_ms: u32) -> Result<u32, String> {
    let samples = builtin_music(source, length_ms);
    write_wav(path, &samples)?;
    Ok(duration_ms(&samples))
}

/// Utility used by tests and the import flow to inspect a local file.
pub fn probe_file_duration(path: &str) -> Result<u32, String> {
    let samples = read_audio_file(path)?;
    Ok(duration_ms(&samples))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builtin_tracks_have_expected_duration() {
        for source in ["dawn", "drift", "hush"] {
            let samples = builtin_music(source, 3000);
            assert_eq!(samples.len(), (SAMPLE_RATE * 3) as usize);
            assert!(samples.iter().any(|s| s.abs() > 0.01));
        }
    }

    #[test]
    fn edge_trim_preserves_speech_and_cushion() {
        let rate = SAMPLE_RATE as usize;
        let mut samples = silence(500);
        for index in 0..rate {
            let phase = 2.0 * PI * 440.0 * index as f32 / SAMPLE_RATE as f32;
            samples.push(phase.sin() * 0.2);
        }
        samples.extend(silence(800));

        let (start, end) = detect_edge_trim(&samples);
        assert!((400..=500).contains(&start), "unexpected start trim {start}");
        assert!((700..=800).contains(&end), "unexpected end trim {end}");

        let trimmed = trim_audio(&samples, start, end);
        let kept = duration_ms(&trimmed);
        assert!((1000..=1200).contains(&kept), "unexpected kept duration {kept}");
    }

    #[test]
    fn edge_trim_keeps_digital_silence_untouched() {
        let samples = silence(1500);
        assert_eq!(detect_edge_trim(&samples), (0, 0));
    }

    #[test]
    fn compose_places_prompt_between_line_and_pause() {
        let line = [0.25_f32; 100];
        let prompt = [0.5_f32; 40];
        let result = compose(
            &[ComposeLine {
                samples: &line,
                prompt: Some(&prompt),
                pause_after_ms: 0,
            }],
            None,
            0,
            false,
        );
        assert_eq!(result.len(), 140);
        assert!(result[..100].iter().all(|sample| *sample == 0.25));
        assert!(result[100..140].iter().all(|sample| *sample == 0.5));
    }

    #[test]
    fn compose_reserves_the_pause_after_a_prompt() {
        let line = [0.25_f32; 100];
        let prompt = [0.5_f32; 40];
        let result = compose(
            &[ComposeLine {
                samples: &line,
                prompt: Some(&prompt),
                pause_after_ms: 10,
            }],
            None,
            0,
            false,
        );
        let pause_len = silence(10).len();
        assert_eq!(result.len(), 100 + 40 + pause_len);
        assert!(result[140..].iter().all(|sample| *sample == 0.0));
    }
}
