use super::engine::DirectSocketEngine;
    use super::error::SocketError;
    use crate::models::print::SocketPrintRequest;
    use std::time::Duration;
    use tokio::io::AsyncReadExt;
    use tokio::net::TcpListener;

    /// 1. Happy path: sends raw stream, verifies byte-for-byte fidelity and success flag
    #[tokio::test]
    async fn test_send_raw_stream_success() {
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("Failed to bind mock listener");
        let local_addr = listener.local_addr().expect("Failed to retrieve local addr");

        let test_payload = b"^XA^PW400^LL300^FO50,50^A0N,36,36^FDANLAbel Test^FS^XZ".to_vec();
        let expected_payload = test_payload.clone();

        // Spawn mock printer server
        let server_handle = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.expect("Accept failed");
            let mut received = Vec::new();
            socket.read_to_end(&mut received).await.expect("Read failed");
            received
        });

        // Client execution
        let result = DirectSocketEngine::send_raw_stream(
            &local_addr.ip().to_string(),
            local_addr.port(),
            &test_payload,
            Duration::from_millis(2000),
            Duration::from_millis(3000),
        )
        .await
        .expect("send_raw_stream should succeed");

        assert!(result.success);
        assert_eq!(result.bytes_sent, test_payload.len());
        assert_eq!(result.host, local_addr.ip().to_string());
        assert_eq!(result.port, local_addr.port());

        let server_received = server_handle.await.expect("Server task panicked");
        assert_eq!(server_received, expected_payload);
    }

    /// 2. Validation: Empty payload must return SocketError::EmptyPayload without connecting
    #[tokio::test]
    async fn test_send_raw_stream_empty_payload() {
        let result = DirectSocketEngine::send_raw_stream(
            "127.0.0.1",
            9100,
            &[],
            Duration::from_millis(500),
            Duration::from_millis(500),
        )
        .await;

        match result {
            Err(SocketError::EmptyPayload) => {}
            other => panic!("Expected SocketError::EmptyPayload, got {:?}", other),
        }
    }

    /// 3. Error Condition: Connection refused when target port has no listener
    #[tokio::test]
    async fn test_send_raw_stream_connection_refused() {
        // Bind and immediately drop listener to guarantee port is closed
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        drop(listener);

        let result = DirectSocketEngine::send_raw_stream(
            "127.0.0.1",
            port,
            b"TEST",
            Duration::from_millis(500),
            Duration::from_millis(500),
        )
        .await;

        match result {
            Err(SocketError::ConnectionFailed { port: p, source, .. }) => {
                assert_eq!(p, port);
                assert_eq!(source.kind(), std::io::ErrorKind::ConnectionRefused);
            }
            Err(SocketError::ConnectionTimeout { port: p, .. }) => {
                // Windows stealth mode drops SYN packets to closed ports without sending RST
                assert_eq!(p, port);
            }
            other => panic!("Expected ConnectionFailed or ConnectionTimeout, got {:?}", other),
        }
    }

    /// 4. Error Condition: Connection timeout on non-routable / silent IP
    #[tokio::test]
    async fn test_send_raw_stream_connection_timeout() {
        // RFC 5737 TEST-NET-1 (192.0.2.1) drops packets silently without RST
        let non_routable_ip = "192.0.2.1";
        let connect_timeout = Duration::from_millis(80);

        let result = DirectSocketEngine::send_raw_stream(
            non_routable_ip,
            9100,
            b"TEST",
            connect_timeout,
            Duration::from_millis(500),
        )
        .await;

        match result {
            Err(SocketError::ConnectionTimeout { host, timeout_ms, .. }) => {
                assert_eq!(host, non_routable_ip);
                assert_eq!(timeout_ms, 80);
            }
            other => panic!("Expected ConnectionTimeout, got {:?}", other),
        }
    }

    /// 5. Error Condition: Write timeout when receiver stalls and buffers saturate
    #[tokio::test]
    async fn test_send_raw_stream_write_timeout() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let local_addr = listener.local_addr().unwrap();

        // Server accepts connection but intentionally NEVER reads, freezing the TCP window
        let _server = tokio::spawn(async move {
            let (_sock, _) = listener.accept().await.unwrap();
            tokio::time::sleep(Duration::from_secs(10)).await;
        });

        // 8 MB payload guarantees TCP send buffer saturation
        let huge_payload = vec![0xAA; 8 * 1024 * 1024];
        let write_timeout = Duration::from_millis(100);

        let result = DirectSocketEngine::send_raw_stream(
            &local_addr.ip().to_string(),
            local_addr.port(),
            &huge_payload,
            Duration::from_millis(1000),
            write_timeout,
        )
        .await;

        match result {
            Err(SocketError::WriteTimeout { timeout_ms, bytes_written, .. }) => {
                assert_eq!(timeout_ms, 100);
                assert!(bytes_written < huge_payload.len());
            }
            other => panic!("Expected WriteTimeout, got {:?}", other),
        }
    }

    /// 6. Protocol Validation: TSPL command structure and CRLF formatting
    #[tokio::test]
    async fn test_tspl_payload_formatting() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let local_addr = listener.local_addr().unwrap();

        let tspl_commands = "SIZE 40 mm, 30 mm\r\nGAP 2 mm, 0 mm\r\nCLS\r\nTEXT 20,20,\"3\",0,1,1,\"HELLO\"\r\nPRINT 1,1\r\n";
        let payload = tspl_commands.as_bytes().to_vec();

        let server_handle = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = Vec::new();
            socket.read_to_end(&mut buf).await.unwrap();
            String::from_utf8(buf).unwrap()
        });

        let result = DirectSocketEngine::send_raw_stream(
            &local_addr.ip().to_string(),
            local_addr.port(),
            &payload,
            Duration::from_millis(1000),
            Duration::from_millis(1000),
        )
        .await
        .unwrap();

        assert_eq!(result.bytes_sent, payload.len());
        let received_str = server_handle.await.unwrap();
        assert_eq!(received_str, tspl_commands);
        assert!(received_str.ends_with("\r\n"));
    }

    /// 7. Protocol Validation: ESC/POS binary raster stream containing null bytes (0x00)
    #[tokio::test]
    async fn test_binary_raster_payload_fidelity() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let local_addr = listener.local_addr().unwrap();

        // ESC/POS GS v 0 binary bitmap payload with embedded nulls and control bytes
        let mut binary_payload = vec![0x1D, 0x76, 0x30, 0x00, 0x02, 0x00, 0x02, 0x00];
        binary_payload.extend_from_slice(&[0x00, 0xFF, 0x00, 0xAA]); // bitmap data
        binary_payload.extend_from_slice(&[0x1D, 0x56, 0x00]); // cut command

        let expected = binary_payload.clone();

        let server_handle = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = Vec::new();
            socket.read_to_end(&mut buf).await.unwrap();
            buf
        });

        let result = DirectSocketEngine::send_raw_stream(
            &local_addr.ip().to_string(),
            local_addr.port(),
            &binary_payload,
            Duration::from_millis(1000),
            Duration::from_millis(1000),
        )
        .await
        .unwrap();

        assert_eq!(result.bytes_sent, binary_payload.len());
        let received = server_handle.await.unwrap();
        assert_eq!(received, expected);
    }

    /// 8. Serde Model Contract Validation: JSON serialization / deserialization defaults
    #[test]
    fn test_socket_print_request_serde_defaults() {
        let json_input = r#"{
            "host": "192.168.1.150",
            "payload": [84, 69, 83, 84]
        }"#;

        let request: SocketPrintRequest = serde_json::from_str(json_input).expect("Deserialization failed");
        assert_eq!(request.host, "192.168.1.150");
        assert_eq!(request.port, 9100); // default applied
        assert_eq!(request.connect_timeout_ms, 5000); // default applied
        assert_eq!(request.write_timeout_ms, 10000); // default applied
        assert_eq!(request.payload, vec![84, 69, 83, 84]);
    }

    /// 9. IPv6 Literal Support: handles unbracketed IPv6 loopback
    #[tokio::test]
    async fn test_send_raw_stream_ipv6_loopback() {
        let listener = match TcpListener::bind("[::1]:0").await {
            Ok(l) => l,
            Err(_) => return, // IPv6 loopback not configured on host
        };
        let port = listener.local_addr().unwrap().port();
        let payload = b"IPV6_TEST_PAYLOAD".to_vec();
        let expected = payload.clone();

        let server_handle = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = Vec::new();
            socket.read_to_end(&mut buf).await.unwrap();
            buf
        });

        // Test with unbracketed "::1"
        let result = DirectSocketEngine::send_raw_stream(
            "::1",
            port,
            &payload,
            Duration::from_millis(2000),
            Duration::from_millis(2000),
        )
        .await
        .expect("IPv6 unbracketed connect should succeed");

        assert!(result.success);
        assert_eq!(result.bytes_sent, payload.len());
        let received = server_handle.await.unwrap();
        assert_eq!(received, expected);
    }
