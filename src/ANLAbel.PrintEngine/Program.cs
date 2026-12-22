using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;

namespace ANLAbel.PrintEngine;

/// <summary>
/// Sidecar process bootstrap. stdout is reserved exclusively for line-delimited
/// JSON-RPC 2.0 responses; any stray console output is redirected to stderr so
/// protocol frames can never be corrupted by library diagnostics.
/// </summary>
public static class Program
{
    public static async Task<int> Main(string[] args)
    {
        var utf8 = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);
        try
        {
            Console.OutputEncoding = utf8;
            Console.InputEncoding = utf8;
        }
        catch (IOException)
        {
            // Console handles may be fully redirected; explicit streams below do not need it.
        }

        // Capture the protocol channel before redirecting Console.Out.
        var stdoutRaw = Console.OpenStandardOutput();
        using var writer = new StreamWriter(stdoutRaw, utf8, 8192)
        {
            AutoFlush = true
        };
        Console.SetOut(Console.Error);

        var auditPathOverride = Environment.GetEnvironmentVariable("ANLABEL_AUDIT_PATH");
        var rpc = new PrintEngineRpc(
            string.IsNullOrWhiteSpace(auditPathOverride) ? null : auditPathOverride,
            line => WriteLog(line));

        using var reader = new StreamReader(Console.OpenStandardInput(), utf8, detectEncodingFromByteOrderMarks: false, bufferSize: 8192);
        WriteLog($"{PrintEngineRpc.EngineName} {PrintEngineRpc.EngineVersion} started (pid {Environment.ProcessId}).");

        while (true)
        {
            string? line;
            try
            {
                line = await reader.ReadLineAsync().ConfigureAwait(false);
            }
            catch (IOException ex)
            {
                WriteLog($"stdin read failed: {ex.Message}");
                break;
            }

            if (line is null)
            {
                break;
            }

            if (string.IsNullOrWhiteSpace(line))
            {
                continue;
            }

            var responseJson = await rpc.HandleLineAsync(line).ConfigureAwait(false);
            if (string.IsNullOrEmpty(responseJson))
            {
                continue;
            }

            try
            {
                await writer.WriteLineAsync(responseJson).ConfigureAwait(false);
            }
            catch (IOException ex)
            {
                WriteLog($"stdout write failed: {ex.Message}");
                break;
            }
        }

        WriteLog("stdin closed; print engine exiting.");
        return 0;
    }

    private static void WriteLog(string message)
    {
        try
        {
            Console.Error.WriteLine($"[{DateTimeOffset.UtcNow:O}] [{PrintEngineRpc.EngineName}] {message}");
        }
        catch
        {
            // stderr may be closed by the parent; logging must never crash the engine.
        }
    }
}
