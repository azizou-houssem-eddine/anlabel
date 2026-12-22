pub mod driver;
pub mod engine;
pub mod errors;
pub mod handle;
pub mod mock;
pub mod types;

#[cfg(test)]
mod tests;

pub use driver::{NativeWinSpoolDriver, WinSpoolDriver};
pub use engine::{WinSpoolEngine, CHUNK_SIZE};
pub use errors::SpoolerError;
pub use handle::SafePrinterHandle;
pub use mock::MockWinSpoolDriver;
pub use types::{DiscoveredPrinter, PrintJobResult, SpoolPrintRequest};

/// Convenience function to enumerate all Windows printer queues using the default driver.
pub fn get_system_printers() -> Result<Vec<DiscoveredPrinter>, SpoolerError> {
    WinSpoolEngine::enumerate_printers()
}

/// Convenience function to dispatch a raw print job using the default driver.
pub fn print_raw_spool(
    printer_name: &str,
    doc_name: &str,
    payload: &[u8],
) -> Result<PrintJobResult, SpoolerError> {
    WinSpoolEngine::write_raw_job(printer_name, doc_name, payload)
}
