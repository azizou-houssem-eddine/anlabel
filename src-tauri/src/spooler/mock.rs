use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use crate::spooler::driver::WinSpoolDriver;
use crate::spooler::errors::SpoolerError;
use crate::spooler::handle::SafePrinterHandle;
use crate::spooler::types::DiscoveredPrinter;

#[derive(Debug, Default, Clone)]
pub struct MockDriverState {
    pub open_calls: Arc<AtomicUsize>,
    pub start_doc_calls: Arc<AtomicUsize>,
    pub start_page_calls: Arc<AtomicUsize>,
    pub write_calls: Arc<AtomicUsize>,
    pub end_page_calls: Arc<AtomicUsize>,
    pub end_doc_calls: Arc<AtomicUsize>,
    pub active_handles: Arc<AtomicUsize>,

    pub recorded_chunks: Arc<Mutex<Vec<Vec<u8>>>>,
    pub fail_at_open: Arc<AtomicBool>,
    pub fail_at_start_doc: Arc<AtomicBool>,
    pub fail_at_start_page: Arc<AtomicBool>,
    pub fail_at_write_chunk_idx: Arc<AtomicUsize>, // 1-based index (0 = never)
    pub fail_at_end_page: Arc<AtomicBool>,
    pub fail_at_end_doc: Arc<AtomicBool>,
    pub partial_write_limit: Arc<AtomicUsize>,

    pub mock_printers: Arc<Mutex<Vec<DiscoveredPrinter>>>,
}

#[derive(Debug, Clone)]
pub struct MockWinSpoolDriver {
    pub state: MockDriverState,
}

impl Default for MockWinSpoolDriver {
    fn default() -> Self {
        Self {
            state: MockDriverState::default(),
        }
    }
}

impl MockWinSpoolDriver {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn with_printers(printers: Vec<DiscoveredPrinter>) -> Self {
        let driver = Self::default();
        *driver.state.mock_printers.lock().unwrap() = printers;
        driver
    }
}

impl WinSpoolDriver for MockWinSpoolDriver {
    fn open_printer(&self, printer_name: &str) -> Result<SafePrinterHandle, SpoolerError> {
        self.state.open_calls.fetch_add(1, Ordering::SeqCst);
        if self.state.fail_at_open.load(Ordering::SeqCst) {
            return Err(SpoolerError::OpenPrinterFailed {
                printer: printer_name.to_string(),
                code: 5, // ERROR_ACCESS_DENIED
                message: "Access Denied (Mock)".into(),
            });
        }
        self.state.active_handles.fetch_add(1, Ordering::SeqCst);
        Ok(SafePrinterHandle::mock(42))
    }

    fn start_doc_printer(
        &self,
        _handle: &SafePrinterHandle,
        doc_name: &str,
        _data_type: &str,
    ) -> Result<u32, SpoolerError> {
        self.state.start_doc_calls.fetch_add(1, Ordering::SeqCst);
        if self.state.fail_at_start_doc.load(Ordering::SeqCst) {
            return Err(SpoolerError::StartDocPrinterFailed {
                printer: doc_name.to_string(),
                code: 6, // ERROR_INVALID_HANDLE
                message: "Invalid Handle (Mock)".into(),
            });
        }
        Ok(1001) // Mock Job ID
    }

    fn start_page_printer(&self, _handle: &SafePrinterHandle) -> Result<(), SpoolerError> {
        self.state.start_page_calls.fetch_add(1, Ordering::SeqCst);
        if self.state.fail_at_start_page.load(Ordering::SeqCst) {
            return Err(SpoolerError::StartPagePrinterFailed {
                job_id: 1001,
                code: 1067,
                message: "Process terminated unexpectedly (Mock)".into(),
            });
        }
        Ok(())
    }

    fn write_printer(&self, _handle: &SafePrinterHandle, chunk: &[u8]) -> Result<u32, SpoolerError> {
        let call_idx = self.state.write_calls.fetch_add(1, Ordering::SeqCst) + 1;
        let fail_idx = self.state.fail_at_write_chunk_idx.load(Ordering::SeqCst);

        if fail_idx > 0 && call_idx == fail_idx {
            return Err(SpoolerError::WritePrinterFailed {
                job_id: 1001,
                bytes_written: 0,
                expected_chunk: chunk.len(),
                code: 29, // ERROR_WRITE_FAULT
                message: "Write Fault (Mock)".into(),
            });
        }

        let max_write = self.state.partial_write_limit.load(Ordering::SeqCst);
        let to_write = if max_write > 0 && chunk.len() > max_write {
            max_write
        } else {
            chunk.len()
        };

        self.state.recorded_chunks.lock().unwrap().push(chunk[..to_write].to_vec());
        Ok(to_write as u32)
    }

    fn end_page_printer(&self, _handle: &SafePrinterHandle) -> Result<(), SpoolerError> {
        self.state.end_page_calls.fetch_add(1, Ordering::SeqCst);
        if self.state.fail_at_end_page.load(Ordering::SeqCst) {
            return Err(SpoolerError::EndPagePrinterFailed {
                job_id: 1001,
                code: 1,
                message: "Incorrect function (Mock)".into(),
            });
        }
        Ok(())
    }

    fn end_doc_printer(&self, _handle: &SafePrinterHandle) -> Result<(), SpoolerError> {
        self.state.end_doc_calls.fetch_add(1, Ordering::SeqCst);
        if self.state.fail_at_end_doc.load(Ordering::SeqCst) {
            return Err(SpoolerError::EndDocPrinterFailed {
                job_id: 1001,
                code: 1,
                message: "Incorrect function (Mock)".into(),
            });
        }
        Ok(())
    }

    fn enum_printers(&self) -> Result<Vec<DiscoveredPrinter>, SpoolerError> {
        Ok(self.state.mock_printers.lock().unwrap().clone())
    }
}
