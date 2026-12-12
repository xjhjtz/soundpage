use crate::providers::SynthRequest;
use base64::Engine;
use reqwest::header::{HeaderValue, CONNECTION, ORIGIN, PRAGMA, USER_AGENT};
use sha2::{Digest, Sha256};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::Message;
use uuid::Uuid;

const TRUSTED_CLIENT_TOKEN: &str = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM_FULL_VERSION: &str = "143.0.3650.75";
const ORIGIN_EXTENSION: &str = "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold";
const COPYRIGHT_PREFIX: &[u8] = b"Copyright (C) Microsoft Corporation. All rights reserved.";
const WSS_BASE: &str =
    "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
const WINDOWS_EPOCH_OFFSET: u64 = 11_644_473_600;

const CS64_COEFFICIENTS: [(u32, u32); 14] = [
    (0xE82E91B1, 0xB32700D0),
    (0x44DE24C6, 0x88DFF51D),
    (0x3BEB65BC, 0x29514038),
    (0xC89C5933, 0xB328CBDF),
    (0x8D1EC211, 0xD405B4D5),
    (0x314EF5D5, 0x26E55F3C),
    (0xE92491B1, 0x607801C6),
    (0xF0A5B9D5, 0x82B2C1FB),
    (0x06064CF3, 0xFA51A3DA),
    (0xDA79FA60, 0x207CC464),
    (0xBED20560, 0x3C3C74F3),
    (0x89F9C9F8, 0xD2D14B61),
    (0x35FA38C6, 0xBB04A2C1),
    (0xCB49E3C6, 0xC5626167),
];

/// Native Edge Read Aloud client using the current `api.msedgeservices.com`
/// endpoint and Sec-MS-GEC v2 tokens. Returns an MP3 byte stream.
pub async fn synthesize(req: &SynthRequest) -> Result<Vec<u8>, String> {
    let voice = if req.voice.trim().is_empty() {
        "en-GB-SoniaNeural"
    } else {
        req.voice.trim()
    };
    let connection_id = Uuid::new_v4().simple().to_string();
    let token = sec_ms_gec_v2()?;
    let url = format!(
        "{WSS_BASE}?TrustedClientToken={TRUSTED_CLIENT_TOKEN}&ConnectionId={connection_id}&Sec-MS-GEC={token}&Sec-MS-GEC-Version=2-{CHROMIUM_FULL_VERSION}"
    );

    let mut request = url
        .into_client_request()
        .map_err(|e| format!("Edge TTS 请求构造失败：{e}"))?;
    let headers = request.headers_mut();
    headers.insert(
        USER_AGENT,
        HeaderValue::from_static(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
        ),
    );
    headers.insert(ORIGIN, HeaderValue::from_static(ORIGIN_EXTENSION));
    headers.insert(PRAGMA, HeaderValue::from_static("no-cache"));
    headers.insert(CONNECTION, HeaderValue::from_static("Upgrade"));
    headers.insert("Cache-Control", HeaderValue::from_static("no-cache"));
    headers.insert(
        "Accept-Language",
        HeaderValue::from_static("en-US,en;q=0.9"),
    );
    headers.insert(
        "Cookie",
        HeaderValue::from_str(&format!("muid={};", random_hex(16)))
            .map_err(|e| format!("Edge TTS Cookie 构造失败：{e}"))?,
    );

    let (mut ws, _) = tokio::time::timeout(
        Duration::from_secs(15),
        tokio_tungstenite::connect_async(request),
    )
    .await
    .map_err(|_| "Edge TTS 连接超时".to_string())?
    .map_err(|e| format!("Edge TTS 连接失败（服务可能临时不可用）：{e}"))?;

    let date = http_date();
    let config = format!(
        "X-Timestamp:{date}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{{\"context\":{{\"synthesis\":{{\"audio\":{{\"metadataoptions\":{{\"sentenceBoundaryEnabled\":false,\"wordBoundaryEnabled\":true}},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}}}}}"
    );
    let lang = language_from_voice(voice);
    let ssml = req
        .ssml
        .clone()
        .unwrap_or_else(|| build_ssml(&req.text, voice, &lang, req.speed, req.pitch));
    let content = format!(
        "X-RequestId:{connection_id}\r\nX-Timestamp:{date}\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n{ssml}"
    );

    use futures_util::{SinkExt, StreamExt};
    ws.send(Message::Text(config.into()))
        .await
        .map_err(|e| format!("Edge TTS 配置发送失败：{e}"))?;
    ws.send(Message::Text(content.into()))
        .await
        .map_err(|e| format!("Edge TTS 文本发送失败：{e}"))?;

    let mut audio: Vec<u8> = Vec::new();
    let deadline = tokio::time::Instant::now() + Duration::from_secs(90);
    loop {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            return Err("Edge TTS 合成超时".into());
        }
        let message = tokio::time::timeout(remaining, ws.next())
            .await
            .map_err(|_| "Edge TTS 等待音频超时".to_string())?
            .ok_or_else(|| "Edge TTS 连接提前关闭".to_string())?
            .map_err(|e| format!("Edge TTS 连接中断：{e}"))?;

        match message {
            Message::Text(text) => {
                let path = header_value(&text, "Path").unwrap_or_default();
                if path.eq_ignore_ascii_case("turn.end") {
                    break;
                }
                if path.eq_ignore_ascii_case("turn.start") {
                    continue;
                }
            }
            Message::Binary(data) => {
                if data.len() < 2 {
                    continue;
                }
                let header_len = u16::from_be_bytes([data[0], data[1]]) as usize;
                let start = 2 + header_len;
                if data.len() > start {
                    audio.extend_from_slice(&data[start..]);
                }
            }
            Message::Close(frame) => {
                if audio.is_empty() {
                    return Err(format!(
                        "Edge TTS 关闭连接（{}）",
                        frame.map(|f| f.reason.to_string()).unwrap_or_default()
                    ));
                }
                break;
            }
            Message::Ping(payload) => {
                let _ = ws.send(Message::Pong(payload)).await;
            }
            _ => {}
        }
    }

    if audio.is_empty() {
        return Err("Edge TTS 未返回音频，请检查网络或稍后重试".into());
    }
    if !(audio.starts_with(b"ID3")
        || audio.starts_with(&[0xff, 0xfb])
        || audio.starts_with(&[0xff, 0xf3]))
    {
        return Err("Edge TTS 返回内容不是有效 MP3".into());
    }
    Ok(audio)
}

