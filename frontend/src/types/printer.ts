export interface DiscoveredPrinter {
  name: string;
  isDefault: boolean;
  isNetwork: boolean;
  portName: string;
  driverName: string;
  status: string;
  serverName: string | null;
}

export interface SpoolPrintRequest {
  printerName: string;
  docName: string;
  payload: number[];
}

export interface PrintJobResult {
  jobId: number;
  bytesWritten: number;
  success: boolean;
}

export interface SocketPrintRequest {
  host: string;
  port?: number;
  connectTimeoutMs?: number;
  writeTimeoutMs?: number;
  payload: number[];
}

export interface SocketPrintResult {
  host: string;
  port: number;
  bytesSent: number;
  durationMs: number;
  success: boolean;
}
