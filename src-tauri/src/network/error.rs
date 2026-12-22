use thiserror::Error;

#[derive(Error, Debug)]
pub enum SocketError {
    #[error("Empty payload provided: socket transmission aborted")]
    EmptyPayload,

    #[error("Failed to parse or resolve address '{host}:{port}': {source}")]
    AddressResolutionFailed {
        host: String,
        port: u16,
        #[source]
        source: std::io::Error,
    },

    #[error("TCP connection to '{host}:{port}' timed out after {timeout_ms}ms")]
    ConnectionTimeout {
        host: String,
        port: u16,
        timeout_ms: u64,
    },

    #[error("TCP connection to '{host}:{port}' failed: {source}")]
    ConnectionFailed {
        host: String,
        port: u16,
        #[source]
        source: std::io::Error,
    },

    #[error("Failed to configure TCP_NODELAY on socket for '{host}:{port}': {source}")]
    SetNoDelayFailed {
        host: String,
        port: u16,
        #[source]
        source: std::io::Error,
    },

    #[error("Write to '{host}:{port}' timed out after {timeout_ms}ms ({bytes_written} bytes sent)")]
    WriteTimeout {
        host: String,
        port: u16,
        timeout_ms: u64,
        bytes_written: usize,
    },

    #[error("I/O error writing data to '{host}:{port}' at offset {bytes_written}: {source}")]
    WriteFailed {
        host: String,
        port: u16,
        bytes_written: usize,
        #[source]
        source: std::io::Error,
    },

    #[error("Failed flushing socket stream for '{host}:{port}': {source}")]
    FlushFailed {
        host: String,
        port: u16,
        #[source]
        source: std::io::Error,
    },

    #[error("Failed graceful shutdown of socket stream for '{host}:{port}': {source}")]
    ShutdownFailed {
        host: String,
        port: u16,
        #[source]
        source: std::io::Error,
    },
}
