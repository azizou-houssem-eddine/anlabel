//! Native file dialog commands used by the archive and data-import flows.

use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

const MAX_TEMPLATE_BYTES: u64 = 100 * 1024 * 1024;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenTemplateFileResult {
    pub path: String,
    pub bytes: Vec<u8>,
}

fn file_path_to_pathbuf(file: tauri_plugin_dialog::FilePath) -> Result<PathBuf, String> {
    file.into_path()
        .map_err(|err| format!("Unsupported file path selected: {err}"))
}

fn read_template_file(path: &Path) -> Result<OpenTemplateFileResult, String> {
    let metadata = fs::metadata(path)
        .map_err(|err| format!("Cannot read '{}': {err}", path.display()))?;
    if !metadata.is_file() {
        return Err(format!("'{}' is not a file.", path.display()));
    }
    if metadata.len() > MAX_TEMPLATE_BYTES {
        return Err(format!(
            "Template '{}' is too large ({} bytes, limit {} bytes).",
            path.display(),
            metadata.len(),
            MAX_TEMPLATE_BYTES
        ));
    }
    let bytes = fs::read(path)
        .map_err(|err| format!("Failed to read '{}': {err}", path.display()))?;
    Ok(OpenTemplateFileResult {
        path: path.to_string_lossy().to_string(),
        bytes,
    })
}

fn sanitize_suggested_name(suggested_name: &str) -> String {
    let base = Path::new(suggested_name)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("template.lblz");
    let cleaned: String = base
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || matches!(ch, '_' | '-' | '.' | ' ') {
                ch
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches(['.', ' ']).to_string();
    if trimmed.is_empty() {
        "template.lblz".to_string()
    } else if Path::new(&trimmed).extension().is_none() {
        format!("{trimmed}.lblz")
    } else {
        trimmed
    }
}

fn write_atomic(path: &Path, payload: &[u8]) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| format!("Invalid destination path '{}'.", path.display()))?;
    fs::create_dir_all(parent)
        .map_err(|err| format!("Failed to create '{}': {err}", parent.display()))?;

    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("template.lblz");
    let temp_path = parent.join(format!(
        ".{file_name}.{}.tmp",
        std::process::id()
    ));

    let write_result = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&temp_path)?;
        file.write_all(payload)?;
        file.sync_all()?;
        Ok(())
    })();

    if let Err(err) = write_result {
        let _ = fs::remove_file(&temp_path);
        return Err(format!(
            "Failed to write temporary file '{}': {err}",
            temp_path.display()
        ));
    }

    // Windows `rename` replaces an existing destination atomically in Rust's
    // standard library (MoveFileEx with MOVEFILE_REPLACE_EXISTING).
    if let Err(err) = fs::rename(&temp_path, path) {
        let _ = fs::remove_file(&temp_path);
        return Err(format!("Failed to save '{}': {err}", path.display()));
    }

    Ok(())
}

/// Opens a native picker for `.lblz` / `.anlabel` templates and returns the
/// archive bytes. Cancellation returns `Ok(None)`.
#[tauri::command]
pub async fn open_template_file_dialog(
    app: AppHandle,
) -> Result<Option<OpenTemplateFileResult>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Open Label Template")
        .add_filter("ANLAbel Template", &["lblz", "anlabel"])
        .add_filter("Legacy ANLAbel Template", &["anlabel"])
        .blocking_pick_file();

    let Some(file) = picked else {
        return Ok(None);
    };
    let path = file_path_to_pathbuf(file)?;
    read_template_file(&path).map(Some)
}

/// Opens a native save dialog and atomically writes the archive payload.
/// Cancellation returns `Ok(None)`.
#[tauri::command]
pub async fn save_template_file_dialog(
    app: AppHandle,
    suggested_name: String,
    payload: Vec<u8>,
) -> Result<Option<String>, String> {
    if payload.len() as u64 > MAX_TEMPLATE_BYTES {
        return Err(format!(
            "Template payload is too large ({} bytes, limit {} bytes).",
            payload.len(),
            MAX_TEMPLATE_BYTES
        ));
    }

    let safe_name = sanitize_suggested_name(&suggested_name);
    let picked = app
        .dialog()
        .file()
        .set_title("Save Label Template")
        .set_file_name(&safe_name)
        .add_filter("ANLAbel Template", &["lblz"])
        .blocking_save_file();

    let Some(file) = picked else {
        return Ok(None);
    };
    let mut path = file_path_to_pathbuf(file)?;
    if path.extension().is_none() {
        path.set_extension("lblz");
    }

    write_atomic(&path, &payload)?;
    Ok(Some(path.to_string_lossy().to_string()))
}

/// Opens a native picker for data files and returns the absolute path so the
/// C# engine can stream it. Cancellation returns `Ok(None)`.
#[tauri::command]
pub async fn open_data_file_dialog(app: AppHandle) -> Result<Option<String>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Open Data File")
        .add_filter("Data Files", &["csv", "xlsx", "xls", "xlsm"])
        .add_filter("CSV Files", &["csv"])
        .add_filter("Excel Workbooks", &["xlsx", "xls", "xlsm"])
        .blocking_pick_file();

    let Some(file) = picked else {
        return Ok(None);
    };
    let path = file_path_to_pathbuf(file)?;
    Ok(Some(path.to_string_lossy().to_string()))
}

#[cfg(test)]
mod tests {
    use super::{sanitize_suggested_name, write_atomic};

    #[test]
    fn suggested_name_is_reduced_to_safe_basename() {
        assert_eq!(
            sanitize_suggested_name("../../evil\\name.lblz"),
            "name.lblz"
        );
        assert_eq!(sanitize_suggested_name("my label"), "my label.lblz");
        assert_eq!(sanitize_suggested_name("   "), "template.lblz");
    }

    #[test]
    fn atomic_write_replaces_existing_file() {
        let dir = std::env::temp_dir().join(format!(
            "anlabel-dialog-test-{}",
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let target = dir.join("template.lblz");
        write_atomic(&target, b"first").unwrap();
        write_atomic(&target, b"second").unwrap();
        assert_eq!(std::fs::read(&target).unwrap(), b"second");
        assert!(!dir.join(format!(
            ".template.lblz.{}.tmp",
            std::process::id()
        ))
        .exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
