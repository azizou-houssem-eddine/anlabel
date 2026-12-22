use crate::spooler::errors::{format_win32_error, SpoolerError};
use crate::spooler::handle::SafePrinterHandle;
use crate::spooler::types::DiscoveredPrinter;

/// Trait abstracting low-level WinSpool primitives for testability and runtime execution.
pub trait WinSpoolDriver: Send + Sync {
    fn open_printer(&self, printer_name: &str) -> Result<SafePrinterHandle, SpoolerError>;
    fn start_doc_printer(
        &self,
        handle: &SafePrinterHandle,
        doc_name: &str,
        data_type: &str,
    ) -> Result<u32, SpoolerError>;
    fn start_page_printer(&self, handle: &SafePrinterHandle) -> Result<(), SpoolerError>;
    fn write_printer(&self, handle: &SafePrinterHandle, chunk: &[u8]) -> Result<u32, SpoolerError>;
    fn end_page_printer(&self, handle: &SafePrinterHandle) -> Result<(), SpoolerError>;
    fn end_doc_printer(&self, handle: &SafePrinterHandle) -> Result<(), SpoolerError>;
    fn enum_printers(&self) -> Result<Vec<DiscoveredPrinter>, SpoolerError>;
}

/// Production Win32 implementation interfacing directly with `winspool.drv`.
#[derive(Debug, Default, Clone)]
pub struct NativeWinSpoolDriver;

#[cfg(target_os = "windows")]
impl WinSpoolDriver for NativeWinSpoolDriver {
    fn open_printer(&self, printer_name: &str) -> Result<SafePrinterHandle, SpoolerError> {
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::{GetLastError, HANDLE};
        use windows::Win32::Graphics::Printing::OpenPrinterW;

        let name_wide: Vec<u16> = printer_name.encode_utf16().chain(Some(0)).collect();
        let mut raw_handle = HANDLE::default();

        let res = unsafe {
            OpenPrinterW(
                PCWSTR(name_wide.as_ptr()),
                &mut raw_handle,
                None, // NULL printer defaults
            )
        };

        if let Err(err) = res {
            let code = unsafe { GetLastError() }.0;
            let code = if code != 0 { code } else { err.code().0 as u32 };
            return Err(SpoolerError::OpenPrinterFailed {
                printer: printer_name.to_string(),
                code,
                message: format_win32_error(code),
            });
        }

        if raw_handle.is_invalid() || raw_handle == HANDLE::default() {
            let code = unsafe { GetLastError() }.0;
            return Err(SpoolerError::OpenPrinterFailed {
                printer: printer_name.to_string(),
                code,
                message: format_win32_error(code),
            });
        }

        Ok(unsafe { SafePrinterHandle::from_raw(raw_handle) })
    }

    fn start_doc_printer(
        &self,
        handle: &SafePrinterHandle,
        doc_name: &str,
        data_type: &str,
    ) -> Result<u32, SpoolerError> {
        use windows::core::PWSTR;
        use windows::Win32::Foundation::GetLastError;
        use windows::Win32::Graphics::Printing::{StartDocPrinterW, DOC_INFO_1W};

        let mut doc_name_wide: Vec<u16> = doc_name.encode_utf16().chain(Some(0)).collect();
        let mut data_type_wide: Vec<u16> = data_type.encode_utf16().chain(Some(0)).collect();

        // Field identifier in windows 0.58.0 is pDatatype (lowercase 't')
        let doc_info = DOC_INFO_1W {
            pDocName: PWSTR(doc_name_wide.as_mut_ptr()),
            pOutputFile: PWSTR(core::ptr::null_mut()), // NULL routes to physical port
            pDatatype: PWSTR(data_type_wide.as_mut_ptr()), // RAW
        };

        // StartDocPrinterW in windows 0.58.0 takes *const DOC_INFO_1W
        let job_id = unsafe {
            StartDocPrinterW(
                handle.as_raw(),
                1,
                &doc_info,
            )
        };

        if job_id == 0 {
            let code = unsafe { GetLastError() }.0;
            return Err(SpoolerError::StartDocPrinterFailed {
                printer: doc_name.to_string(),
                code,
                message: format_win32_error(code),
            });
        }

        Ok(job_id)
    }

    fn start_page_printer(&self, handle: &SafePrinterHandle) -> Result<(), SpoolerError> {
        use windows::Win32::Foundation::GetLastError;
        use windows::Win32::Graphics::Printing::StartPagePrinter;

        let ok = unsafe { StartPagePrinter(handle.as_raw()) };
        if !ok.as_bool() {
            let code = unsafe { GetLastError() }.0;
            return Err(SpoolerError::StartPagePrinterFailed {
                job_id: 0,
                code,
                message: format_win32_error(code),
            });
        }
        Ok(())
    }

