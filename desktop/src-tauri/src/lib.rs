use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::net::{SocketAddr, TcpStream, UdpSocket};
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::Manager;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopConfig {
    pub mode: String, // "online" | "offline"
    pub server_url: String,
    pub auto_sync: bool,
    pub offline_fallback_cache: bool,
    pub lan_share: bool,
}

impl Default for DesktopConfig {
    fn default() -> Self {
        Self {
            mode: "offline".to_string(),
            server_url: "http://localhost:3000".to_string(),
            auto_sync: true,
            offline_fallback_cache: true,
            lan_share: false,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopRuntimeInfo {
    pub is_desktop: bool,
    pub engine: String,
    pub platform: String,
    pub arch: String,
    pub version: String,
    pub data_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyBackupPayload {
    pub date: String,
    pub project_key: String,
    pub project_name: String,
    pub created_at: String,
    pub card_count: usize,
    pub snapshot: Value,
}

#[derive(Debug, Clone, Serialize)]
pub struct WriteStatus {
    pub ok: bool,
}

fn sanitize_key(raw: &str) -> Result<String, String> {
    let clean: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(80)
        .collect();
    if clean.is_empty() {
        return Err("Invalid project key".to_string());
    }
    Ok(clean)
}

fn validate_http_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
        return Err("Server URL must start with http:// or https://".to_string());
    }
    Ok(trimmed.trim_end_matches('/').to_string())
}

fn ensure_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir)
}

fn atomic_write_bytes(target: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create parent dir: {e}"))?;
    }
    let tmp = target.with_extension("json.tmp");
    fs::write(&tmp, bytes).map_err(|e| format!("Failed to write temp file: {e}"))?;
    fs::rename(&tmp, target).map_err(|e| format!("Failed to commit file atomically: {e}"))?;
    Ok(())
}

#[tauri::command]
fn desktop_get_info(app: tauri::AppHandle) -> Result<DesktopRuntimeInfo, String> {
    let data_dir = ensure_data_dir(&app)?;
    Ok(DesktopRuntimeInfo {
        is_desktop: true,
        engine: "Rust / Tauri v2".to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        data_dir: data_dir.to_string_lossy().to_string(),
    })
}

#[tauri::command]
fn desktop_get_config(app: tauri::AppHandle) -> Result<DesktopConfig, String> {
    let dir = ensure_data_dir(&app)?;
    let path = dir.join("config.json");
    if !path.exists() {
        return Ok(DesktopConfig::default());
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Failed to read config: {e}"))?;
    let parsed: DesktopConfig = serde_json::from_str(&raw).unwrap_or_default();
    Ok(parsed)
}

#[tauri::command]
fn desktop_set_config(app: tauri::AppHandle, config: DesktopConfig) -> Result<DesktopConfig, String> {
    let dir = ensure_data_dir(&app)?;
    let path = dir.join("config.json");
    let normalized_mode = if config.mode == "online" {
        "online".to_string()
    } else {
        "offline".to_string()
    };
    let clean_url = validate_http_url(&config.server_url)?;
    let normalized = DesktopConfig {
        mode: normalized_mode,
        server_url: clean_url,
        auto_sync: config.auto_sync,
        offline_fallback_cache: config.offline_fallback_cache,
        lan_share: config.lan_share,
    };
    let payload =
        serde_json::to_vec_pretty(&normalized).map_err(|e| format!("Serialize error: {e}"))?;
    atomic_write_bytes(&path, &payload)?;
    Ok(normalized)
}

#[tauri::command]
fn desktop_read_workspace(app: tauri::AppHandle) -> Result<Value, String> {
    let dir = ensure_data_dir(&app)?;
    let path = dir.join("workspace.json");
    if !path.exists() {
        return Ok(Value::Array(vec![]));
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Failed to read workspace: {e}"))?;
    let parsed: Value = serde_json::from_str(&raw).unwrap_or_else(|_| Value::Array(vec![]));
    Ok(parsed)
}

#[tauri::command]
fn desktop_write_workspace(
    app: tauri::AppHandle,
    projects: Value,
) -> Result<WriteStatus, String> {
    let dir = ensure_data_dir(&app)?;
    let path = dir.join("workspace.json");
    let payload =
        serde_json::to_vec_pretty(&projects).map_err(|e| format!("Serialize error: {e}"))?;
    atomic_write_bytes(&path, &payload)?;
    Ok(WriteStatus { ok: true })
}

#[tauri::command]
fn desktop_write_daily_backup(
    app: tauri::AppHandle,
    backup: DailyBackupPayload,
) -> Result<WriteStatus, String> {
    let dir = ensure_data_dir(&app)?;
    let key = sanitize_key(&backup.project_key)?;
    let backup_dir = dir.join("backups").join(&key);
    fs::create_dir_all(&backup_dir).map_err(|e| format!("Failed to create backup dir: {e}"))?;

    let date_clean: String = backup
        .date
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '-')
        .take(10)
        .collect();
    if date_clean.is_empty() {
        return Err("Invalid backup date".to_string());
    }
    let file_path = backup_dir.join(format!("{date_clean}.json"));
    let payload =
        serde_json::to_vec_pretty(&backup).map_err(|e| format!("Serialize error: {e}"))?;
    atomic_write_bytes(&file_path, &payload)?;

    // Keep last 7 daily backup files per project
    if let Ok(entries) = fs::read_dir(&backup_dir) {
        let mut files: Vec<PathBuf> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.extension().and_then(|s| s.to_str()) == Some("json"))
            .collect();
        files.sort();
        if files.len() > 7 {
            let excess = files.len() - 7;
            for old_file in files.into_iter().take(excess) {
                let _ = fs::remove_file(old_file);
            }
        }
    }

    Ok(WriteStatus { ok: true })
}

