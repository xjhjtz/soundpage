use crate::models::{UpdateAsset, UpdateInfo};
use crate::storage::AppState;
use serde_json::Value;
use std::path::PathBuf;
use tauri::State;

const LATEST_RELEASE_API: &str = "https://api.github.com/repos/xjhjtz/soundpage/releases/latest";
const RELEASE_DOWNLOAD_PREFIX: &str = "https://github.com/xjhjtz/soundpage/releases/download/";

fn version_parts(value: &str) -> Vec<u64> {
    value
        .trim()
        .trim_start_matches(['v', 'V'])
        .split(['.', '-', '+'])
        .take(3)
        .map(|part| part.parse::<u64>().unwrap_or(0))
        .collect()
}

fn is_newer(latest: &str, current: &str) -> bool {
    let latest = version_parts(latest);
    let current = version_parts(current);
    for index in 0..latest.len().max(current.len()) {
        let a = latest.get(index).copied().unwrap_or(0);
        let b = current.get(index).copied().unwrap_or(0);
        if a != b {
            return a > b;
        }
    }
    false
}

#[tauri::command]
pub async fn check_for_update(state: State<'_, AppState>) -> Result<UpdateInfo, String> {
    let response = state
        .client
        .get(LATEST_RELEASE_API)
        .header(reqwest::header::ACCEPT, "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .send()
        .await
        .map_err(|error| format!("无法连接 GitHub Releases：{error}"))?;

    let status = response.status();
    if !status.is_success() {
        let detail = response
            .text()
            .await
            .unwrap_or_default()
            .chars()
            .take(220)
            .collect::<String>();
        if status == reqwest::StatusCode::FORBIDDEN {
            return Err("GitHub API 暂时限流，请稍后再试。".into());
        }
        return Err(format!("读取 GitHub Release 失败 {status}：{detail}"));
    }

    let release: Value = response
        .json()
        .await
        .map_err(|error| format!("GitHub Release 返回无法解析：{error}"))?;

    let tag = release
        .get("tag_name")
        .and_then(Value::as_str)
        .unwrap_or_default();
    // A missing tag should not look like a newer version.
    let latest_version = tag.trim_start_matches(['v', 'V']).to_string();
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let has_update = !latest_version.is_empty() && is_newer(&latest_version, &current_version);

    let installer = release
        .get("assets")
        .and_then(Value::as_array)
        .and_then(|assets| {
            assets
                .iter()
                .find_map(|asset| {
                    let name = asset.get("name").and_then(Value::as_str)?;
                    if !name.to_ascii_lowercase().ends_with(".exe") {
                        return None;
                    }
                    let url = asset.get("browser_download_url").and_then(Value::as_str)?;
                    if !url.starts_with(RELEASE_DOWNLOAD_PREFIX) {
                        return None;
                    }
                    Some(UpdateAsset {
                        name: name.to_string(),
                        size: asset.get("size").and_then(Value::as_u64).unwrap_or(0),
                        url: url.to_string(),
                    })
                })
                .or_else(|| {
                    assets.iter().find_map(|asset| {
                        let name = asset.get("name").and_then(Value::as_str)?;
                        if !name.to_ascii_lowercase().ends_with(".exe") {
                            return None;
                        }
                        let url = asset.get("browser_download_url").and_then(Value::as_str)?;
                        Some(UpdateAsset {
                            name: name.to_string(),
                            size: asset.get("size").and_then(Value::as_u64).unwrap_or(0),
                            url: url.to_string(),
                        })
                    })
                })
        });

    Ok(UpdateInfo {
        current_version,
        latest_version,
        has_update,
        release_name: release
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or("SoundPage Release")
            .to_string(),
        notes: release
            .get("body")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string(),
        release_url: release
            .get("html_url")
            .and_then(Value::as_str)
            .unwrap_or("https://github.com/xjhjtz/soundpage/releases")
            .to_string(),
        published_at: release
            .get("published_at")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string(),
        installer,
    })
}

#[tauri::command]
pub async fn download_update(
    state: State<'_, AppState>,
    url: String,
    filename: String,
) -> Result<String, String> {
    if !url.starts_with(RELEASE_DOWNLOAD_PREFIX) {
        return Err("更新地址不是声页的 GitHub Release。".into());
    }
    let safe_name: String = filename
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '.' | '-' | '_'))
        .collect();
    let safe_name = if safe_name.to_ascii_lowercase().ends_with(".exe") {
        safe_name
    } else {
        "SoundPage-update-setup.exe".to_string()
    };
    if safe_name.is_empty() {
        return Err("更新文件名不合法。".into());
    }

    let response = state
        .client
        .get(&url)
        .send()
        .await
        .map_err(|error| format!("下载更新失败：{error}"))?;
    if !response.status().is_success() {
        return Err(format!("下载更新失败，HTTP {}", response.status()));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|error| format!("读取更新安装包失败：{error}"))?;
    if bytes.len() < 4 || &bytes[0..2] != b"MZ" {
        return Err("下载到的文件不是有效 Windows 安装包。".into());
    }

    let dir: PathBuf = state.root.join("updates");
    std::fs::create_dir_all(&dir).map_err(|error| format!("创建更新目录失败：{error}"))?;
    let path = dir.join(safe_name);
    std::fs::write(&path, &bytes).map_err(|error| format!("保存更新安装包失败：{error}"))?;
    Ok(path.to_string_lossy().to_string())
}

#[cfg(test)]
mod tests {
    use super::is_newer;

    #[test]
    fn compares_versions() {
        assert!(is_newer("0.3.1", "0.3.0"));
        assert!(is_newer("v1.0.0", "0.9.9"));
        assert!(!is_newer("0.3.0", "0.3.0"));
        assert!(!is_newer("0.2.9", "0.3.0"));
        assert!(!is_newer("", "0.3.0"));
    }
}
