use crate::models::{Line, SsmlTag};

fn escape_text(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn escape_attr(value: &str) -> String {
    escape_text(value)
}

fn break_ms(tag: &SsmlTag) -> u32 {
    tag.value
        .parse::<u32>()
        .unwrap_or(400)
        .clamp(40, 10_000)
}

fn wraps(line: &Line) -> Vec<SsmlTag> {
    let length = line.text.chars().count() as u32;
    let mut tags: Vec<SsmlTag> = line
        .ssml
        .iter()
        .filter(|tag| tag.kind != "break")
        .filter(|tag| tag.start < tag.end && tag.end <= length)
        .cloned()
        .collect();
    tags.sort_by(|a, b| a.start.cmp(&b.start).then(b.end.cmp(&a.end)));
    // Keep a well-nested subset; crossed ranges are invalid SSML and are ignored.
    let mut kept: Vec<SsmlTag> = Vec::new();
    let mut active_end = 0;
    for tag in tags {
        if tag.start < active_end && tag.end > active_end {
            continue;
        }
        if tag.start >= active_end {
            active_end = tag.end;
        }
        kept.push(tag);
    }
    kept
}

fn opening(tag: &SsmlTag) -> String {
    match tag.kind.as_str() {
        "prosody" => {
            let rate = tag
                .value
                .parse::<f32>()
                .unwrap_or(1.0)
                .clamp(0.5, 2.0);
            let pitch = tag
                .value2
                .parse::<f32>()
                .unwrap_or(0.0)
                .clamp(-12.0, 12.0);
            let rate_percent = ((rate - 1.0) * 100.0).round() as i32;
            let pitch_hz = (pitch * 4.0).round() as i32;
            format!("<prosody rate='{rate_percent:+}%' pitch='{pitch_hz:+}Hz'>")
        }
        "emphasis" => {
            let level = match tag.value.as_str() {
                "strong" | "reduced" => tag.value.as_str(),
                _ => "moderate",
            };
            format!("<emphasis level='{level}'>")
        }
        "sayAs" => {
            let interpret = match tag.value.as_str() {
                "date" | "time" | "telephone" | "characters" | "cardinal" | "ordinal"
                | "fraction" => tag.value.as_str(),
                _ => "characters",
            };
            format!("<say-as interpret-as='{interpret}'>")
        }
        "sub" => format!("<sub alias='{}'>", escape_attr(&tag.value)),
        _ => String::new(),
    }
}

fn closing(kind: &str) -> &'static str {
    match kind {
        "prosody" => "</prosody>",
        "emphasis" => "</emphasis>",
        "sayAs" => "</say-as>",
        "sub" => "</sub>",
        _ => "",
    }
}

fn segment_body(chars: &[char], start: usize, end: usize, wraps: &[SsmlTag]) -> String {
    let in_segment: Vec<&SsmlTag> = wraps
        .iter()
        .filter(|tag| tag.start as usize >= start && tag.end as usize <= end)
        .collect();
    let mut body = String::new();
    for index in start..=end {
        let mut closing_here: Vec<&&SsmlTag> = in_segment
            .iter()
            .filter(|tag| tag.end as usize == index)
            .collect();
        closing_here.sort_by(|a, b| b.start.cmp(&a.start));
        for tag in closing_here {
            body.push_str(closing(&tag.kind));
        }
        let mut opening_here: Vec<&&SsmlTag> = in_segment
            .iter()
            .filter(|tag| tag.start as usize == index)
            .collect();
        opening_here.sort_by(|a, b| b.end.cmp(&a.end));
        for tag in opening_here {
            body.push_str(&opening(tag));
        }
        if index < end {
            body.push_str(&escape_text(&chars[index].to_string()));
        }
    }
    body
}

/// Build a complete Edge SSML document preserving the visual tags.
///
/// Edge's read-aloud endpoint is stricter than the Azure SSML docs about
/// `<break>` inside `<prosody>`, so breaks split the document into prosody
/// segments with the pause placed between them.
pub fn edge_document(line: &Line, voice: &str, lang: &str, speed: f32, pitch: f32) -> String {
    let chars: Vec<char> = line.text.chars().collect();
    let wraps = wraps(line);
    let mut break_points: Vec<(u32, u32)> = line
        .ssml
        .iter()
        .filter(|tag| tag.kind == "break")
        .map(|tag| (tag.start.min(chars.len() as u32), break_ms(tag)))
        .collect();
    break_points.sort_by_key(|item| item.0);
    break_points.dedup_by_key(|item| item.0);

    let rate = ((speed.clamp(0.5, 2.0) - 1.0) * 100.0).round() as i32;
    let pitch_hz = (pitch.clamp(-12.0, 12.0) * 4.0).round() as i32;
    let mut body = String::new();
    let mut cursor = 0usize;
    for (position, pause) in break_points {
        let end = position.min(chars.len() as u32) as usize;
        if end > cursor {
            body.push_str(&format!(
                "<prosody rate='{rate:+}%' pitch='{pitch_hz:+}Hz'>{}</prosody>",
                segment_body(&chars, cursor, end, &wraps)
            ));
        }
        body.push_str(&format!("<break time='{pause}ms'/>"));
        cursor = end;
    }
    if cursor < chars.len() {
        body.push_str(&format!(
            "<prosody rate='{rate:+}%' pitch='{pitch_hz:+}Hz'>{}</prosody>",
            segment_body(&chars, cursor, chars.len(), &wraps)
        ));
    }
    format!(
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='{lang}'><voice name='{}'>{body}</voice></speak>",
        escape_attr(voice)
    )
}

