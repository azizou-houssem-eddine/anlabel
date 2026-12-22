//! JSON-RPC bridge to the bundled C# `ANLAbel.PrintEngine` sidecar.
//!
//! The sidecar is the single source of truth for printer discovery, preflight,
//! preview rasterization, print dispatch, spool observation, data loading and
//! audit history. Rust stays intentionally thin: process lifecycle, line-delimited
//! JSON-RPC transport, per-method timeouts, crash recovery and stderr logging.

use serde_json::{json, Value};
use std::env;
use std::fs::OpenOptions;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Per-method request timeout. Dispatch may legitimately take minutes for a
/// large batch; interactive diagnostics stay short so the UI cannot hang.
pub fn timeout_for(method: &str) -> Duration {
    match method {
        "system.ping" | "system.info" | "system.shutdown" => Duration::from_secs(5),
        "printer.discover" | "print.monitorSpool" => Duration::from_secs(15),
        "print.preflight"
        | "print.preview"
        | "print.previewRaster"
        | "data.getSheetNames"
        | "data.getSheetsWithPreview"
        | "data.loadSheet" => Duration::from_secs(60),
        "print.dispatch" => Duration::from_secs(600),
        m if m.starts_with("history.") => Duration::from_secs(30),
        _ => DEFAULT_TIMEOUT,
    }
}

struct ChildProcess {
    process: Child,
    stdin: ChildStdin,
    responses: Receiver<Result<String, String>>,
}

struct EngineState {
    child: Option<ChildProcess>,
    next_id: u64,
}

/// Thread-safe, serialized JSON-RPC client for one sidecar process.
pub struct EngineClient {
    program: PathBuf,
    args: Vec<String>,
    state: Mutex<EngineState>,
}

impl EngineClient {
    /// Resolves the sidecar from `ANLABEL_PRINT_ENGINE_PATH`, next to the app
    /// executable, or from the development build output.
    pub fn from_env() -> Self {
        if let Some(path) = env::var_os("ANLABEL_PRINT_ENGINE_PATH") {
            let path = PathBuf::from(path);
            if !path.as_os_str().is_empty() {
                return Self::new(path, Vec::new());
            }
        }

        for candidate in candidate_paths() {
            if candidate.is_file() {
                return Self::new(candidate, Vec::new());
            }
        }

        Self::new(default_bundled_path(), Vec::new())
    }

    pub fn new(program: PathBuf, args: Vec<String>) -> Self {
        Self {
            program,
            args,
            state: Mutex::new(EngineState {
                child: None,
                next_id: 0,
            }),
        }
    }

    /// Explicit command constructor, primarily used by integration tests with
    /// a fake engine script.
    pub fn with_command(program: impl Into<PathBuf>, args: Vec<String>) -> Self {
        Self::new(program.into(), args)
    }

    pub fn program(&self) -> &Path {
        &self.program
    }

    /// Sends one JSON-RPC request using the method-specific timeout.
    pub fn call(&self, method: &str, params: Value) -> Result<Value, String> {
        self.call_with_timeout(method, params, timeout_for(method))
    }

