import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Printer,
  Wifi,
  Terminal,
  Play,
  RefreshCw,
  Monitor,
  History,
  Sliders,
} from "lucide-react";
import { DiscoveredPrinter, PrintJobResult, SocketPrintResult } from "./types/printer";
import { Toolbar, KonvaCanvas, ObjectPropertiesPanel, useCanvasStore } from "./canvas";
import { DataGrid } from "./data/components/DataGrid";
import { OperatorStation, useOperatorStore } from "./operator";
import { HistoryDrawer, HistoryTable, useHistoryStore } from "./history";

export const App: React.FC = () => {
  const [printers, setPrinters] = useState<DiscoveredPrinter[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string>("");
  const [loadingPrinters, setLoadingPrinters] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"designer" | "inspector" | "operator" | "history">("designer");
  const [rightPanelTab, setRightPanelTab] = useState<"properties" | "hardware">("properties");
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const isKioskMode = useOperatorStore((s) => s.isKioskMode);
  const setKioskMode = useOperatorStore((s) => s.setKioskMode);
  const [directIp, setDirectIp] = useState<string>("192.168.1.200");
  const [directPort, setDirectPort] = useState<number>(9100);
  const [logOutput, setLogOutput] = useState<string[]>([]);
  const [commandPayload, setCommandPayload] = useState<string>(
    "SIZE 40 mm, 30 mm\r\nGAP 2 mm, 0\r\nCLS\r\nTEXT 50,50,\"3\",0,1,1,\"ANLABEL TEST\"\r\nPRINT 1,1\r\n"
  );

  // Auto-switch to properties panel when an object is selected in designer view
  useEffect(() => {
    if (selectedIds.length > 0 && activeTab === "designer") {
      setRightPanelTab("properties");
    }
  }, [selectedIds, activeTab]);

  const appendLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogOutput((prev) => [`[${timestamp}] ${msg}`, ...prev.slice(0, 50)]);
  };

  const fetchPrinters = async () => {
    setLoadingPrinters(true);
    appendLog("Scanning Windows WinSpool printer queues...");
    try {
      const result = await invoke<DiscoveredPrinter[]>("get_system_printers");
      setPrinters(result);
      if (result.length > 0) {
        const defaultP = result.find((p) => p.isDefault) || result[0];
        setSelectedPrinter(defaultP.name);
        appendLog(`Found ${result.length} queues. Default selected: ${defaultP.name}`);
      } else {
        appendLog("No Windows printer queues discovered.");
      }
    } catch (err: unknown) {
      appendLog(`Error querying printers: ${String(err)}`);
    } finally {
      setLoadingPrinters(false);
    }
  };

  useEffect(() => {
    fetchPrinters();
    useHistoryStore.getState().initHistory();
  }, []);

  if (isKioskMode) {
    return <OperatorStation onExitKiosk={() => { setKioskMode(false); setActiveTab("designer"); }} />;
  }

  const handleTestSpoolPrint = async () => {
    if (!selectedPrinter) {
      appendLog("Warning: No printer selected.");
      return;
    }
    appendLog(`Dispatching RAW spool job to [${selectedPrinter}]...`);
    try {
      const encoder = new TextEncoder();
      const rawBytes = Array.from(encoder.encode(commandPayload));
      const res = await invoke<PrintJobResult>("print_raw_spool", {
        request: {
          printerName: selectedPrinter,
          docName: "ANLAbel RAW Spool Test",
          payload: rawBytes,
        },
      });
      appendLog(`Spool success: Job #${res.jobId}, wrote ${res.bytesWritten} bytes.`);
    } catch (err: unknown) {
      appendLog(`Spool failure: ${String(err)}`);
    }
  };

  const handleTestSocketPrint = async () => {
    appendLog(`Connecting to direct TCP socket ${directIp}:${directPort}...`);
    try {
      const encoder = new TextEncoder();
      const rawBytes = Array.from(encoder.encode(commandPayload));
      const res = await invoke<SocketPrintResult>("print_raw_socket", {
        request: {
          host: directIp,
          port: directPort,
          connectTimeoutMs: 3000,
          writeTimeoutMs: 5000,
          payload: rawBytes,
        },
      });
      appendLog(`Socket print success: wrote ${res.bytesSent} bytes in ${res.durationMs}ms.`);
    } catch (err: unknown) {
      appendLog(`Socket failure: ${String(err)}`);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-slate-100 text-slate-800">
      {/* Top Application Bar */}
      <header className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded bg-blue-600 flex items-center justify-center text-white font-bold text-sm shadow">
            AL
          </div>
          <div>
            <h1 className="font-semibold text-slate-900 leading-tight">ANLAbel Desktop</h1>
            <p className="text-xs text-slate-500">Tauri v2 + Native WinSpool / TCP 9100 Engine</p>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex space-x-1 bg-slate-100 p-1 rounded-md border border-slate-200 text-xs font-medium">
          <button
            onClick={() => setActiveTab("designer")}
            className={`px-3 py-1.5 rounded transition ${
              activeTab === "designer" ? "bg-white text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Design Canvas
          </button>
          <button
            onClick={() => setActiveTab("inspector")}
            className={`px-3 py-1.5 rounded transition ${
              activeTab === "inspector" ? "bg-white text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Live Command Stream
          </button>
          <button
            onClick={() => {
              setKioskMode(true);
            }}
            className={`px-3 py-1.5 rounded transition flex items-center space-x-1 ${
              activeTab === "operator" ? "bg-white text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>Operator Kiosk</span>
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`px-3 py-1.5 rounded transition flex items-center space-x-1 ${
              activeTab === "history" ? "bg-white text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Print History</span>
          </button>
        </div>

        {/* Queue Selector */}
        <div className="flex items-center space-x-2">
          <Printer className="w-4 h-4 text-slate-500" />
          <select
            value={selectedPrinter}
            onChange={(e) => setSelectedPrinter(e.target.value)}
            className="text-xs border border-slate-300 rounded px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            disabled={loadingPrinters}
          >
            {printers.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} {p.isDefault ? " (Default)" : ""}
              </option>
            ))}
          </select>
          <button
            onClick={fetchPrinters}
            disabled={loadingPrinters}
            title="Refresh Windows Printers"
            className="p-1.5 hover:bg-slate-200 rounded text-slate-600 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingPrinters ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side: Active Workspace */}
        <main className="flex-1 flex flex-col p-4 overflow-y-auto">
          {activeTab === "designer" && (
            <div className="flex-1 flex flex-col bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden min-h-[500px]">
              <Toolbar />
              <div className="flex-1 overflow-hidden relative">
                <KonvaCanvas />
              </div>
              <DataGrid />
            </div>
          )}

          {activeTab === "inspector" && (
            <div className="flex-1 flex flex-col bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
                <div className="flex items-center space-x-2">
                  <Terminal className="w-4 h-4 text-slate-600" />
                  <span className="font-medium text-xs text-slate-700">RAW Command Payload Editor</span>
                </div>
                <span className="text-xs text-slate-400">{commandPayload.length} bytes</span>
              </div>
              <textarea
                value={commandPayload}
                onChange={(e) => setCommandPayload(e.target.value)}
                className="flex-1 font-mono text-xs bg-slate-900 text-emerald-400 p-3 rounded border border-slate-700 focus:outline-none resize-none"
                spellCheck={false}
              />
            </div>
          )}

          {activeTab === "operator" && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <OperatorStation onExitKiosk={() => setActiveTab("designer")} />
            </div>
          )}

          {activeTab === "history" && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <HistoryTable />
            </div>
          )}
        </main>

        {/* Right Side: Object Properties & Print Engine Control Panel */}
        <aside className="w-96 bg-white border-l border-slate-200 flex flex-col shadow-sm overflow-hidden">
          {activeTab === "designer" && (
            <div className="flex border-b border-slate-200 bg-slate-100 p-1 shrink-0">
              <button
                onClick={() => setRightPanelTab("properties")}
                className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded transition flex items-center justify-center space-x-1.5 ${
                  rightPanelTab === "properties"
                    ? "bg-white text-blue-600 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Object Properties</span>
              </button>
              <button
                onClick={() => setRightPanelTab("hardware")}
                className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded transition flex items-center justify-center space-x-1.5 ${
                  rightPanelTab === "hardware"
                    ? "bg-white text-blue-600 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Hardware Queue</span>
              </button>
            </div>
          )}

          {activeTab === "designer" && rightPanelTab === "properties" ? (
            <div className="flex-1 overflow-hidden">
              <ObjectPropertiesPanel />
            </div>
          ) : (
            <div className="flex-1 flex flex-col p-4 overflow-y-auto">
              <h3 className="font-semibold text-xs text-slate-900 uppercase tracking-wider mb-3">
                Hardware Dispatch Controls
              </h3>

              {/* Win32 RAW Spooler Action Card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md mb-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 flex items-center">
                    <Printer className="w-3.5 h-3.5 mr-1.5 text-blue-600" /> WinSpool RAW Queue
                  </span>
                  <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-mono">
                    winspool.drv
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mb-2">
                  Bypasses GDI raster driver. Sends raw TSPL/ZPL/ESC-POS directly to queue.
                </p>
                <button
                  onClick={handleTestSpoolPrint}
                  disabled={!selectedPrinter}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-1.5 px-3 rounded text-xs flex items-center justify-center space-x-1.5 transition disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Send RAW to Selected Queue</span>
                </button>
              </div>

              {/* Direct TCP Port 9100 Socket Action Card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md mb-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 flex items-center">
                    <Wifi className="w-3.5 h-3.5 mr-1.5 text-emerald-600" /> Direct TCP Socket
                  </span>
                  <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-mono">
                    Port 9100
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  <div className="col-span-2">
                    <label className="text-[10px] text-slate-500 block mb-0.5">Printer IP</label>
                    <input
                      type="text"
                      value={directIp}
                      onChange={(e) => setDirectIp(e.target.value)}
                      className="w-full text-xs font-mono border border-slate-300 rounded px-2 py-1 bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 block mb-0.5">Port</label>
                    <input
                      type="number"
                      value={directPort}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setDirectPort(isNaN(val) ? 9100 : Math.max(1, Math.min(65535, val)));
                      }}
                      className="w-full text-xs font-mono border border-slate-300 rounded px-2 py-1 bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  onClick={handleTestSocketPrint}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-1.5 px-3 rounded text-xs flex items-center justify-center space-x-1.5 transition"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Transmit via Raw Socket</span>
                </button>
              </div>

              {/* Engine Output Console */}
              <div className="flex-1 flex flex-col min-h-0 border border-slate-200 rounded-md p-2 bg-slate-900 text-slate-200">
                <div className="flex items-center justify-between border-b border-slate-800 pb-1 mb-1">
                  <span className="text-[10px] font-mono text-slate-400">Engine Event Log</span>
                  <button
                    onClick={() => setLogOutput([])}
                    className="text-[9px] text-slate-500 hover:text-slate-300 transition"
                  >
                    Clear
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto font-mono text-[10px] leading-4 space-y-1">
                  {logOutput.length === 0 ? (
                    <span className="text-slate-600 italic">No events logged yet.</span>
                  ) : (
                    logOutput.map((l, idx) => <div key={idx}>{l}</div>)
                  )}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Print Audit History Drawer Inspector */}
      <HistoryDrawer />
    </div>
  );
};

export default App;