    fn write_printer(&self, handle: &SafePrinterHandle, chunk: &[u8]) -> Result<u32, SpoolerError> {
        use windows::Win32::Foundation::GetLastError;
        use windows::Win32::Graphics::Printing::WritePrinter;

        let mut bytes_written: u32 = 0;
        let ok = unsafe {
            WritePrinter(
                handle.as_raw(),
                chunk.as_ptr() as *const core::ffi::c_void,
                chunk.len() as u32,
                &mut bytes_written,
            )
        };

        if !ok.as_bool() {
            let code = unsafe { GetLastError() }.0;
            return Err(SpoolerError::WritePrinterFailed {
                job_id: 0,
                bytes_written: 0,
                expected_chunk: chunk.len(),
                code,
                message: format_win32_error(code),
            });
        }

        Ok(bytes_written)
    }

    fn end_page_printer(&self, handle: &SafePrinterHandle) -> Result<(), SpoolerError> {
        use windows::Win32::Foundation::GetLastError;
        use windows::Win32::Graphics::Printing::EndPagePrinter;

        let ok = unsafe { EndPagePrinter(handle.as_raw()) };
        if !ok.as_bool() {
            let code = unsafe { GetLastError() }.0;
            return Err(SpoolerError::EndPagePrinterFailed {
                job_id: 0,
                code,
                message: format_win32_error(code),
            });
        }
        Ok(())
    }

    fn end_doc_printer(&self, handle: &SafePrinterHandle) -> Result<(), SpoolerError> {
        use windows::Win32::Foundation::GetLastError;
        use windows::Win32::Graphics::Printing::EndDocPrinter;

        let ok = unsafe { EndDocPrinter(handle.as_raw()) };
        if !ok.as_bool() {
            let code = unsafe { GetLastError() }.0;
            return Err(SpoolerError::EndDocPrinterFailed {
                job_id: 0,
                code,
                message: format_win32_error(code),
            });
        }
        Ok(())
    }

    fn enum_printers(&self) -> Result<Vec<DiscoveredPrinter>, SpoolerError> {
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::ERROR_INSUFFICIENT_BUFFER;
        use windows::Win32::Graphics::Printing::{
            EnumPrintersW, PRINTER_ATTRIBUTE_DEFAULT,
            PRINTER_ATTRIBUTE_NETWORK, PRINTER_ENUM_CONNECTIONS, PRINTER_ENUM_LOCAL,
            PRINTER_INFO_2W,
        };

        let flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
        let level = 2; // Full PRINTER_INFO_2W details
        let mut bytes_needed: u32 = 0;
        let mut count_returned: u32 = 0;

        // --- PASS 1: Sizing Probe ---
        // In windows 0.58.0, EnumPrintersW takes 6 arguments:
        // (flags, name, level, Option<&mut [u8]>, *mut u32, *mut u32) -> Result<()>
        let probe = unsafe {
            EnumPrintersW(
                flags,
                PCWSTR::null(),
                level,
                None,
                &mut bytes_needed,
                &mut count_returned,
            )
        };

        // When probing with None, EnumPrintersW returns ERROR_INSUFFICIENT_BUFFER if queues exist,
        // or Ok(()) with bytes_needed == 0 if no queues exist.
        if let Err(err) = probe {
            let win32_code = err.code().0 as u32;
            let is_insufficient_buffer = err.code() == ERROR_INSUFFICIENT_BUFFER.to_hresult()
                || win32_code == ERROR_INSUFFICIENT_BUFFER.0;

            if !is_insufficient_buffer {
                if bytes_needed == 0 {
                    return Ok(Vec::new());
                }
                return Err(SpoolerError::EnumPrintersFailed {
                    code: win32_code,
                    message: format_win32_error(win32_code),
                });
            }
        }

        if bytes_needed == 0 {
            return Ok(Vec::new());
        }

        // --- PASS 2: Heap Allocation & Data Ingestion ---
        // Use Vec<u64> to guarantee 8-byte alignment required by PRINTER_INFO_2W on 64-bit systems.
        // A standard Vec<u8> only guarantees 1-byte alignment, causing immediate UB when cast to &[PRINTER_INFO_2W].
        let u64_stride = core::mem::size_of::<u64>();
        let words_needed = (bytes_needed as usize + u64_stride - 1) / u64_stride;
        let mut buffer: Vec<u64> = vec![0u64; words_needed];

        let byte_slice: &mut [u8] = unsafe {
            core::slice::from_raw_parts_mut(
                buffer.as_mut_ptr() as *mut u8,
                bytes_needed as usize,
            )
        };

        let ok = unsafe {
            EnumPrintersW(
                flags,
                PCWSTR::null(),
                level,
                Some(byte_slice),
                &mut bytes_needed,
                &mut count_returned,
            )
        };

        if let Err(err) = ok {
            let code = err.code().0 as u32;
            return Err(SpoolerError::EnumPrintersFailed {
                code,
                message: format_win32_error(code),
            });
        }

        if count_returned == 0 {
            return Ok(Vec::new());
        }

        // Validate struct boundary against buffer size
        let struct_size = core::mem::size_of::<PRINTER_INFO_2W>();
        let required_structs_bytes = (count_returned as usize).saturating_mul(struct_size);
        if required_structs_bytes > bytes_needed as usize {
            return Err(SpoolerError::EnumPrintersFailed {
                code: 0,
                message: format!(
                    "EnumPrintersW returned count {count_returned} exceeding buffer size {bytes_needed}"
                ),
            });
        }

        let default_printer_name = get_system_default_printer_name();

        // 8-byte aligned slice creation
        let info_slice: &[PRINTER_INFO_2W] = unsafe {
            core::slice::from_raw_parts(
                buffer.as_ptr() as *const PRINTER_INFO_2W,
                count_returned as usize,
            )
        };

        let mut printers = Vec::with_capacity(count_returned as usize);
        for item in info_slice {
            let name = unsafe { pwstr_to_string(item.pPrinterName) };
            let port_name = unsafe { pwstr_to_string(item.pPortName) };
            let driver_name = unsafe { pwstr_to_string(item.pDriverName) };
            let is_default = (item.Attributes & PRINTER_ATTRIBUTE_DEFAULT != 0)
                || default_printer_name.as_deref() == Some(&name);
            let is_network = item.Attributes & PRINTER_ATTRIBUTE_NETWORK != 0;
            let status = decode_printer_status(item.Status, item.Attributes);
            let server_str = unsafe { pwstr_to_string(item.pServerName) };
            let server_name = if server_str.is_empty() { None } else { Some(server_str) };

            printers.push(DiscoveredPrinter {
                name,
                port_name,
                driver_name,
                is_default,
                is_network,
                status,
                server_name,
            });
        }

        Ok(printers)
    }
}