fn header_value(message: &str, key: &str) -> Option<String> {
    for line in message.lines() {
        if line.trim().is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':') {
            if name.trim().eq_ignore_ascii_case(key) {
                return Some(value.trim().to_string());
            }
        }
    }
    None
}

fn language_from_voice(voice: &str) -> String {
    let parts: Vec<&str> = voice.split('-').collect();
    if parts.len() >= 2 {
        format!("{}-{}", parts[0], parts[1])
    } else {
        "en-GB".into()
    }
}

fn build_ssml(text: &str, voice: &str, lang: &str, speed: f32, pitch: f32) -> String {
    let escaped = text
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;");
    let rate = ((speed.clamp(0.5, 2.0) - 1.0) * 100.0).round() as i32;
    let pitch_hz = (pitch.clamp(-12.0, 12.0) * 4.0).round() as i32;
    format!(
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='{lang}'><voice name='{voice}'><prosody rate='{rate:+}%' pitch='{pitch_hz:+}Hz'>{escaped}</prosody></voice></speak>"
    )
}

fn random_hex(bytes: usize) -> String {
    use rand::RngCore;
    let mut buf = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut buf);
    buf.iter().map(|b| format!("{b:02X}")).collect()
}

fn http_date() -> String {
    chrono::Utc::now()
        .format("%a %b %d %Y %H:%M:%S GMT+0000 (Coordinated Universal Time)")
        .to_string()
}

fn sec_ms_gec_v2() -> Result<String, String> {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_secs();
    Ok(sec_ms_gec_v2_for_unix(seconds))
}

fn sec_ms_gec_v2_for_unix(seconds: u64) -> String {
    let mut ticks = seconds + WINDOWS_EPOCH_OFFSET;
    ticks -= ticks % 300;
    let ticks = ticks * 10_000_000;
    let suffix = format!("{ticks}{TRUSTED_CLIENT_TOKEN}");

    // SHA-256 of the 57-byte Microsoft copyright prefix + suffix.
    let mut hashed = Vec::with_capacity(COPYRIGHT_PREFIX.len() + suffix.len());
    hashed.extend_from_slice(COPYRIGHT_PREFIX);
    hashed.extend_from_slice(suffix.as_bytes());
    let digest = Sha256::digest(&hashed);
    let digest_hex = digest
        .iter()
        .map(|b| format!("{b:02X}"))
        .collect::<String>();

    let (s0, s1) = cs64_digest(suffix.as_bytes(), &digest);

    let mut cs64 = [0u8; 8];
    cs64[0..4].copy_from_slice(&s0.to_le_bytes());
    cs64[4..8].copy_from_slice(&s1.to_le_bytes());
    let cs64_hex = cs64.iter().map(|b| format!("{b:02X}")).collect::<String>();
    format!("{cs64_hex}-{digest_hex}")
}

fn rol16(value: u32) -> u32 {
    value.rotate_left(16)
}