/// Split a line into provider-local chunks. Breaks become real silence in the
/// mixing pipeline for providers without SSML support, and `<sub>` aliases are
/// spoken instead of the visible text.
pub fn local_chunks(line: &Line) -> Vec<(String, u32)> {
    let chars: Vec<char> = line.text.chars().collect();
    let subs: Vec<&SsmlTag> = line
        .ssml
        .iter()
        .filter(|tag| tag.kind == "sub" && tag.start < tag.end)
        .collect();
    let mut breaks: Vec<(u32, u32)> = line
        .ssml
        .iter()
        .filter(|tag| tag.kind == "break")
        .map(|tag| (tag.start.min(chars.len() as u32), break_ms(tag)))
        .collect();
    breaks.sort_by_key(|item| item.0);

    let mut chunks: Vec<(String, u32)> = Vec::new();
    let mut current = String::new();
    let mut index = 0usize;
    while index < chars.len() {
        for (position, pause) in &breaks {
            if *position as usize == index {
                if !current.trim().is_empty() {
                    chunks.push((current.trim().to_string(), *pause));
                    current.clear();
                }
            }
        }
        if let Some(tag) = subs
            .iter()
            .find(|tag| tag.start as usize == index && index < chars.len())
        {
            let alias = tag.value.trim();
            if alias.is_empty() {
                for ch in &chars[index..(tag.end as usize).min(chars.len())] {
                    current.push(*ch);
                }
            } else {
                current.push_str(alias);
            }
            index = (tag.end as usize).min(chars.len());
            continue;
        }
        current.push(chars[index]);
        index += 1;
    }
    // Breaks at the very end are represented by the line pause, not a chunk.
    for (position, pause) in &breaks {
        if *position as usize >= chars.len() && !current.trim().is_empty() {
            chunks.push((current.trim().to_string(), *pause));
            current.clear();
        }
    }
    if !current.trim().is_empty() {
        chunks.push((current.trim().to_string(), 0));
    }
    if chunks.is_empty() {
        chunks.push((line.text.clone(), 0));
    }
    chunks
}

pub fn has_phoneme(line: &Line) -> bool {
    line.ssml.iter().any(|tag| tag.kind == "phoneme")
}

/// Build the SSML document accepted by Qwen-Audio-TTS. Qwen's phoneme tag is
/// the one place where raw SSML is actually sent to a provider; Edge rejects
/// this document shape, so callers must gate this on the Qwen audio model.
pub fn qwen_document(line: &Line) -> String {
    let chars: Vec<char> = line.text.chars().collect();
    let mut tags: Vec<&SsmlTag> = line
        .ssml
        .iter()
        .filter(|tag| tag.kind == "phoneme" && tag.start < tag.end)
        .filter(|tag| tag.end as usize <= chars.len())
        .collect();
    tags.sort_by_key(|tag| tag.start);

    let mut body = String::new();
    let mut cursor = 0usize;
    for tag in tags {
        let start = tag.start as usize;
        if start < cursor {
            continue;
        }
        body.push_str(&escape_text(&chars[cursor..start].iter().collect::<String>()));
        let alphabet = if tag.value == "py" { "py" } else { "cmu" };
        body.push_str(&format!(
            "<phoneme alphabet='{alphabet}' ph='{}'>{}</phoneme>",
            escape_attr(&tag.value2),
            escape_text(&chars[start..tag.end as usize].iter().collect::<String>())
        ));
        cursor = tag.end as usize;
    }
    body.push_str(&escape_text(&chars[cursor..].iter().collect::<String>()));
    format!("<speak>{body}</speak>")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::Speaker;

    fn line_with(tags: Vec<SsmlTag>) -> Line {
        Line {
            id: "ln".into(),
            speaker: Speaker::Female,
            text: "One, two, three.".into(),
            pause_after_ms: 500,
            audio: None,
            provider_id: None,
            model: None,
            voice: None,
            trim_start_ms: 0,
            trim_end_ms: 0,
            trim_manual: false,
            ssml: tags,
            prompt_audio: None,
        }
    }

    #[test]
    fn edge_document_contains_visual_tags() {
        let line = line_with(vec![
            SsmlTag {
                id: "a".into(),
                kind: "break".into(),
                start: 4,
                end: 4,
                value: "650".into(),
                value2: String::new(),
            },
            SsmlTag {
                id: "b".into(),
                kind: "emphasis".into(),
                start: 0,
                end: 3,
                value: "strong".into(),
                value2: String::new(),
            },
        ]);
        let document = edge_document(&line, "en-GB-SoniaNeural", "en-GB", 1.0, 0.0);
        assert!(document.contains("<break time='650ms'/>"));
        assert!(document.contains("<emphasis level='strong'>"));
        assert!(document.contains("One"));
    }

    #[test]
    fn qwen_document_emits_phoneme() {
        let mut line = line_with(vec![SsmlTag {
            id: "p".into(),
            kind: "phoneme".into(),
            start: 0,
            end: 3,
            value: "cmu".into(),
            value2: "CH UW".into(),
        }]);
        line.text = "Qu Yuan".into();
        let document = qwen_document(&line);
        assert!(document.contains("<phoneme alphabet='cmu' ph='CH UW'>Qu </phoneme>"));
    }

    #[test]
    fn local_chunks_turn_break_into_pause() {
        let line = line_with(vec![SsmlTag {
            id: "a".into(),
            kind: "break".into(),
            start: 4,
            end: 4,
            value: "650".into(),
            value2: String::new(),
        }]);
        let chunks = local_chunks(&line);
        assert_eq!(chunks.len(), 2);
        assert_eq!(chunks[0], ("One,".to_string(), 650));
        assert_eq!(chunks[1].0, "two, three.");
    }
}
