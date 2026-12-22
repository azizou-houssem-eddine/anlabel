use anlabel_desktop_lib::network::error::SocketError;
use anlabel_desktop_lib::network::DirectSocketEngine;
use std::time::Duration;
use tokio::io::AsyncReadExt;
use tokio::net::TcpListener;

/// Adversarial Test 1: IPv6 bracketed "[::1]" handling
#[tokio::test]
async fn test_adversarial_ipv6_bracketed() {
    let listener = match TcpListener::bind("[::1]:0").await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("Skipping IPv6 test (IPv6 not supported on this host interface): {}", e);
            return;
        }
    };
    let port = listener.local_addr().unwrap().port();
    let payload = b"BRACKETED_IPV6_PAYLOAD".to_vec();
    let expected = payload.clone();

    let server_handle = tokio::spawn(async move {
        let (mut socket, _) = listener.accept().await.unwrap();
        let mut buf = Vec::new();
        socket.read_to_end(&mut buf).await.unwrap();
        buf
    });

    let result = DirectSocketEngine::send_raw_stream(
        "[::1]",
        port,
        &payload,
        Duration::from_millis(2000),
        Duration::from_millis(2000),
    )
    .await
    .expect("IPv6 bracketed '[::1]' connect should succeed");

    assert!(result.success);
    assert_eq!(result.bytes_sent, payload.len());
    let received = server_handle.await.unwrap();
    assert_eq!(received, expected);
}

/// Adversarial Test 2: IPv6 unbracketed "::1" handling
#[tokio::test]
async fn test_adversarial_ipv6_unbracketed() {
    let listener = match TcpListener::bind("[::1]:0").await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("Skipping IPv6 test: {}", e);
            return;
        }
    };
    let port = listener.local_addr().unwrap().port();
    let payload = b"UNBRACKETED_IPV6_PAYLOAD".to_vec();
    let expected = payload.clone();

    let server_handle = tokio::spawn(async move {
        let (mut socket, _) = listener.accept().await.unwrap();
        let mut buf = Vec::new();
        socket.read_to_end(&mut buf).await.unwrap();
        buf
    });

    let result = DirectSocketEngine::send_raw_stream(
        "::1",
        port,
        &payload,
        Duration::from_millis(2000),
        Duration::from_millis(2000),
    )
    .await
    .expect("IPv6 unbracketed '::1' connect should succeed");

    assert!(result.success);
    assert_eq!(result.bytes_sent, payload.len());
    let received = server_handle.await.unwrap();
    assert_eq!(received, expected);
}

/// Adversarial Test 3: IPv6 bracketed and unbracketed with surrounding whitespace
#[tokio::test]
async fn test_adversarial_ipv6_whitespace_trimming() {
    let listener = match TcpListener::bind("[::1]:0").await {
        Ok(l) => l,
        Err(_) => return,
    };
    let port = listener.local_addr().unwrap().port();
    let payload = b"TRIMMED_IPV6_PAYLOAD".to_vec();

    // Server receives twice
    let server_handle = tokio::spawn(async move {
        let mut results = Vec::new();
        for _ in 0..2 {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buf = Vec::new();
            socket.read_to_end(&mut buf).await.unwrap();
            results.push(buf);
        }
        results
    });

    // Sub-case A: "  [::1]  "
    let res_a = DirectSocketEngine::send_raw_stream(
        "   [::1]   ",
        port,
        &payload,
        Duration::from_millis(2000),
        Duration::from_millis(2000),
    )
    .await
    .expect("Whitespace-padded bracketed '[::1]' should succeed");
    assert!(res_a.success);

    // Sub-case B: "  ::1  "
    let res_b = DirectSocketEngine::send_raw_stream(
        "   ::1   ",
        port,
        &payload,
        Duration::from_millis(2000),
        Duration::from_millis(2000),
    )
    .await
    .expect("Whitespace-padded unbracketed '::1' should succeed");
    assert!(res_b.success);

    let server_received = server_handle.await.unwrap();
    assert_eq!(server_received.len(), 2);
    assert_eq!(server_received[0], payload);
    assert_eq!(server_received[1], payload);
}

/// Adversarial Test 4: Malformed host inputs fail gracefully with ConnectionFailed
#[tokio::test]
async fn test_adversarial_malformed_host() {
    let malformed_hosts = vec![
        "[::1",       // Missing closing bracket
        "::1]",       // Missing opening bracket
        "[[::1]]",    // Double bracket
        "999.999.999.999", // Invalid IPv4
        "invalid_host_name_that_does_not_exist_at_all_12345.local",
    ];

    for host in malformed_hosts {
        let res = DirectSocketEngine::send_raw_stream(
            host,
            9100,
            b"TEST",
            Duration::from_millis(300),
            Duration::from_millis(300),
        )
        .await;

        match res {
            Err(SocketError::ConnectionFailed { .. }) | Err(SocketError::ConnectionTimeout { .. }) => {
                // Expected graceful failure mode
            }
            Ok(_) => panic!("Malformed host '{}' should not have succeeded", host),
            Err(other) => panic!("Unexpected error for host '{}': {:?}", host, other),
        }
    }
}

/// Adversarial Test 5: Multi-chunk 256KB payload integrity
#[tokio::test]
async fn test_adversarial_multi_chunk_payload_integrity() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let local_addr = listener.local_addr().unwrap();

    // 256 KB payload (spanning 4 * 64KB chunks)
    let mut large_payload = Vec::with_capacity(256 * 1024);
    for i in 0..(256 * 1024) {
        large_payload.push((i % 251) as u8);
    }
    let expected = large_payload.clone();

    let server_handle = tokio::spawn(async move {
        let (mut socket, _) = listener.accept().await.unwrap();
        let mut buf = Vec::new();
        socket.read_to_end(&mut buf).await.unwrap();
        buf
    });

    let result = DirectSocketEngine::send_raw_stream(
        "127.0.0.1",
        local_addr.port(),
        &large_payload,
        Duration::from_millis(2000),
        Duration::from_millis(5000),
    )
    .await
    .expect("Multi-chunk send should succeed");

    assert!(result.success);
    assert_eq!(result.bytes_sent, large_payload.len());

    let received = server_handle.await.unwrap();
    assert_eq!(received.len(), expected.len());
    assert_eq!(received, expected);
}

/// Adversarial Test 6: Zero connect timeout edge case
#[tokio::test]
async fn test_adversarial_zero_or_tiny_connect_timeout() {
    // 1 microsecond timeout should immediately timeout on remote/non-routable IP
    let res = DirectSocketEngine::send_raw_stream(
        "192.0.2.1",
        9100,
        b"TEST",
        Duration::from_micros(1),
        Duration::from_millis(500),
    )
    .await;

    match res {
        Err(SocketError::ConnectionTimeout { .. }) => {}
        Err(SocketError::ConnectionFailed { .. }) => {}
        other => panic!("Expected timeout or connection failure, got {:?}", other),
    }
}
