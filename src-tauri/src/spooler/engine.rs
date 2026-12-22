use crate::spooler::driver::{NativeWinSpoolDriver, WinSpoolDriver};
use crate::spooler::errors::SpoolerError;
use crate::spooler::handle::SafePrinterHandle;
use crate::spooler::types::{DiscoveredPrinter, PrintJobResult};

/// Standard 64KB buffer chunk size for Win32 WritePrinter.
///
/// Prevents spooler RPC memory limits and network driver buffer exhaustion
/// when writing large batch print payloads.
pub const CHUNK_SIZE: usize = 64 * 1024; // 65,536 bytes

/// High-level printing engine coordinating validation, handle lifecycle, and chunked transfer.
pub struct WinSpoolEngine<D: WinSpoolDriver = NativeWinSpoolDriver> {
    driver: D,
}

impl Default for WinSpoolEngine<NativeWinSpoolDriver> {
    fn default() -> Self {
        Self {
            driver: NativeWinSpoolDriver,
        }
    }
}

impl WinSpoolEngine<NativeWinSpoolDriver> {
    /// Static convenience method to enumerate printers using the default native driver.
    pub fn enumerate_printers() -> Result<Vec<DiscoveredPrinter>, SpoolerError> {
        let engine = Self::default();
        engine.get_printers()
    }

    /// Static convenience method to write a raw job using the default native driver.
    pub fn write_raw_job(
        printer_name: &str,
        doc_name: &str,
        payload: &[u8],
    ) -> Result<PrintJobResult, SpoolerError> {
        let engine = Self::default();
        engine.execute_raw_job(printer_name, doc_name, payload)
    }
}

impl<D: WinSpoolDriver> WinSpoolEngine<D> {
    /// Creates a new engine with the specified driver.
    pub fn new(driver: D) -> Self {
        Self { driver }
    }

    /// Access the underlying driver.
    pub fn driver(&self) -> &D {
        &self.driver
    }

    /// Enumerate all available Windows printer queues.
    pub fn get_printers(&self) -> Result<Vec<DiscoveredPrinter>, SpoolerError> {
        self.driver.enum_printers()
    }

    /// Dispatches a raw byte stream directly to a Windows printer queue in RAW mode.
    ///
    /// # Protocol Pipeline
    /// 1. Validate inputs (names, null characters, payload length).
    /// 2. Open printer queue via `OpenPrinterW` wrapped in `SafePrinterHandle`.
    /// 3. Call `StartDocPrinterW` with `pDataType = "RAW"` to bypass GDI rasterization.
    /// 4. Call `StartPagePrinter` to begin the document page.
    /// 5. Stream payload in 64KB chunks via `WritePrinter`, verifying byte counts.
    /// 6. Call `EndPagePrinter`.
    /// 7. Call `EndDocPrinter`.
    /// 8. `SafePrinterHandle` drops, safely closing the handle via `ClosePrinter`.
    pub fn execute_raw_job(
        &self,
        printer_name: &str,
        doc_name: &str,
        payload: &[u8],
    ) -> Result<PrintJobResult, SpoolerError> {
        // --- 1. Parameter Validation ---
        let printer = printer_name.trim();
        if printer.is_empty() {
            return Err(SpoolerError::EmptyPrinterName);
        }
        if printer.contains('\0') {
            return Err(SpoolerError::InvalidPrinterName);
        }

        let doc = if doc_name.trim().is_empty() {
            "ANLAbel RAW Print Job"
        } else {
            doc_name.trim()
        };
        if doc.contains('\0') {
            return Err(SpoolerError::InvalidDocName);
        }

        if payload.is_empty() {
            return Err(SpoolerError::EmptyPayload);
        }

        // --- 2. Acquire Printer Handle (RAII) ---
        let handle = self.driver.open_printer(printer)?;

        // --- 3. Start Document (RAW mode) ---
        let job_id = self.driver.start_doc_printer(&handle, doc, "RAW")?;

        // Guard ensuring EndDocPrinter is called on any subsequent error
        let doc_guard = DocPrinterGuard::new(&self.driver, &handle);

        // --- 4. Start Page ---
        self.driver.start_page_printer(&handle)?;
        let page_guard = PagePrinterGuard::new(&self.driver, &handle);

        // --- 5. Chunked Streaming Write with Partial Write Recovery ---
        let mut total_written: usize = 0;
        for chunk in payload.chunks(CHUNK_SIZE) {
            let mut chunk_offset = 0;
            while chunk_offset < chunk.len() {
                let remaining_slice = &chunk[chunk_offset..];
                let written = self.driver.write_printer(&handle, remaining_slice)?;
                if written == 0 {
                    return Err(SpoolerError::WritePrinterZeroBytes {
                        job_id,
                        bytes_written: total_written,
                    });
                }
                chunk_offset += written as usize;
                total_written += written as usize;
            }
        }

        // --- 6. End Page ---
        page_guard.commit()?;

        // --- 7. End Document ---
        doc_guard.commit()?;

        // --- 8. SafePrinterHandle auto-closes via Drop ---
        Ok(PrintJobResult {
            job_id,
            bytes_written: total_written,
            success: true,
        })
    }
}

/// Internal RAII guard ensuring `EndPagePrinter` is invoked even if a panic or error occurs.
struct PagePrinterGuard<'a, D: WinSpoolDriver> {
    driver: &'a D,
    handle: &'a SafePrinterHandle,
    active: bool,
}

impl<'a, D: WinSpoolDriver> PagePrinterGuard<'a, D> {
    fn new(driver: &'a D, handle: &'a SafePrinterHandle) -> Self {
        Self {
            driver,
            handle,
            active: true,
        }
    }

    fn commit(mut self) -> Result<(), SpoolerError> {
        self.active = false;
        self.driver.end_page_printer(self.handle)
    }
}

impl<'a, D: WinSpoolDriver> Drop for PagePrinterGuard<'a, D> {
    fn drop(&mut self) {
        if self.active {
            let _ = self.driver.end_page_printer(self.handle);
        }
    }
}

/// Internal RAII guard ensuring `EndDocPrinter` is invoked even if a panic or error occurs.
struct DocPrinterGuard<'a, D: WinSpoolDriver> {
    driver: &'a D,
    handle: &'a SafePrinterHandle,
    active: bool,
}

impl<'a, D: WinSpoolDriver> DocPrinterGuard<'a, D> {
    fn new(driver: &'a D, handle: &'a SafePrinterHandle) -> Self {
        Self {
            driver,
            handle,
            active: true,
        }
    }

    fn commit(mut self) -> Result<(), SpoolerError> {
        self.active = false;
        self.driver.end_doc_printer(self.handle)
    }
}

impl<'a, D: WinSpoolDriver> Drop for DocPrinterGuard<'a, D> {
    fn drop(&mut self) {
        if self.active {
            let _ = self.driver.end_doc_printer(self.handle);
        }
    }
}
