use std::time::{Duration, Instant};
use tokio::io::AsyncWriteExt;
use tokio::net::TcpStream;
use tokio::time::timeout;

use super::error::SocketError;
use crate::models::print::{SocketPrintRequest, SocketPrintResult};

pub struct DirectSocketEngine;

impl DirectSocketEngine {
    /// Chunk size for incremental socket writes (64 KB).
    pub const CHUNK_SIZE: usize = 64 * 1024;

    /// Direct port 9100 raw stream sender.
    ///
    /// # Arguments
    /// * `host` - IPv4 / IPv6 address or hostname of the printer
    /// * `port` - Target port (default 9100)
    /// * `payload` - Raw command bytes (TSPL, ZPL, ESC/POS, or binary raster)
    /// * `connect_timeout` - Maximum duration allowed to establish TCP connection
    /// * `write_timeout` - Maximum duration allowed for all payload chunks and flush
    pub async fn send_raw_stream(
        host: &str,
        port: u16,
        payload: &[u8],
        connect_timeout: Duration,
        write_timeout: Duration,
    ) -> Result<SocketPrintResult, SocketError> {
        let start_time = Instant::now();

        if payload.is_empty() {
            return Err(SocketError::EmptyPayload);
        }

        let clean_host = host.trim();
        let address = if clean_host.starts_with('[') && clean_host.ends_with(']') {
            format!("{}:{}", clean_host, port)
        } else if clean_host.contains(':') {
            format!("[{}]:{}", clean_host, port)
        } else {
            format!("{}:{}", clean_host, port)
        };

        // 1. Establish connection bounded by connect_timeout
        let mut stream = match timeout(connect_timeout, TcpStream::connect(&address)).await {
            Ok(Ok(stream)) => stream,
            Ok(Err(source)) => {
                return Err(SocketError::ConnectionFailed {
                    host: host.to_string(),
                    port,
                    source,
                });
            }
            Err(_) => {
                return Err(SocketError::ConnectionTimeout {
                    host: host.to_string(),
                    port,
                    timeout_ms: connect_timeout.as_millis() as u64,
                });
            }
        };

        // 2. Set TCP_NODELAY to disable Nagle's algorithm
        if let Err(source) = stream.set_nodelay(true) {
            return Err(SocketError::SetNoDelayFailed {
                host: host.to_string(),
                port,
                source,
            });
        }

        // 3. Write payload in 64KB chunks bounded by write_timeout
        let mut bytes_written = 0usize;

        let write_future = async {
            for chunk in payload.chunks(Self::CHUNK_SIZE) {
                stream.write_all(chunk).await.map_err(|source| {
                    SocketError::WriteFailed {
                        host: host.to_string(),
                        port,
                        bytes_written,
                        source,
                    }
                })?;
                bytes_written += chunk.len();
            }

            stream.flush().await.map_err(|source| {
                SocketError::FlushFailed {
                    host: host.to_string(),
                    port,
                    source,
                }
            })?;

            stream.shutdown().await.map_err(|source| {
                SocketError::ShutdownFailed {
                    host: host.to_string(),
                    port,
                    source,
                }
            })?;

            Ok::<(), SocketError>(())
        };

        match timeout(write_timeout, write_future).await {
            Ok(Ok(())) => {}
            Ok(Err(e)) => return Err(e),
            Err(_) => {
                return Err(SocketError::WriteTimeout {
                    host: host.to_string(),
                    port,
                    timeout_ms: write_timeout.as_millis() as u64,
                    bytes_written,
                });
            }
        }

        let duration = start_time.elapsed();

        Ok(SocketPrintResult {
            host: host.to_string(),
            port,
            bytes_sent: bytes_written,
            duration_ms: duration.as_millis() as u64,
            success: true,
        })
    }

    /// Convenience invocation helper accepting a deserialized SocketPrintRequest
    pub async fn print_socket(request: &SocketPrintRequest) -> Result<SocketPrintResult, SocketError> {
        let connect_timeout = Duration::from_millis(request.connect_timeout_ms);
        let write_timeout = Duration::from_millis(request.write_timeout_ms);
        Self::send_raw_stream(
            &request.host,
            request.port,
            &request.payload,
            connect_timeout,
            write_timeout,
        )
        .await
    }
}
