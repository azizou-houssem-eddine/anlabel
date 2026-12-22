use std::sync::atomic::Ordering;
    use super::engine::{WinSpoolEngine, CHUNK_SIZE};
    use super::errors::SpoolerError;
    use super::handle::SafePrinterHandle;
    use super::mock::MockWinSpoolDriver;
    use super::types::DiscoveredPrinter;

    #[test]
    fn test_parameter_validation_empty_printer_name() {
        let driver = MockWinSpoolDriver::new();
        let engine = WinSpoolEngine::new(driver);

        let err = engine.execute_raw_job("", "Doc1", b"TEST").unwrap_err();
        assert_eq!(err, SpoolerError::EmptyPrinterName);

        let err2 = engine.execute_raw_job("   ", "Doc1", b"TEST").unwrap_err();
        assert_eq!(err2, SpoolerError::EmptyPrinterName);
    }

    #[test]
    fn test_parameter_validation_null_in_printer_name() {
        let driver = MockWinSpoolDriver::new();
        let engine = WinSpoolEngine::new(driver);

        let err = engine.execute_raw_job("Zebra\0Printer", "Doc1", b"TEST").unwrap_err();
        assert_eq!(err, SpoolerError::InvalidPrinterName);
    }

    #[test]
    fn test_parameter_validation_null_in_doc_name() {
        let driver = MockWinSpoolDriver::new();
        let engine = WinSpoolEngine::new(driver);

        let err = engine.execute_raw_job("Zebra", "Bad\0Doc", b"TEST").unwrap_err();
        assert_eq!(err, SpoolerError::InvalidDocName);
    }

    #[test]
    fn test_parameter_validation_empty_payload() {
        let driver = MockWinSpoolDriver::new();
        let engine = WinSpoolEngine::new(driver);

        let err = engine.execute_raw_job("Zebra", "Doc1", &[]).unwrap_err();
        assert_eq!(err, SpoolerError::EmptyPayload);
    }

    #[test]
    fn test_successful_small_payload_execution() {
        let driver = MockWinSpoolDriver::new();
        let engine = WinSpoolEngine::new(driver.clone());

        let payload = b"^XA^FO50,50^A0N,50,50^FDTEST^FS^XZ";
        let res = engine.execute_raw_job("TSC TTP-244", "Label1", payload).unwrap();

        assert_eq!(res.job_id, 1001);
        assert_eq!(res.bytes_written, payload.len());
        assert!(res.success);

        assert_eq!(driver.state.open_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.start_doc_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.start_page_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.write_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.end_page_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.end_doc_calls.load(Ordering::SeqCst), 1);

        let chunks = driver.state.recorded_chunks.lock().unwrap();
        assert_eq!(chunks.len(), 1);
        assert_eq!(chunks[0], payload);
    }

    #[test]
    fn test_64kb_chunking_exact_boundary() {
        let driver = MockWinSpoolDriver::new();
        let engine = WinSpoolEngine::new(driver.clone());

        let total_size = 150 * 1024;
        let payload = vec![0x55u8; total_size];

        let res = engine.execute_raw_job("TSC TTP-244", "LargeJob", &payload).unwrap();
        assert_eq!(res.bytes_written, total_size);

        let chunks = driver.state.recorded_chunks.lock().unwrap();
        assert_eq!(chunks.len(), 3);
        assert_eq!(chunks[0].len(), CHUNK_SIZE);
        assert_eq!(chunks[1].len(), CHUNK_SIZE);
        assert_eq!(chunks[2].len(), total_size - (2 * CHUNK_SIZE));
    }

    #[test]
    fn test_failure_at_open_aborts_pipeline() {
        let driver = MockWinSpoolDriver::new();
        driver.state.fail_at_open.store(true, Ordering::SeqCst);
        let engine = WinSpoolEngine::new(driver.clone());

        let err = engine.execute_raw_job("GhostPrinter", "Doc1", b"TEST").unwrap_err();
        match err {
            SpoolerError::OpenPrinterFailed { code, .. } => assert_eq!(code, 5),
            other => panic!("Unexpected error: {:?}", other),
        }

        assert_eq!(driver.state.start_doc_calls.load(Ordering::SeqCst), 0);
        assert_eq!(driver.state.write_calls.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn test_failure_at_write_chunk_invokes_cleanup_guards() {
        let driver = MockWinSpoolDriver::new();
        driver.state.fail_at_write_chunk_idx.store(2, Ordering::SeqCst);
        let engine = WinSpoolEngine::new(driver.clone());

        let payload = vec![0xAAu8; 130 * 1024]; // 2+ chunks
        let err = engine.execute_raw_job("Zebra", "FailOn2", &payload).unwrap_err();

        match err {
            SpoolerError::WritePrinterFailed { code, .. } => assert_eq!(code, 29),
            other => panic!("Unexpected error: {:?}", other),
        }

        assert_eq!(driver.state.end_page_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.end_doc_calls.load(Ordering::SeqCst), 1);
    }

    #[test]
    fn test_safe_handle_raii_drop_and_into_raw() {
        let handle = SafePrinterHandle::mock(100);
        assert!(handle.is_valid());
        let raw = handle.into_raw();
        #[cfg(target_os = "windows")]
        assert_eq!(raw.0 as usize, 100);
        #[cfg(not(target_os = "windows"))]
        assert_eq!(raw.0, 100);
    }

    #[test]
    fn test_enum_printers_mock_discovery() {
        let mock_list = vec![
            DiscoveredPrinter {
                name: "TSC TTP-244 Pro".into(),
                port_name: "USB001".into(),
                driver_name: "TSC TTP-244 Pro".into(),
                is_default: true,
                is_network: false,
                status: "Ready".into(),
                server_name: None,
            },
            DiscoveredPrinter {
                name: "Zebra ZD420 Network".into(),
                port_name: "192.168.1.120:9100".into(),
                driver_name: "ZDesigner ZD420-203dpi ZPL".into(),
                is_default: false,
                is_network: true,
                status: "Paper Jam".into(),
                server_name: None,
            },
        ];

        let driver = MockWinSpoolDriver::with_printers(mock_list.clone());
        let engine = WinSpoolEngine::new(driver);

        let discovered = engine.get_printers().unwrap();
        assert_eq!(discovered.len(), 2);
        assert_eq!(discovered[0].name, "TSC TTP-244 Pro");
        assert!(discovered[0].is_default);
        assert_eq!(discovered[1].status, "Paper Jam");
    }

    #[test]
    fn test_partial_write_printer_loops_and_recovers() {
        let driver = MockWinSpoolDriver::new();
        // Force write_printer to write at most 500 bytes per call
        driver.state.partial_write_limit.store(500, Ordering::SeqCst);
        let engine = WinSpoolEngine::new(driver.clone());

        // 2,345-byte payload
        let payload = (0..2345).map(|i| (i % 256) as u8).collect::<Vec<u8>>();
        let res = engine.execute_raw_job("Zebra ZD420", "PartialDoc", &payload).unwrap();

        assert_eq!(res.bytes_written, payload.len());
        assert!(res.success);

        // Verify all chunks combined reconstruct original payload
        let chunks = driver.state.recorded_chunks.lock().unwrap();
        let flattened: Vec<u8> = chunks.iter().flat_map(|c| c.clone()).collect();
        assert_eq!(flattened, payload);
        assert!(chunks.len() >= 5); // 2345 / 500 = 5 calls
    }

    #[test]
    fn test_partial_write_multi_chunk_boundaries() {
        let driver = MockWinSpoolDriver::new();
        // Force write_printer to write at most 17,000 bytes per call (not a divisor of 65,536)
        driver.state.partial_write_limit.store(17_000, Ordering::SeqCst);
        let engine = WinSpoolEngine::new(driver.clone());

        // 150 KB payload spanning 3 distinct 64KB chunks
        let total_size = 150 * 1024;
        let payload: Vec<u8> = (0..total_size).map(|i| (i % 251) as u8).collect();

        let res = engine.execute_raw_job("Zebra ZD420", "MultiChunkPartial", &payload).unwrap();
        assert_eq!(res.bytes_written, total_size);
        assert!(res.success);

        assert_eq!(driver.state.open_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.start_doc_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.start_page_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.end_page_calls.load(Ordering::SeqCst), 1);
        assert_eq!(driver.state.end_doc_calls.load(Ordering::SeqCst), 1);

        // Verify byte-for-byte fidelity across all fragmented chunk writes
        let chunks = driver.state.recorded_chunks.lock().unwrap();
        let flattened: Vec<u8> = chunks.iter().flat_map(|c| c.clone()).collect();
        assert_eq!(flattened, payload);
        // Chunk 1 (65536): 17000*3 + 14536 = 4 writes
        // Chunk 2 (65536): 17000*3 + 14536 = 4 writes
        // Chunk 3 (22528): 17000 + 5528 = 2 writes
        // Total expected writes = 10
        assert_eq!(chunks.len(), 10);
    }

    #[test]
    #[cfg(target_os = "windows")]
    fn test_native_winspool_enum_printers_live() {
        use super::driver::{NativeWinSpoolDriver, WinSpoolDriver};

        let driver = NativeWinSpoolDriver;
        let res = driver.enum_printers();
        assert!(res.is_ok(), "Native enum_printers failed: {:?}", res.err());
        let printers = res.unwrap();
        println!("Live Windows printers discovered: {}", printers.len());
        for p in &printers {
            assert!(!p.name.is_empty(), "Printer name must not be empty");
            println!("  - Printer: '{}', Port: '{}', Driver: '{}', Default: {}", 
                p.name, p.port_name, p.driver_name, p.is_default);
        }
    }