#[tauri::command]
fn desktop_list_daily_backups(
    app: tauri::AppHandle,
    project_key: String,
) -> Result<Vec<DailyBackupPayload>, String> {
    let dir = ensure_data_dir(&app)?;
    let key = sanitize_key(&project_key)?;
    let backup_dir = dir.join("backups").join(&key);
    if !backup_dir.exists() {
        return Ok(vec![]);
    }
    let mut results = Vec::new();
    let entries = fs::read_dir(&backup_dir).map_err(|e| format!("Read dir error: {e}"))?;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.extension().and_then(|s| s.to_str()) == Some("json") {
            if let Ok(raw) = fs::read_to_string(&p) {
                if let Ok(parsed) = serde_json::from_str::<DailyBackupPayload>(&raw) {
                    results.push(parsed);
                }
            }
        }
    }
    results.sort_by(|a, b| b.date.cmp(&a.date));
    Ok(results)
}

#[tauri::command]
fn desktop_list_lan_ips() -> Vec<String> {
    let mut ips = Vec::new();
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(local_addr) = sock.local_addr() {
                let ip = local_addr.ip();
                if ip.is_ipv4() && !ip.is_loopback() {
                    ips.push(ip.to_string());
                }
            }
        }
    }
    ips
}

#[tauri::command]
fn desktop_check_server_health(url: String) -> bool {
    let Ok(clean) = validate_http_url(&url) else {
        return false;
    };
    let without_scheme = clean
        .strip_prefix("https://")
        .or_else(|| clean.strip_prefix("http://"))
        .unwrap_or("");
    let host_port = without_scheme.split('/').next().unwrap_or("");
    if host_port.is_empty() {
        return false;
    }
    let default_port = if clean.starts_with("https://") { 443 } else { 80 };
    let target = if host_port.contains(':') {
        host_port.to_string()
    } else {
        format!("{host_port}:{default_port}")
    };
    if let Ok(mut addrs) = std::net::ToSocketAddrs::to_socket_addrs(&target.as_str()) {
        if let Some(addr) = addrs.next() {
            return TcpStream::connect_timeout(&addr, Duration::from_millis(1200)).is_ok();
        }
    }
    if let Ok(addr) = target.parse::<SocketAddr>() {
        return TcpStream::connect_timeout(&addr, Duration::from_millis(1200)).is_ok();
    }
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            desktop_get_info,
            desktop_get_config,
            desktop_set_config,
            desktop_read_workspace,
            desktop_write_workspace,
            desktop_write_daily_backup,
            desktop_list_daily_backups,
            desktop_list_lan_ips,
            desktop_check_server_health,
        ])
        .run(tauri::generate_context!())
        .expect("error while running FlowBoard Rust desktop application");
}
