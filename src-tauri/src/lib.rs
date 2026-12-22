pub mod dialogs;
pub mod sidecar;

use sidecar::EngineClient;
use std::sync::Arc;
use tauri::RunEvent;

#[tauri::command]
async fn print_engine_call(
    engine: tauri::State<'_, Arc<EngineClient>>,
    method: String,
    params: Option<serde_json::Value>,
) -> Result<serde_json::Value, String> {
    let client = Arc::clone(&engine);
    let params = params.unwrap_or_else(|| serde_json::json!({}));
    tauri::async_runtime::spawn_blocking(move || client.call(&method, params))
        .await
        .map_err(|err| format!("Print engine task failed: {err}"))?
}

/// Tauri v2 application entry and command registration.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let engine = Arc::new(EngineClient::from_env());

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Arc::clone(&engine))
        .invoke_handler(tauri::generate_handler![
            print_engine_call,
            dialogs::open_template_file_dialog,
            dialogs::save_template_file_dialog,
            dialogs::open_data_file_dialog,
        ])
        .build(tauri::generate_context!())
        .expect("Error occurred while initializing ANLAbel Tauri application");

    app.run(move |_app_handle, event| {
        if let RunEvent::Exit = event {
            engine.shutdown();
        }
    });
}
