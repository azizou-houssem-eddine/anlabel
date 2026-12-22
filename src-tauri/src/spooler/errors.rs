use thiserror::Error;

#[derive(Error, Debug, Clone, PartialEq, Eq)]
pub enum SpoolerError {
    #[error("Printer name cannot be empty")]
    EmptyPrinterName,

    #[error("Printer name contains invalid null character")]
    InvalidPrinterName,

    #[error("Document name contains invalid null character")]
    InvalidDocName,

    #[error("Print payload cannot be empty")]
    EmptyPayload,

    #[error("Failed to open printer '{printer}': Win32 error {code} - {message}")]
    OpenPrinterFailed {
        printer: String,
        code: u32,
        message: String,
    },

    #[error("Failed to start print document for '{printer}': Win32 error {code} - {message}")]
    StartDocPrinterFailed {
        printer: String,
        code: u32,
        message: String,
    },

    #[error("Failed to start print page (Job ID: {job_id}): Win32 error {code} - {message}")]
    StartPagePrinterFailed {
        job_id: u32,
        code: u32,
        message: String,
    },

    #[error("Failed writing to printer (Job ID: {job_id}): wrote {bytes_written} of {expected_chunk} bytes, Win32 error {code} - {message}")]
    WritePrinterFailed {
        job_id: u32,
        bytes_written: usize,
        expected_chunk: usize,
        code: u32,
        message: String,
    },

    #[error("WritePrinter wrote 0 bytes (Job ID: {job_id}) after {bytes_written} bytes transferred")]
    WritePrinterZeroBytes {
        job_id: u32,
        bytes_written: usize,
    },

    #[error("Failed to end print page (Job ID: {job_id}): Win32 error {code} - {message}")]
    EndPagePrinterFailed {
        job_id: u32,
        code: u32,
        message: String,
    },

    #[error("Failed to end print document (Job ID: {job_id}): Win32 error {code} - {message}")]
    EndDocPrinterFailed {
        job_id: u32,
        code: u32,
        message: String,
    },

    #[error("Failed to close printer handle: Win32 error {code} - {message}")]
    ClosePrinterFailed {
        code: u32,
        message: String,
    },

    #[error("Failed to enumerate printers: Win32 error {code} - {message}")]
    EnumPrintersFailed {
        code: u32,
        message: String,
    },

    #[error("Printer '{0}' was not found in enumerated system queues")]
    PrinterNotFound(String),

    #[error("Mock driver simulated failure: {0}")]
    MockDriverError(String),
}

/// Helper converting a Win32 DWORD error code into a formatted human-readable system string.
#[cfg(target_os = "windows")]
pub fn format_win32_error(code: u32) -> String {
    use windows::Win32::System::Diagnostics::Debug::{
        FormatMessageW, FORMAT_MESSAGE_FROM_SYSTEM, FORMAT_MESSAGE_IGNORE_INSERTS,
    };
    use windows::core::PWSTR;

    let mut buffer = [0u16; 512];
    let len = unsafe {
        FormatMessageW(
            FORMAT_MESSAGE_FROM_SYSTEM | FORMAT_MESSAGE_IGNORE_INSERTS,
            None,
            code,
            0,
            PWSTR(buffer.as_mut_ptr()),
            buffer.len() as u32,
            None,
        )
    };

    if len > 0 {
        String::from_utf16_lossy(&buffer[..len as usize])
            .trim_end_matches(&['\r', '\n', ' '][..])
            .to_string()
    } else {
        format!("Error code {code} (0x{code:08X})")
    }
}

#[cfg(not(target_os = "windows"))]
pub fn format_win32_error(code: u32) -> String {
    format!("Simulated Win32 error code {code}")
}
