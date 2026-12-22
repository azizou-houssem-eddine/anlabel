pub mod models;
pub mod network;
pub mod spooler;

use models::print::{
    DiscoveredPrinter, PrintJobResult, SocketPrintRequest, SocketPrintResult, SpoolPrintRequest,
};
use network::DirectSocketEngine;
use spooler::WinSpoolEngine;

/// Enumerates all local and network Windows printer queues.
/// Dispatches via spawn_blocking to prevent blocking the async runtime.
#[tauri::command]
async fn get_system_printers() -> Result<Vec<DiscoveredPrinter>, String> {
    tokio::task::spawn_blocking(|| {
        WinSpoolEngine::enumerate_printers().map_err(|err| err.to_string())
    })
    .await
    .map_err(|join_err| format!("Spooler task execution failed: {}", join_err))?
}

/// Spools a raw command byte stream directly to a named Windows printer queue.
/// Dispatches via spawn_blocking to handle blocking winspool.drv I/O.
#[tauri::command]
async fn print_raw_spool(request: SpoolPrintRequest) -> Result<PrintJobResult, String> {
    tokio::task::spawn_blocking(move || {
        WinSpoolEngine::write_raw_job(
            &request.printer_name,
            &request.doc_name,
            &request.payload,
        )
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|join_err| format!("Spooler task execution failed: {}", join_err))?
}

/// Streams raw command bytes directly over TCP to a network printer (port 9100).
/// Runs natively within Tokio async runtime with configurable timeouts.
#[tauri::command]
async fn print_raw_socket(request: SocketPrintRequest) -> Result<SocketPrintResult, String> {
    DirectSocketEngine::print_socket(&request)
        .await
        .map_err(|err| err.to_string())
}

/// Tauri v2 Application entry and command registration
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            get_system_printers,
            print_raw_spool,
            print_raw_socket,
        ])
        .run(tauri::generate_context!())
        .expect("Error occurred while initializing ANLAbel Tauri application");
}