    /// Sends one JSON-RPC request with an explicit timeout. On transport
    /// failure, timeout or EOF the child is killed and cleared so the next call
    /// starts a fresh engine.
    pub fn call_with_timeout(
        &self,
        method: &str,
        params: Value,
        timeout: Duration,
    ) -> Result<Value, String> {
        let mut guard = self
            .state
            .lock()
            .map_err(|_| "Print engine client lock was poisoned.".to_string())?;

        if guard.child.is_none() {
            guard.child = Some(self.spawn_process()?);
        }

        guard.next_id = guard.next_id.wrapping_add(1).max(1);
        let request_id = guard.next_id;
        let request = json!({
            "jsonrpc": "2.0",
            "id": request_id,
            "method": method,
            "params": params,
        });
        let mut line = serde_json::to_string(&request)
            .map_err(|err| format!("Failed to serialize print engine request: {err}"))?;
        line.push('\n');

        let mut reset_child = false;
        let outcome = {
            let process = guard
                .child
                .as_mut()
                .expect("child process was just ensured");

            if let Err(err) = process
                .stdin
                .write_all(line.as_bytes())
                .and_then(|_| process.stdin.flush())
            {
                reset_child = true;
                Err(format!("Failed to write to print engine: {err}"))
            } else {
                let deadline = Instant::now() + timeout;
                loop {
                    let remaining = deadline.saturating_duration_since(Instant::now());
                    if remaining.is_zero() {
                        reset_child = true;
                        break Err(format!(
                            "Print engine timed out after {} ms while handling '{}'.",
                            timeout.as_millis(),
                            method
                        ));
                    }

                    match process.responses.recv_timeout(remaining) {
                        Ok(Ok(raw)) => {
                            let value: Value = match serde_json::from_str(&raw) {
                                Ok(value) => value,
                                Err(err) => {
                                    reset_child = true;
                                    break Err(format!(
                                        "Print engine returned invalid JSON: {err}"
                                    ));
                                }
                            };

                            if let Some(response_id) = value.get("id") {
                                if response_id != &json!(request_id) {
                                    continue;
                                }
                            }

                            if let Some(error) = value.get("error").filter(|err| !err.is_null())
                            {
                                let message = error
                                    .get("message")
                                    .and_then(Value::as_str)
                                    .unwrap_or("Unknown print engine error");
                                let code = error
                                    .get("code")
                                    .and_then(Value::as_i64)
                                    .unwrap_or(-32603);
                                break Err(format!("Print engine error {code}: {message}"));
                            }

                            if let Some(result) = value.get("result") {
                                break Ok(result.clone());
                            }

                            reset_child = true;
                            break Err(
                                "Print engine response contained neither result nor error."
                                    .to_string(),
                            );
                        }
                        Ok(Err(err)) => {
                            reset_child = true;
                            break Err(err);
                        }
                        Err(RecvTimeoutError::Timeout) => {
                            reset_child = true;
                            break Err(format!(
                                "Print engine timed out after {} ms while handling '{}'.",
                                timeout.as_millis(),
                                method
                            ));
                        }
                        Err(RecvTimeoutError::Disconnected) => {
                            reset_child = true;
                            break Err("Print engine connection closed unexpectedly.".to_string());
                        }
                    }
                }
            }
        };

        if reset_child {
            if let Some(mut process) = guard.child.take() {
                kill_child(&mut process);
            }
        }

        outcome
    }

    /// Best-effort graceful shutdown for application exit. Falls back to kill
    /// if the sidecar does not exit promptly.
    pub fn shutdown(&self) {
        let _ = self.call_with_timeout("system.shutdown", json!({}), Duration::from_secs(2));

        let child = self
            .state
            .lock()
            .ok()
            .and_then(|mut guard| guard.child.take());

        if let Some(mut process) = child {
            let deadline = Instant::now() + Duration::from_millis(750);
            loop {
                match process.process.try_wait() {
                    Ok(Some(_)) => return,
                    Ok(None) if Instant::now() < deadline => {
                        thread::sleep(Duration::from_millis(25));
                    }
                    _ => break,
                }
            }
            kill_child(&mut process);
        }
    }

