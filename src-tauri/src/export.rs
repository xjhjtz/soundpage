//! Final-track export: WAV / FLAC / MP3, mono or stereo, with embedded metadata.

use crate::audio::SAMPLE_RATE;
use crate::models::{ExportChannels, ExportFormat};
use hound::{SampleFormat, WavSpec, WavWriter};
use std::fs;
use std::path::Path;

pub struct ExportMeta<'a> {
    pub title: &'a str,
    pub artist: &'a str,
    pub album: &'a str,
    pub comment: &'a str,
}

pub fn software_name() -> String {
    format!("SoundPage {}", env!("CARGO_PKG_VERSION"))
}

fn to_i16(sample: f32) -> i16 {
    (sample.clamp(-1.0, 1.0) * i16::MAX as f32) as i16
}

/// Expand mono samples into `channels` interleaved channels (dual-mono for stereo).
fn interleave_i16(samples: &[f32], channels: ExportChannels) -> Vec<i16> {
    match channels {
        ExportChannels::Mono => samples.iter().map(|&s| to_i16(s)).collect(),
        ExportChannels::Stereo => {
            let mut out = Vec::with_capacity(samples.len() * 2);
            for &sample in samples {
                let value = to_i16(sample);
                out.push(value);
                out.push(value);
            }
            out
        }
    }
}

pub fn write_audio_export(
    path: &Path,
    samples: &[f32],
    format: ExportFormat,
    channels: ExportChannels,
    meta: &ExportMeta<'_>,
) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("无法创建导出目录：{e}"))?;
    }
    match format {
        ExportFormat::Wav => write_wav(path, samples, channels, meta),
        ExportFormat::Flac => write_flac(path, samples, channels, meta),
        ExportFormat::Mp3 => write_mp3(path, samples, channels, meta),
    }
}

fn write_wav(
    path: &Path,
    samples: &[f32],
    channels: ExportChannels,
    meta: &ExportMeta<'_>,
) -> Result<(), String> {
    let spec = WavSpec {
        channels: channels.count() as u16,
        sample_rate: SAMPLE_RATE,
        bits_per_sample: 16,
        sample_format: SampleFormat::Int,
    };
    let mut writer = WavWriter::create(path, spec).map_err(|e| format!("创建 WAV 失败：{e}"))?;
    for value in interleave_i16(samples, channels) {
        writer
            .write_sample(value)
            .map_err(|e| format!("写入 WAV 失败：{e}"))?;
    }
    writer
        .finalize()
        .map_err(|e| format!("完成 WAV 失败：{e}"))?;
    append_wav_info(path, meta)
}

/// Append a RIFF `LIST / INFO` chunk and keep the RIFF size field up to date.
/// `INAM` (title), `IART` (artist), `IPRD` (album), `ICMT` (comment) and `ISFT`
/// (software) are understood by Windows Explorer and most players.
fn append_wav_info(path: &Path, meta: &ExportMeta<'_>) -> Result<(), String> {
    let mut data = fs::read(path).map_err(|e| format!("读取 WAV 失败：{e}"))?;
    if data.len() < 12 || &data[0..4] != b"RIFF" || &data[8..12] != b"WAVE" {
        return Err("WAV 文件头不完整".into());
    }
    let software = software_name();
    let mut info: Vec<u8> = Vec::new();
    info.extend_from_slice(b"INFO");
    for (tag, value) in [
        ("INAM", meta.title.trim()),
        ("IART", meta.artist.trim()),
        ("IPRD", meta.album.trim()),
        ("ICMT", meta.comment.trim()),
        ("ISFT", software.as_str()),
    ] {
        if value.is_empty() {
            continue;
        }
        let mut bytes = value.as_bytes().to_vec();
        bytes.push(0);
        info.extend_from_slice(tag.as_bytes());
        info.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
        info.extend_from_slice(&bytes);
        if bytes.len() % 2 == 1 {
            info.push(0);
        }
    }
    if info.len() <= 4 {
        return Ok(());
    }
    data.extend_from_slice(b"LIST");
    data.extend_from_slice(&(info.len() as u32).to_le_bytes());
    data.extend_from_slice(&info);
    if info.len() % 2 == 1 {
        data.push(0);
    }
    let riff_size = (data.len() - 8) as u32;
    data[4..8].copy_from_slice(&riff_size.to_le_bytes());
    fs::write(path, data).map_err(|e| format!("写入 WAV 元信息失败：{e}"))?;
    Ok(())
}

fn write_vorbis_comment(out: &mut Vec<u8>, text: &str) {
    out.extend_from_slice(&(text.len() as u32).to_le_bytes());
    out.extend_from_slice(text.as_bytes());
}

