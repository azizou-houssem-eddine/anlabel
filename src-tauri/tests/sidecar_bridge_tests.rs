use anlabel_desktop_lib::sidecar::EngineClient;
use serde_json::json;
use std::path::PathBuf;
use std::time::Duration;

fn resolve_node() -> PathBuf {
    if let Some(path) = std::env::var_os("NODE").map(PathBuf::from) {
        if path.is_file() {
            return path;
        }
    }
    let exe = if cfg!(windows) { "node.exe" } else { "node" };
    if let Some(paths) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&paths) {
            let candidate = dir.join(exe);
            if candidate.is_file() {
                return candidate;
            }
        }
    }
    PathBuf::from(exe)
}

fn fake_engine() -> EngineClient {
    let script = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests")
        .join("fixtures")
        .join("fake_engine.mjs");
    EngineClient::with_command(resolve_node(), vec![script.to_string_lossy().to_string()])
}

#[test]
fn ping_and_echo_roundtrip() {
    let client = fake_engine();
    let ping = client.call("system.ping", json!({})).expect("ping succeeds");
    assert_eq!(ping["status"], "ok");
    assert_eq!(ping["version"], "test");

    let echo = client
        .call("test.echo", json!({ "hello": "world", "n": 42 }))
        .expect("echo succeeds");
    assert_eq!(echo["hello"], "world");
    assert_eq!(echo["n"], 42);
}

#[test]
fn rpc_error_is_mapped_without_killing_engine() {
    let client = fake_engine();
    let first = client
        .call("test.counter", json!({}))
        .expect("counter succeeds");
    assert_eq!(first["counter"], 1);

    let error = client
        .call("test.error", json!({}))
        .expect_err("rpc error is mapped to Err");
    assert!(error.contains("simulated failure"), "unexpected error: {error}");
    assert!(error.contains("-32001"), "unexpected error code: {error}");

    let second = client
        .call("test.counter", json!({}))
        .expect("counter still works");
    assert_eq!(
        second["counter"], 2,
        "engine must remain alive after an application-level RPC error"
    );
}

#[test]
fn timeout_kills_and_respawns_engine() {
    let client = fake_engine();
    let first = client
        .call("test.counter", json!({}))
        .expect("initial counter succeeds");
    assert_eq!(first["counter"], 1);

    let error = client
        .call_with_timeout("test.hang", json!({}), Duration::from_millis(120))
        .expect_err("hang times out");
    assert!(error.contains("timed out"), "unexpected error: {error}");

    let after = client
        .call("test.counter", json!({}))
        .expect("fresh engine responds");
    assert_eq!(
        after["counter"], 1,
        "timed-out engine should have been killed and a new process spawned"
    );
}

#[test]
fn crash_eof_is_reported_and_respawns_engine() {
    let client = fake_engine();
    let first = client
        .call("test.counter", json!({}))
        .expect("initial counter succeeds");
    assert_eq!(first["counter"], 1);

    let error = client
        .call("test.crash", json!({}))
        .expect_err("crash is reported");
    assert!(
        error.contains("closed") || error.contains("crashed") || error.contains("EOF"),
        "unexpected error: {error}"
    );

    let after = client
        .call("test.counter", json!({}))
        .expect("respawned engine responds");
    assert_eq!(after["counter"], 1);
}

#[test]
fn large_payload_roundtrips_over_stdout() {
    let client = fake_engine();
    let result = client
        .call("test.large", json!({ "size": 1_200_000 }))
        .expect("large response succeeds");
    let payload = result["payload"].as_str().expect("payload string");
    assert_eq!(payload.len(), 1_200_000);
}

#[test]
fn missing_executable_returns_clear_error() {
    let missing = std::env::temp_dir().join("anlabel-missing-print-engine.exe");
    let client = EngineClient::new(missing, Vec::new());
    let error = client
        .call("system.ping", json!({}))
        .expect_err("missing executable fails");
    assert!(
        error.contains("not found") && error.contains("ANLABEL_PRINT_ENGINE_PATH"),
        "unexpected error: {error}"
    );
}

#[test]
fn shutdown_terminates_process_cleanly() {
    let client = fake_engine();
    let ping = client.call("system.ping", json!({})).expect("ping succeeds");
    assert_eq!(ping["status"], "ok");
    client.shutdown();

    let after = client
        .call("system.ping", json!({}))
        .expect("engine relaunches after shutdown");
    assert_eq!(after["status"], "ok");
}
