use serde::{Deserialize, Serialize};

/// Discovered Windows printer queue metadata
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredPrinter {
    pub name: String,
    #[serde(alias = "is_default")]
    pub is_default: bool,
    #[serde(alias = "is_network")]
    pub is_network: bool,
    #[serde(alias = "port_name")]
    pub port_name: String,
    #[serde(alias = "driver_name")]
    pub driver_name: String,
    pub status: String,
    #[serde(alias = "server_name")]
    pub server_name: Option<String>,
}

/// Request payload for local Windows Spooler RAW printing
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpoolPrintRequest {
    #[serde(alias = "printer_name")]
    pub printer_name: String,
    #[serde(alias = "doc_name")]
    pub doc_name: String,
    pub payload: Vec<u8>,
}

/// Result returned after dispatching a local WinSpool job
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintJobResult {
    #[serde(alias = "job_id")]
    pub job_id: u32,
    #[serde(alias = "bytes_written")]
    pub bytes_written: usize,
    pub success: bool,
}

/// Request payload for direct raw network TCP printing (port 9100)
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SocketPrintRequest {
    pub host: String,
    #[serde(default = "default_socket_port")]
    pub port: u16,
    #[serde(default = "default_connect_timeout_ms", alias = "connect_timeout_ms")]
    pub connect_timeout_ms: u64,
    #[serde(default = "default_write_timeout_ms", alias = "write_timeout_ms")]
    pub write_timeout_ms: u64,
    pub payload: Vec<u8>,
}

pub fn default_socket_port() -> u16 {
    9100
}

pub fn default_connect_timeout_ms() -> u64 {
    5000 // 5 seconds
}

pub fn default_write_timeout_ms() -> u64 {
    10000 // 10 seconds
}

/// Result returned after streaming raw commands over TCP socket
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SocketPrintResult {
    pub host: String,
    pub port: u16,
    #[serde(alias = "bytes_sent")]
    pub bytes_sent: usize,
    #[serde(alias = "duration_ms")]
    pub duration_ms: u64,
    pub success: bool,
}