/// Build a FLAC `VORBIS_COMMENT` metadata block payload (type 4).
fn vorbis_comment_block(meta: &ExportMeta<'_>) -> Vec<u8> {
    let software = software_name();
    let mut out = Vec::new();
    write_vorbis_comment(&mut out, &software); // vendor string
    let mut comments: Vec<String> = Vec::new();
    let mut push = |key: &str, value: &str| {
        if !value.trim().is_empty() {
            comments.push(format!("{key}={}", value.trim()));
        }
    };
    push("TITLE", meta.title);
    push("ARTIST", meta.artist);
    push("ALBUM", meta.album);
    push("COMMENT", meta.comment);
    push("ENCODER", &software);
    out.extend_from_slice(&(comments.len() as u32).to_le_bytes());
    for comment in &comments {
        write_vorbis_comment(&mut out, comment);
    }
    out
}

fn write_flac(
    path: &Path,
    samples: &[f32],
    channels: ExportChannels,
    meta: &ExportMeta<'_>,
) -> Result<(), String> {
    use flacenc::component::BitRepr;
    use flacenc::error::Verify;

    let pcm: Vec<i32> = samples
        .iter()
        .flat_map(|&sample| {
            let value = to_i16(sample) as i32;
            if channels == ExportChannels::Stereo {
                vec![value, value]
            } else {
                vec![value]
            }
        })
        .collect();
    let channel_count = channels.count();
    let config = flacenc::config::Encoder::default()
        .into_verified()
        .map_err(|e| format!("初始化 FLAC 编码器失败：{e:?}"))?;
    let block_size = config.block_size;
    let source =
        flacenc::source::MemSource::from_samples(&pcm, channel_count, 16, SAMPLE_RATE as usize);
    let mut stream = flacenc::encode_with_fixed_block_size(&config, source, block_size)
        .map_err(|e| format!("FLAC 编码失败：{e}"))?;
    let comment = vorbis_comment_block(meta);
    let block = flacenc::component::MetadataBlockData::new_unknown(4, &comment)
        .map_err(|e| format!("FLAC 元信息无效：{e}"))?;
    stream.add_metadata_block(block);
    let mut sink = flacenc::bitsink::ByteSink::new();
    stream
        .write(&mut sink)
        .map_err(|e| format!("FLAC 写出失败：{e}"))?;
    fs::write(path, sink.as_slice()).map_err(|e| format!("写入 FLAC 失败：{e}"))?;
    Ok(())
}

fn id3_tag(meta: &ExportMeta<'_>) -> Result<Vec<u8>, String> {
    use id3::frame::Comment;
    use id3::TagLike;

    let software = software_name();
    let mut tag = id3::Tag::new();
    if !meta.title.trim().is_empty() {
        tag.set_title(meta.title.trim());
    }
    if !meta.artist.trim().is_empty() {
        tag.set_artist(meta.artist.trim());
    }
    if !meta.album.trim().is_empty() {
        tag.set_album(meta.album.trim());
    }
    if !meta.comment.trim().is_empty() {
        tag.add_frame(Comment {
            lang: "eng".into(),
            description: String::new(),
            text: meta.comment.trim().to_string(),
        });
    }
    // TSSE: software/hardware used for encoding; TENC: encoded by.
    tag.set_text("TSSE", software.clone());
    tag.set_text("TENC", software);
    let mut bytes = Vec::new();
    tag.write_to(&mut bytes, id3::Version::Id3v24)
        .map_err(|e| format!("写入 ID3 元信息失败：{e}"))?;
    Ok(bytes)
}

