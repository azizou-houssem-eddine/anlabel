import React, { useEffect, useState } from "react";
import {
  Printer,
  RefreshCw,
  Monitor,
  History,
  Sliders,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { DiscoveredPrinter } from "./printing/types";
import { printService } from "./printing/printService";
import { Toolbar, KonvaCanvas, ObjectPropertiesPanel, useCanvasStore } from "./canvas";
import { DataGrid } from "./data/components/DataGrid";
import { OperatorStation, useOperatorStore } from "./operator";
import { HistoryDrawer, HistoryTable, useHistoryStore } from "./history";

export const App: React.FC = () => {
  const [printers, setPrinters] = useState<DiscoveredPrinter[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string>("");
  const [loadingPrinters, setLoadingPrinters] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"designer" | "operator" | "history">("designer");
  const [rightPanelTab, setRightPanelTab] = useState<"properties" | "hardware">("properties");
  const selectedIds = useCanvasStore((s) => s.selectedIds);
  const isKioskMode = useOperatorStore((s) => s.isKioskMode);
  const setKioskMode = useOperatorStore((s) => s.setKioskMode);
  const [engineInfo, setEngineInfo] = useState<{ engine: string; version: string; framework: string; capabilities: string[] } | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [logOutput, setLogOutput] = useState<string[]>([]);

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
    setEngineError(null);
    appendLog("Querying ANLAbel.PrintEngine for Windows printer queues...");
    try {
      const [info, result] = await Promise.all([
        printService.getEngineInfo().catch(() => null),
        printService.discoverPrinters(),
      ]);
      setEngineInfo(info);
      setPrinters(result);
      if (result.length > 0) {
        const defaultP = result.find((p) => p.isDefault) || result[0];
        setSelectedPrinter(defaultP.name);
        appendLog(`Found ${result.length} queues. Default selected: ${defaultP.name}`);
      } else {
        appendLog("No Windows printer queues discovered.");
      }
    } catch (err: unknown) {
      const msg = String(err);
      setEngineError(msg);
      appendLog(`Error querying printers: ${msg}`);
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
            <p className="text-xs text-slate-500">Tauri v2 + ANLAbel.PrintEngine Sidecar</p>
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
                Print Engine Status
              </h3>

              {/* Read-only Sidecar Status Card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md mb-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 flex items-center">
                    {engineError ? (
                      <AlertCircle className="w-3.5 h-3.5 mr-1.5 text-red-600" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                    )}
                    {engineInfo ? `${engineInfo.engine} v${engineInfo.version}` : "ANLAbel.PrintEngine"}
                  </span>
                  <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-mono">
                    {engineInfo?.framework || "JSON-RPC"}
                  </span>
                </div>
                {engineError ? (
                  <p className="text-[11px] text-red-600 break-words">{engineError}</p>
                ) : (
                  <p className="text-[11px] text-slate-600">
                    {printers.length} Windows print queue{printers.length === 1 ? "" : "s"} discovered.
                    {engineInfo ? ` ${engineInfo.capabilities.length} RPC methods active.` : ""}
                  </p>
                )}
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
