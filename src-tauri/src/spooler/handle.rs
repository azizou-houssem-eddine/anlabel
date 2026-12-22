use std::fmt;

#[cfg(target_os = "windows")]
use windows::Win32::Foundation::HANDLE;
#[cfg(target_os = "windows")]
use windows::Win32::Graphics::Printing::ClosePrinter;

#[cfg(not(target_os = "windows"))]
#[derive(Copy, Clone, Debug, PartialEq, Eq, Default)]
pub struct HANDLE(pub isize);

/// Safe RAII wrapper around a Win32 printer HANDLE.
///
/// Guarantees that `ClosePrinter` is always called when the handle goes out of scope,
/// preventing resource and memory leaks in the Windows Print Spooler (`spoolsv.exe`).
pub struct SafePrinterHandle {
    handle: HANDLE,
    pub(crate) is_mock: bool,
}

impl SafePrinterHandle {
    /// Wraps a raw Win32 `HANDLE`.
    ///
    /// # Safety
    /// The caller must guarantee that `handle` is a valid, open printer handle
    /// acquired from `OpenPrinterW` or `OpenPrinter2W`.
    #[inline]
    pub unsafe fn from_raw(handle: HANDLE) -> Self {
        Self {
            handle,
            is_mock: false,
        }
    }

    pub fn mock(id: isize) -> Self {
        Self {
            handle: HANDLE(id as _),
            is_mock: true,
        }
    }

    /// Access the underlying Win32 `HANDLE` without transferring ownership.
    #[inline]
    pub fn as_raw(&self) -> HANDLE {
        self.handle
    }

    /// Returns `true` if the handle is non-null and not `INVALID_HANDLE_VALUE`.
    #[inline]
    pub fn is_valid(&self) -> bool {
        #[cfg(target_os = "windows")]
        {
            !self.handle.is_invalid() && self.handle != HANDLE::default()
        }
        #[cfg(not(target_os = "windows"))]
        {
            self.handle.0 != 0 && self.handle.0 != -1
        }
    }

    /// Consumes the wrapper, returning the raw `HANDLE` and relinquishing drop management.
    /// The caller assumes responsibility for closing the handle via `ClosePrinter`.
    pub fn into_raw(mut self) -> HANDLE {
        let h = self.handle;
        #[cfg(target_os = "windows")]
        {
            self.handle = HANDLE::default();
        }
        #[cfg(not(target_os = "windows"))]
        {
            self.handle = HANDLE(0);
        }
        std::mem::forget(self);
        h
    }
}

impl Drop for SafePrinterHandle {
    fn drop(&mut self) {
        if self.is_mock {
            return;
        }

        #[cfg(target_os = "windows")]
        {
            if !self.handle.is_invalid() && self.handle != HANDLE::default() {
                unsafe {
                    let _ = ClosePrinter(self.handle);
                }
                self.handle = HANDLE::default();
            }
        }
    }
}

impl fmt::Debug for SafePrinterHandle {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("SafePrinterHandle")
            .field("raw_handle", &(self.handle.0 as usize))
            .field("is_valid", &self.is_valid())
            .field("is_mock", &self.is_mock)
            .finish()
    }
}

// Win32 printer handles can be safely transferred between threads.
unsafe impl Send for SafePrinterHandle {}
unsafe impl Sync for SafePrinterHandle {}