fn write_mp3(
    path: &Path,
    samples: &[f32],
    channels: ExportChannels,
    meta: &ExportMeta<'_>,
) -> Result<(), String> {
    use mp3lame_encoder::{Builder, Bitrate, FlushNoGap, InterleavedPcm, MonoPcm, Quality};

    let pcm = interleave_i16(samples, channels);
    let mut builder = Builder::new().ok_or_else(|| "初始化 MP3 编码器失败".to_string())?;
    builder
        .set_num_channels(channels.count() as u8)
        .map_err(|e| format!("MP3 声道设置失败：{e}"))?;
    builder
        .set_sample_rate(SAMPLE_RATE)
        .map_err(|e| format!("MP3 采样率设置失败：{e}"))?;
    // MPEG-2 Layer III at 24 kHz: 128 kbps is a solid speech/music balance.
    builder
        .set_brate(Bitrate::Kbps128)
        .map_err(|e| format!("MP3 码率设置失败：{e}"))?;
    builder
        .set_quality(Quality::NearBest)
        .map_err(|e| format!("MP3 质量设置失败：{e}"))?;
    let mut encoder = builder.build().map_err(|e| format!("MP3 编码器启动失败：{e}"))?;
    // LAME writes into caller-provided spare capacity; reserve up front.
    let mut encoded = Vec::new();
    encoded.reserve(mp3lame_encoder::max_required_buffer_size(pcm.len()));
    match channels {
        ExportChannels::Mono => {
            encoder
                .encode_to_vec(MonoPcm(&pcm), &mut encoded)
                .map_err(|e| format!("MP3 编码失败：{e}"))?;
        }
        ExportChannels::Stereo => {
            encoder
                .encode_to_vec(InterleavedPcm(&pcm), &mut encoded)
                .map_err(|e| format!("MP3 编码失败：{e}"))?;
        }
    }
    // Flushing needs its own room for the final MP3 frames.
    encoded.reserve(8 * 1024);
    encoder
        .flush_to_vec::<FlushNoGap>(&mut encoded)
        .map_err(|e| format!("MP3 收尾失败：{e}"))?;
    let mut out = id3_tag(meta)?;
    out.extend_from_slice(&encoded);
    fs::write(path, out).map_err(|e| format!("写入 MP3 失败：{e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::audio;

    fn tone() -> Vec<f32> {
        let count = (SAMPLE_RATE as usize) / 2;
        (0..count)
            .map(|i| {
                let t = i as f32 / SAMPLE_RATE as f32;
                (2.0 * std::f32::consts::PI * 440.0 * t).sin() * 0.4
            })
            .collect()
    }

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(format!("soundpage-export-test-{}-{name}", std::process::id()))
    }

    #[test]
    fn wav_export_roundtrips_with_info_chunk() {
        let path = temp_path("meta.wav");
        let meta = ExportMeta {
            title: "测试标题",
            artist: "SoundPage",
            album: "Unit 1",
            comment: "hello",
        };
        write_audio_export(
            &path,
            &tone(),
            ExportFormat::Wav,
            ExportChannels::Stereo,
            &meta,
        )
        .unwrap();
        let bytes = fs::read(&path).unwrap();
        assert_eq!(&bytes[0..4], b"RIFF");
        assert!(bytes.windows(4).any(|w| w == b"LIST"));
        assert!(bytes.windows(4).any(|w| w == b"INAM"));
        let decoded = audio::decode_audio(&bytes, "wav").unwrap();
        assert!(decoded.len().abs_diff(SAMPLE_RATE as usize / 2) < 8);
        let _ = fs::remove_file(path);
    }

    #[test]
    fn flac_export_is_decodable_and_has_comment_block() {
        let path = temp_path("meta.flac");
        let meta = ExportMeta {
            title: "FLAC Title",
            artist: "SoundPage",
            album: "",
            comment: "note",
        };
        write_audio_export(
            &path,
            &tone(),
            ExportFormat::Flac,
            ExportChannels::Mono,
            &meta,
        )
        .unwrap();
        let bytes = fs::read(&path).unwrap();
        assert_eq!(&bytes[0..4], b"fLaC");
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("TITLE=FLAC Title"));
        assert!(text.contains("ARTIST=SoundPage"));
        assert!(text.contains("COMMENT=note"));
        // STREAMINFO: total samples live in the low 36 bits of the last 8 bytes
        // of the 34-byte block that starts at offset 8.
        let packed = u64::from_be_bytes(bytes[18..26].try_into().unwrap());
        assert_eq!(packed & 0x0f_ffff_ffff, (SAMPLE_RATE as u64) / 2);
        assert!(bytes.len() > 2000);
        let _ = fs::remove_file(path);
    }

    #[test]
    fn mp3_export_starts_with_id3_and_has_audio_frames() {
        let path = temp_path("meta.mp3");
        let meta = ExportMeta {
            title: "MP3 Title",
            artist: "SoundPage",
            album: "Album",
            comment: "note",
        };
        write_audio_export(
            &path,
            &tone(),
            ExportFormat::Mp3,
            ExportChannels::Mono,
            &meta,
        )
        .unwrap();
        let bytes = fs::read(&path).unwrap();
        assert_eq!(&bytes[0..3], b"ID3");
        assert!(bytes.len() > 1000);
        {
            use id3::TagLike;
            let tag = id3::Tag::read_from2(std::io::Cursor::new(&bytes)).unwrap();
            assert_eq!(tag.title(), Some("MP3 Title"));
            assert_eq!(tag.artist(), Some("SoundPage"));
            assert_eq!(tag.album(), Some("Album"));
            assert_eq!(
                tag.comments().next().map(|comment| comment.text.as_str()),
                Some("note")
            );
        }
        let decoded = audio::decode_audio(&bytes, "mp3").unwrap();
        assert!(
            decoded.len().abs_diff(SAMPLE_RATE as usize / 2) < 4000,
            "unexpected decoded length {}",
            decoded.len()
        );
        let _ = fs::remove_file(path);
    }

    #[test]
    fn mp3_stereo_export_is_decodable() {
        let path = temp_path("stereo.mp3");
        let meta = ExportMeta {
            title: "Stereo",
            artist: "",
            album: "",
            comment: "",
        };
        write_audio_export(
            &path,
            &tone(),
            ExportFormat::Mp3,
            ExportChannels::Stereo,
            &meta,
        )
        .unwrap();
        let bytes = fs::read(&path).unwrap();
        let decoded = audio::decode_audio(&bytes, "mp3").unwrap();
        assert!(
            decoded.len().abs_diff(SAMPLE_RATE as usize / 2) < 4000,
            "unexpected decoded length {}",
            decoded.len()
        );
        let _ = fs::remove_file(path);
    }
}