#[cfg(not(target_os = "windows"))]
impl WinSpoolDriver for NativeWinSpoolDriver {
    fn open_printer(&self, _printer_name: &str) -> Result<SafePrinterHandle, SpoolerError> {
        Err(SpoolerError::MockDriverError("Native WinSpool only supported on Windows".into()))
    }
    fn start_doc_printer(&self, _: &SafePrinterHandle, _: &str, _: &str) -> Result<u32, SpoolerError> {
        Err(SpoolerError::MockDriverError("Native WinSpool only supported on Windows".into()))
    }
    fn start_page_printer(&self, _: &SafePrinterHandle) -> Result<(), SpoolerError> {
        Err(SpoolerError::MockDriverError("Native WinSpool only supported on Windows".into()))
    }
    fn write_printer(&self, _: &SafePrinterHandle, _: &[u8]) -> Result<u32, SpoolerError> {
        Err(SpoolerError::MockDriverError("Native WinSpool only supported on Windows".into()))
    }
    fn end_page_printer(&self, _: &SafePrinterHandle) -> Result<(), SpoolerError> {
        Err(SpoolerError::MockDriverError("Native WinSpool only supported on Windows".into()))
    }
    fn end_doc_printer(&self, _: &SafePrinterHandle) -> Result<(), SpoolerError> {
        Err(SpoolerError::MockDriverError("Native WinSpool only supported on Windows".into()))
    }
    fn enum_printers(&self) -> Result<Vec<DiscoveredPrinter>, SpoolerError> {
        Err(SpoolerError::MockDriverError("Native WinSpool only supported on Windows".into()))
    }
}

#[cfg(target_os = "windows")]
unsafe fn pwstr_to_string(ptr: windows::core::PWSTR) -> String {
    if ptr.is_null() || ptr.0.is_null() {
        return String::new();
    }
    const MAX_LEN: usize = 2048;
    let mut len = 0;
    while len < MAX_LEN && *ptr.0.add(len) != 0 {
        len += 1;
    }
    let slice = core::slice::from_raw_parts(ptr.0, len);
    String::from_utf16_lossy(slice)
}