    fn spawn_process(&self) -> Result<ChildProcess, String> {
        if !self.program.is_file() {
            return Err(format!(
                "Print engine executable not found at '{}'. Bundle ANLAbel.PrintEngine or set ANLABEL_PRINT_ENGINE_PATH.",
                self.program.display()
            ));
        }

        let mut command = Command::new(&self.program);
        command
            .args(&self.args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(CREATE_NO_WINDOW);
        }

        let mut process = command.spawn().map_err(|err| {
            format!(
                "Failed to start print engine '{}': {err}",
                self.program.display()
            )
        })?;

        let stdin = process
            .stdin
            .take()
            .ok_or_else(|| "Print engine stdin pipe was unavailable.".to_string())?;
        let stdout = process
            .stdout
            .take()
            .ok_or_else(|| "Print engine stdout pipe was unavailable.".to_string())?;
        let stderr = process.stderr.take();

        let (sender, responses) = mpsc::channel();
        thread::Builder::new()
            .name("anlabel-print-engine-stdout".to_string())
            .spawn(move || {
                let reader = BufReader::new(stdout);
                for line in reader.lines() {
                    match line {
                        Ok(line) => {
                            if sender.send(Ok(line)).is_err() {
                                return;
                            }
                        }
                        Err(err) => {
                            let _ = sender
                                .send(Err(format!("Failed to read print engine output: {err}")));
                            return;
                        }
                    }
                }
                let _ = sender.send(Err("Print engine closed stdout unexpectedly.".to_string()));
            })
            .map_err(|err| format!("Failed to start print engine reader thread: {err}"))?;

        if let Some(stderr) = stderr {
            let _ = thread::Builder::new()
                .name("anlabel-print-engine-stderr".to_string())
                .spawn(move || {
                    let reader = BufReader::new(stderr);
                    for line in reader.lines().map_while(Result::ok) {
                        append_engine_log(&line);
                    }
                });
        }

        Ok(ChildProcess {
            process,
            stdin,
            responses,
        })
    }
}

impl Drop for EngineClient {
    fn drop(&mut self) {
        if let Ok(mut guard) = self.state.lock() {
            if let Some(mut process) = guard.child.take() {
                kill_child(&mut process);
            }
        }
    }
}

fn kill_child(process: &mut ChildProcess) {
    let _ = process.process.kill();
    let _ = process.process.wait();
}

fn append_engine_log(line: &str) {
    let Some(path) = engine_log_path() else {
        return;
    };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "[{timestamp}] {line}");
    }
}

fn engine_log_path() -> Option<PathBuf> {
    if let Some(path) = env::var_os("ANLABEL_PRINT_ENGINE_LOG") {
        if path.eq_ignore_ascii_case("off") {
            return None;
        }
        return Some(PathBuf::from(path));
    }
    let base = env::var_os("LOCALAPPDATA")
        .or_else(|| env::var_os("APPDATA"))
        .map(PathBuf::from)?;
    Some(base.join("ANLAbel").join("logs").join("print-engine.log"))
}

fn default_bundled_path() -> PathBuf {
    env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
        .unwrap_or_else(|| PathBuf::from("."))
        .join("ANLAbel.PrintEngine.exe")
}

fn candidate_paths() -> Vec<PathBuf> {
    let mut candidates = Vec::new();

    if let Ok(exe) = env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("ANLAbel.PrintEngine.exe"));
            candidates.push(dir.join("ANLAbel.PrintEngine-x86_64-pc-windows-msvc.exe"));
        }
    }

    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    candidates.push(
        manifest_dir
            .join("binaries")
            .join("ANLAbel.PrintEngine-x86_64-pc-windows-msvc.exe"),
    );
    for configuration in ["release", "debug"] {
        candidates.push(
            manifest_dir
                .join("..")
                .join("src")
                .join("ANLAbel.PrintEngine")
                .join("bin")
                .join(configuration)
                .join("net8.0-windows")
                .join("ANLAbel.PrintEngine.exe"),
        );
    }
    if let Ok(cwd) = env::current_dir() {
        candidates.push(
            cwd.join("src-tauri")
                .join("binaries")
                .join("ANLAbel.PrintEngine-x86_64-pc-windows-msvc.exe"),
        );
    }

    candidates
}

#[cfg(test)]
mod tests {
    use super::timeout_for;
    use std::time::Duration;

    #[test]
    fn dispatch_has_long_timeout_and_ping_short() {
        assert_eq!(timeout_for("print.dispatch"), Duration::from_secs(600));
        assert_eq!(timeout_for("system.ping"), Duration::from_secs(5));
        assert_eq!(timeout_for("history.query"), Duration::from_secs(30));
        assert_eq!(timeout_for("unknown.method"), Duration::from_secs(30));
    }
}