/// Port of the current edge-tts `_cs64_digest`.
fn cs64_digest(data: &[u8], digest: &[u8]) -> (u32, u32) {
    let key_a = u32::from_le_bytes([digest[0], digest[1], digest[2], digest[3]]) | 1;
    let key_b = u32::from_le_bytes([digest[4], digest[5], digest[6], digest[7]]) | 1;
    let factor = 0x8289_3933u32;
    let factors = [key_a.wrapping_mul(factor), key_b.wrapping_mul(factor)];

    let mut terms: Vec<u32> = Vec::with_capacity(14 + data.len() / 4 + 2);
    let mut offsets: Vec<u32> = Vec::with_capacity(terms.capacity());
    for (index, (coefficient, offset)) in CS64_COEFFICIENTS.iter().enumerate() {
        terms.push(coefficient.wrapping_mul(factors[index % 2]));
        offsets.push(*offset);
    }

    for (index, word) in words_le4_even(data).into_iter().enumerate() {
        let key = if index % 2 == 0 { key_a } else { key_b };
        let mut term = word.wrapping_mul(key);
        let mut offset = rol16(word).wrapping_mul(if index % 2 == 0 {
            0xef05_69fb
        } else {
            0xc317_13db
        });
        if index == 0 {
            term = term.wrapping_add(0xf2f9_0b1a_u32.wrapping_mul(factors[0]));
            offset = offset.wrapping_add(0x0b1a_0000);
        }
        terms.push(term);
        offsets.push(offset);
    }

    let mut swap_acc: u32 = 0;
    let mut swap_last: u32 = 0;
    let mut state: u32 = 0;
    let mut acc: u32 = 0;
    for index in (0..terms.len()).step_by(2) {
        let x = terms[index];
        let y = terms[index + 1];
        let mut t = rol16(offsets[index].wrapping_add(x));
        let mut q = t.wrapping_mul(0x76f5_0f34);
        swap_acc = swap_acc
            .wrapping_add(rol16(q).wrapping_mul(0xc3ef_ea97))
            .wrapping_add(q);
        t = rol16(offsets[index + 1].wrapping_add(y));
        q = t.wrapping_mul(0x1881_ce3c);
        swap_last = rol16(q).wrapping_mul(0x35bd_1ec9).wrapping_add(q);
        swap_acc = swap_acc.wrapping_add(swap_last);

        state = state.wrapping_mul(key_a).wrapping_add(x);
        state = rol16(state).wrapping_mul(0xcf98_b111);
        state = rol16(state).wrapping_mul(0x8708_5b9f);
        state = rol16(state).wrapping_mul(0x12ce_b96d);
        state = rol16(state).wrapping_mul(0x257e_1d83);
        acc = acc.wrapping_add(state);

        let mut t = state.wrapping_mul(key_b).wrapping_add(y);
        t = rol16(t).wrapping_mul(0xa274_16f5);
        t = rol16(t).wrapping_mul(0xd383_96ff);
        state = rol16(rol16(t).wrapping_mul(0x7c93_2b89)).wrapping_mul(0xbfa4_9f69);
        acc = acc.wrapping_add(state);
    }

    (swap_last ^ state, swap_acc ^ acc)
}

fn words_le4_even(data: &[u8]) -> Vec<u32> {
    let mut padded = Vec::with_capacity(data.len() + 5);
    padded.push(0u8);
    padded.extend_from_slice(data);
    while padded.len() % 4 != 0 {
        padded.push(0);
    }
    let mut words: Vec<u32> = padded
        .chunks_exact(4)
        .map(|chunk| u32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
        .collect();
    if words.len() % 2 != 0 {
        words.push(0);
    }
    words
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_is_stable_shape() {
        let token = sec_ms_gec_v2().expect("token");
        let parts: Vec<&str> = token.split('-').collect();
        assert_eq!(parts.len(), 2, "unexpected token: {token}");
        assert_eq!(parts[0].len(), 16);
        assert_eq!(parts[1].len(), 64);
    }

    #[test]
    fn token_matches_official_edge_tts() {
        // Reference values generated by edge-tts 7.3.1 `generate_sec_ms_gec_v2`.
        assert_eq!(
            sec_ms_gec_v2_for_unix(1_700_000_000),
            "2CD23A2CA0B2595A-F3C846C370E05F9CC83ACC5F995C5F5D87A4D0F14CE8936A0F902E64099E38A2"
        );
        assert_eq!(
            sec_ms_gec_v2_for_unix(1_700_000_100),
            "0919602B5750900A-EC9DD394F23CB5635CF62A0E8E24136DCD32B26D10C543B10082E482D7516397"
        );
    }

    /// Network smoke test: `cargo test edge_live -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn edge_live() {
        let req = SynthRequest {
            text: "Good morning. This is a short listening check.".into(),
            voice: "en-GB-SoniaNeural".into(),
            speed: 1.0,
            pitch: 0.0,
            ..SynthRequest::default()
        };
        let bytes = synthesize(&req).await.expect("edge synthesis");
        let samples = crate::audio::decode_audio(&bytes, "mp3").expect("decode edge mp3");
        eprintln!(
            "edge bytes = {}, decoded seconds = {:.2}",
            bytes.len(),
            samples.len() as f32 / crate::audio::SAMPLE_RATE as f32
        );
        assert!(bytes.len() > 2000);
        assert!(samples.len() > crate::audio::SAMPLE_RATE as usize);
    }
}

/// Decode a base64 data URL or raw base64 payload returned by some gateways.
pub fn decode_base64_audio(input: &str) -> Result<Vec<u8>, String> {
    let raw = input
        .split_once("base64,")
        .map(|(_, b)| b)
        .unwrap_or(input)
        .trim();
    base64::engine::general_purpose::STANDARD
        .decode(raw)
        .map_err(|e| format!("Base64 音频解码失败：{e}"))
}