#[cfg(target_os = "windows")]
fn get_system_default_printer_name() -> Option<String> {
    use windows::core::PWSTR;
    use windows::Win32::Graphics::Printing::GetDefaultPrinterW;

    let mut len: u32 = 0;
    unsafe {
        let _ = GetDefaultPrinterW(PWSTR(core::ptr::null_mut()), &mut len);
    }
    if len == 0 {
        return None;
    }
    let mut buffer = vec![0u16; len as usize];
    let ok = unsafe { GetDefaultPrinterW(PWSTR(buffer.as_mut_ptr()), &mut len) };
    if ok.as_bool() {
        let null_pos = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
        Some(String::from_utf16_lossy(&buffer[..null_pos]))
    } else {
        None
    }
}

pub fn decode_printer_status(status: u32, attributes: u32) -> String {
    const ATTR_WORK_OFFLINE: u32 = 0x00000400;
    const STAT_PAUSED: u32 = 0x00000001;
    const STAT_ERROR: u32 = 0x00000002;
    const STAT_PENDING_DELETION: u32 = 0x00000004;
    const STAT_PAPER_JAM: u32 = 0x00000008;
    const STAT_PAPER_OUT: u32 = 0x00000010;
    const STAT_MANUAL_FEED: u32 = 0x00000020;
    const STAT_PAPER_PROBLEM: u32 = 0x00000040;
    const STAT_OFFLINE: u32 = 0x00000080;
    const STAT_BUSY: u32 = 0x00000200;
    const STAT_PRINTING: u32 = 0x00000400;
    const STAT_OUTPUT_BIN_FULL: u32 = 0x00000800;
    const STAT_NOT_AVAILABLE: u32 = 0x00001000;
    const STAT_WAITING: u32 = 0x00002000;
    const STAT_PROCESSING: u32 = 0x00004000;
    const STAT_INITIALIZING: u32 = 0x00008000;
    const STAT_WARMING_UP: u32 = 0x00010000;
    const STAT_TONER_LOW: u32 = 0x00020000;
    const STAT_NO_TONER: u32 = 0x00040000;
    const STAT_PAGE_PUNT: u32 = 0x00080000;
    const STAT_USER_INTERVENTION: u32 = 0x00100000;
    const STAT_OUT_OF_MEMORY: u32 = 0x00200000;
    const STAT_DOOR_OPEN: u32 = 0x00400000;
    const STAT_SERVER_UNKNOWN: u32 = 0x00800000;
    const STAT_POWER_SAVE: u32 = 0x01000000;

    if attributes & ATTR_WORK_OFFLINE != 0 {
        return "Offline".to_string();
    }
    if status == 0 {
        return "Ready".to_string();
    }

    let mut states = Vec::new();
    if status & STAT_PAUSED != 0 { states.push("Paused"); }
    if status & STAT_ERROR != 0 { states.push("Error"); }
    if status & STAT_PENDING_DELETION != 0 { states.push("Pending Deletion"); }
    if status & STAT_PAPER_JAM != 0 { states.push("Paper Jam"); }
    if status & STAT_PAPER_OUT != 0 { states.push("Paper Out"); }
    if status & STAT_MANUAL_FEED != 0 { states.push("Manual Feed"); }
    if status & STAT_PAPER_PROBLEM != 0 { states.push("Paper Problem"); }
    if status & STAT_OFFLINE != 0 { states.push("Offline"); }
    if status & STAT_BUSY != 0 { states.push("Busy"); }
    if status & STAT_PRINTING != 0 { states.push("Printing"); }
    if status & STAT_OUTPUT_BIN_FULL != 0 { states.push("Output Bin Full"); }
    if status & STAT_NOT_AVAILABLE != 0 { states.push("Not Available"); }
    if status & STAT_WAITING != 0 { states.push("Waiting"); }
    if status & STAT_PROCESSING != 0 { states.push("Processing"); }
    if status & STAT_INITIALIZING != 0 { states.push("Initializing"); }
    if status & STAT_WARMING_UP != 0 { states.push("Warming Up"); }
    if status & STAT_TONER_LOW != 0 { states.push("Toner Low"); }
    if status & STAT_NO_TONER != 0 { states.push("No Toner"); }
    if status & STAT_PAGE_PUNT != 0 { states.push("Page Punt"); }
    if status & STAT_USER_INTERVENTION != 0 { states.push("User Intervention"); }
    if status & STAT_OUT_OF_MEMORY != 0 { states.push("Out of Memory"); }
    if status & STAT_DOOR_OPEN != 0 { states.push("Door Open"); }
    if status & STAT_SERVER_UNKNOWN != 0 { states.push("Server Unknown"); }
    if status & STAT_POWER_SAVE != 0 { states.push("Power Save"); }

    if states.is_empty() {
        format!("Status (0x{status:08X})")
    } else {
        states.join(", ")
    }
}
