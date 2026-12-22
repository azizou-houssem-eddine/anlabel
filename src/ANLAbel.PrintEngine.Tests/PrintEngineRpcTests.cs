using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using ANLAbel.Core.Models;
using ANLAbel.PrintEngine;
using Xunit;

namespace ANLAbel.PrintEngine.Tests;

public sealed class PrintEngineRpcTests : IDisposable
{
    private readonly string _tempDir;
    private readonly string _auditPath;
    private readonly PrintEngineRpc _rpc;

    public PrintEngineRpcTests()
    {
        _tempDir = Path.Combine(Path.GetTempPath(), $"anlabel-engine-tests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(_tempDir);
        _auditPath = Path.Combine(_tempDir, "audit", "print-audit-v1.json");
        _rpc = new PrintEngineRpc(_auditPath);
    }

    public void Dispose()
    {
        try
        {
            if (Directory.Exists(_tempDir))
            {
                Directory.Delete(_tempDir, recursive: true);
            }
        }
        catch
        {
            // Best-effort cleanup.
        }
    }

    private static LabelTemplate SampleTemplate() => new()
    {
        Id = "tpl-1",
        Name = "Smoke Template",
        WidthMm = 50,
        HeightMm = 30,
        Dpi = 203,
        GapMm = 2,
        MarginMm = 1,
        Objects = new System.Collections.ObjectModel.ObservableCollection<LabelObject>
        {
            new()
            {
                Id = "o1",
                Type = ANLAbel.Core.Enums.ObjectType.Text,
                Name = "Title",
                XMm = 2,
                YMm = 2,
                WidthMm = 40,
                HeightMm = 8,
                Text = "Hello"
            }
        }
    };

    private static async Task<JsonElement> CallAsync(
        PrintEngineRpc rpc,
        string method,
        object? parameters = null,
        int id = 1)
    {
        var line = PrintEngineRpc.SerializeRequest(method, id, parameters ?? new { });
        var responseJson = await rpc.HandleLineAsync(line);
        using var doc = JsonDocument.Parse(responseJson);
        return doc.RootElement.Clone();
    }

    private static async Task<JsonElement> CallSuccessAsync(
        PrintEngineRpc rpc,
        string method,
        object? parameters = null)
    {
        var response = await CallAsync(rpc, method, parameters);
        Assert.True(response.TryGetProperty("result", out var result), response.ToString());
        return result;
    }

    private static async Task<JsonElement> CallErrorAsync(
        PrintEngineRpc rpc,
        string method,
        object? parameters = null)
    {
        var response = await CallAsync(rpc, method, parameters);
        Assert.True(response.TryGetProperty("error", out var error), response.ToString());
        return error;
    }

    [Fact]
    public async Task Ping_and_info_report_version_and_capabilities()
    {
        var ping = await CallSuccessAsync(_rpc, "system.ping");
        Assert.Equal("ok", ping.GetProperty("status").GetString());
        Assert.Equal("2.0.0", ping.GetProperty("version").GetString());

        var info = await CallSuccessAsync(_rpc, "system.info");
        Assert.Equal("ANLAbel.PrintEngine", info.GetProperty("engine").GetString());
        Assert.Equal("2.0.0", info.GetProperty("version").GetString());
        var capabilities = info.GetProperty("capabilities").EnumerateArray().Select(c => c.GetString()).ToArray();
        Assert.Contains("print.previewRaster", capabilities);
        Assert.Contains("history.reprint", capabilities);
        Assert.Contains("data.pollChanges", capabilities);
        Assert.Contains("data.watchFile", capabilities);
    }

    [Fact]
    public async Task Invalid_json_and_unknown_method_map_to_jsonrpc_errors()
    {
        var parseResponse = await _rpc.HandleLineAsync("{not-json");
        using var parseDoc = JsonDocument.Parse(parseResponse);
        Assert.Equal(RpcErrorCodes.ParseError, parseDoc.RootElement.GetProperty("error").GetProperty("code").GetInt32());

        var unknown = await CallErrorAsync(_rpc, "does.not.exist");
        Assert.Equal(RpcErrorCodes.MethodNotFound, unknown.GetProperty("code").GetInt32());

        var invalidRequest = await _rpc.HandleLineAsync("{\"jsonrpc\":\"2.0\",\"id\":1}");
        using var doc = JsonDocument.Parse(invalidRequest);
        Assert.Equal(RpcErrorCodes.InvalidRequest, doc.RootElement.GetProperty("error").GetProperty("code").GetInt32());
    }

    [Fact]
    public async Task Template_contract_deserializes_with_camel_case_enums_and_defaults()
    {
        var json = """
        {
          "id": "t1",
          "name": "Adapter Shape",
          "widthMm": 50,
          "heightMm": 30,
          "dpi": 203,
          "gapMm": 2,
          "marginMm": 1,
          "orientation": "Landscape",
          "objects": [
            {
              "id": "o1",
              "type": "BarcodeCode128",
              "name": "Barcode",
              "xMm": 2,
              "yMm": 2,
              "widthMm": 40,
              "heightMm": 12,
              "rotation": 0,
              "zIndex": 0,
              "isLocked": false,
              "isVisible": true,
              "bindingExpression": "{SKU}",
              "text": "",
              "barcodeSymbology": "Code128",
              "barcodeApplicationProfile": "Gs1",
              "barcodeHriPlacement": "Below",
              "barcodeHriShowCheckDigit": true,
              "barcodeModuleWidthMm": 0.33,
              "barcodeWidthMode": "SizedFromX",
              "bearerBarStyle": "Frame",
              "bearerBarThicknessMm": 1.2,
              "code39WideNarrowRatio": "Ratio2_5",
              "style": {
                "outlineStyle": "Dash",
                "fillStyle": "Solid",
                "textSizing": "ShrinkFont",
                "textOverflow": "Error"
              }
            }
          ],
          "guides": [{ "id": "g1", "orientation": "Vertical", "positionMm": 12, "isLocked": false, "isVisible": true }]
        }
        """;

        var template = JsonSerializer.Deserialize<LabelTemplate>(json, PrintEngineRpc.SerializerOptions);
        Assert.NotNull(template);
        Assert.Equal(ANLAbel.Core.Enums.LabelOrientation.Landscape, template!.Orientation);
        Assert.Single(template.Objects);
        var obj = template.Objects[0];
        Assert.Equal(ANLAbel.Core.Enums.BarcodeApplicationProfile.Gs1, obj.BarcodeApplicationProfile);
        Assert.Equal(ANLAbel.Core.Enums.BarcodeWidthMode.SizedFromX, obj.BarcodeWidthMode);
        Assert.Equal(ANLAbel.Core.Enums.BearerBarStyle.Frame, obj.BearerBarStyle);
        Assert.Equal(ANLAbel.Core.Enums.Code39WideNarrowRatio.Ratio2_5, obj.Code39WideNarrowRatio);
        Assert.Equal(ANLAbel.Core.Enums.OutlineStyle.Dash, obj.Style.OutlineStyle);
        Assert.Equal(ANLAbel.Core.Enums.TextSizingMode.ShrinkFont, obj.Style.TextSizing);
        Assert.True(obj.ShowBarcodeText);
        Assert.Single(template.Guides);
    }

    [Fact]
    public async Task Preflight_validates_and_reports_plan_hashes()
    {
        var result = await CallSuccessAsync(_rpc, "print.preflight", new
        {
            template = SampleTemplate(),
            rows = new[] { new Dictionary<string, string> { ["SKU"] = "ABC" } }
        });

        Assert.True(result.GetProperty("isSuccess").GetBoolean());
        Assert.Equal(1, result.GetProperty("validatedRowCount").GetInt32());
        Assert.False(string.IsNullOrWhiteSpace(result.GetProperty("documentHash").GetString()));
        Assert.True(result.GetProperty("dpiX").GetInt32() > 0);
    }

    [Fact]
    public async Task Preflight_rejects_missing_template_and_reports_blocking_issues()
    {
        var missing = await CallErrorAsync(_rpc, "print.preflight", new { });
        Assert.Equal(RpcErrorCodes.InvalidParams, missing.GetProperty("code").GetInt32());

        var blockingTemplate = SampleTemplate();
        blockingTemplate.Objects[0].XMm = 45;
        blockingTemplate.Objects[0].WidthMm = 20;
        var result = await CallSuccessAsync(_rpc, "print.preflight", new
        {
            template = blockingTemplate,
            rows = new[] { new Dictionary<string, string>() }
        });
        Assert.False(result.GetProperty("isSuccess").GetBoolean());
        Assert.True(result.GetProperty("issues").GetArrayLength() > 0);
    }

    [Fact]
    public async Task PreviewRaster_returns_png_identity_and_hashes()
    {
        var result = await CallSuccessAsync(_rpc, "print.previewRaster", new
        {
            template = SampleTemplate(),
            row = (Dictionary<string, string>?)null,
            pageNumber = 1
        });

        Assert.True(result.GetProperty("pixelWidth").GetInt32() > 0);
        Assert.True(result.GetProperty("pixelHeight").GetInt32() > 0);
        Assert.Equal(300, result.GetProperty("rasterDpi").GetInt32());
        Assert.False(string.IsNullOrWhiteSpace(result.GetProperty("documentHash").GetString()));
        Assert.True(result.TryGetProperty("outputContractHash", out _));
        Assert.False(string.IsNullOrWhiteSpace(result.GetProperty("sceneHash").GetString()));

        var identity = result.GetProperty("rasterIdentity");
        Assert.Equal("raster-golden-v1", identity.GetProperty("algorithmRevision").GetString());
        Assert.False(string.IsNullOrWhiteSpace(identity.GetProperty("fingerprint").GetString()));

        var png = Convert.FromBase64String(result.GetProperty("pngBase64").GetString()!);
        Assert.True(png.Length > 8);
        Assert.Equal(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }, png.Take(8).ToArray());
        Assert.Equal(png.Length, result.GetProperty("pngByteLength").GetInt32());
        Assert.Equal(64, result.GetProperty("pngSha256").GetString()!.Length);
    }

    [Fact]
    public async Task Dispatch_requires_explicit_printer_and_fails_closed_for_missing_queue()
    {
        var emptyPrinter = await CallErrorAsync(_rpc, "print.dispatch", new
        {
            template = SampleTemplate(),
            rows = new[] { new Dictionary<string, string>() },
            printerName = ""
        });
        Assert.Equal(RpcErrorCodes.InvalidParams, emptyPrinter.GetProperty("code").GetInt32());

        var result = await CallSuccessAsync(_rpc, "print.dispatch", new
        {
            template = SampleTemplate(),
            rows = new[] { new Dictionary<string, string> { ["SKU"] = "ABC" } },
            printerName = "ANLAbel-Nonexistent-Test-Queue-9999",
            description = "Fail-closed dispatch test"
        });

        var outcome = result.GetProperty("outcome").GetString();
        Assert.NotEqual("SpoolAccepted", outcome);
        Assert.True(outcome is "Failed" or "Unknown", outcome);
        Assert.True(result.GetProperty("auditRecorded").GetBoolean());
        Assert.False(string.IsNullOrWhiteSpace(result.GetProperty("auditEntryId").GetString()));

        var history = await CallSuccessAsync(_rpc, "history.query", new
        {
            page = 1,
            pageSize = 10,
            filter = new { status = "FAILED", sortField = "timestamp", sortDirection = "desc" }
        });
        Assert.Equal(1, history.GetProperty("totalCount").GetInt32());
        Assert.Equal("sidecar-json", history.GetProperty("storageBackend").GetString());
        var entry = history.GetProperty("items")[0];
        Assert.Equal("FAILED", entry.GetProperty("status").GetString());
        Assert.False(string.IsNullOrWhiteSpace(entry.GetProperty("recordSummary").GetString()));
        Assert.True(entry.GetProperty("payloadSnapshot").TryGetProperty("template", out _));
    }

    [Fact]
    public async Task History_persists_across_restart_and_supports_get_delete_clear()
    {
        var template = SampleTemplate();
        await CallSuccessAsync(_rpc, "history.record", new
        {
            entry = new
            {
                templateName = "Persisted Template",
                printerName = "Test Queue",
                jobId = "9001",
                status = "SPOOLED",
                timestamp = DateTimeOffset.UtcNow.ToString("O"),
                copies = 2,
                durationMs = 42,
                recordSummary = "2 records",
                payloadSnapshot = new
                {
                    template,
                    records = new[] { new Dictionary<string, string> { ["SKU"] = "A" } },
                    recordCount = 1,
                    labelCount = 2
                },
                manifestFingerprint = "ABC123"
            }
        });

        Assert.True(File.Exists(_auditPath));

        var restarted = new PrintEngineRpc(_auditPath);
        var query = await CallSuccessAsync(restarted, "history.query", new { page = 1, pageSize = 10 });
        Assert.Equal(1, query.GetProperty("totalCount").GetInt32());
        var item = query.GetProperty("items")[0];
        var id = item.GetProperty("id").GetString()!;

        var get = await CallSuccessAsync(restarted, "history.get", new { id });
        Assert.Equal("Persisted Template", get.GetProperty("templateName").GetString());

        var missing = await CallSuccessAsync(restarted, "history.get", new { id = "does-not-exist" });
        Assert.Equal(JsonValueKind.Null, missing.ValueKind);

        var deleted = await CallSuccessAsync(restarted, "history.delete", new { id });
        Assert.True(deleted.GetProperty("deleted").GetBoolean());
        Assert.Equal(0, (await CallSuccessAsync(restarted, "history.query", new { })).GetProperty("totalCount").GetInt32());

        await CallSuccessAsync(restarted, "history.record", new
        {
            entry = new
            {
                templateName = "Second",
                printerName = "Test Queue",
                jobId = "9002",
                status = "SUCCESS",
                payloadSnapshot = new { recordCount = 1, labelCount = 1 }
            }
        });
        var cleared = await CallSuccessAsync(restarted, "history.clear");
        Assert.Equal(1, cleared.GetProperty("cleared").GetInt32());
        Assert.Equal(0, (await CallSuccessAsync(restarted, "history.query", new { })).GetProperty("totalCount").GetInt32());
    }

    [Fact]
    public async Task History_reprint_fails_closed_on_missing_entry_or_fingerprint_mismatch()
    {
        var missing = await CallErrorAsync(_rpc, "history.reprint", new
        {
            id = "missing",
            expectedManifestFingerprint = "ABC"
        });
        Assert.Equal(RpcErrorCodes.NotFound, missing.GetProperty("code").GetInt32());

        var entryResult = await CallSuccessAsync(_rpc, "history.record", new
        {
            entry = new
            {
                templateName = "Reprint Source",
                printerName = "Test Queue",
                jobId = "9100",
                status = "SUCCESS",
                payloadSnapshot = new
                {
                    template = SampleTemplate(),
                    records = new[] { new Dictionary<string, string> { ["SKU"] = "A" } },
                    recordCount = 1,
                    labelCount = 1
                },
                manifestFingerprint = "REAL-FINGERPRINT"
            }
        });
        var id = entryResult.GetProperty("id").GetString()!;

        var mismatch = await CallErrorAsync(_rpc, "history.reprint", new
        {
            id,
            expectedManifestFingerprint = "WRONG-FINGERPRINT"
        });
        Assert.Equal(RpcErrorCodes.ManifestMismatch, mismatch.GetProperty("code").GetInt32());
        Assert.Equal("REAL-FINGERPRINT", mismatch.GetProperty("data").GetProperty("actualManifestFingerprint").GetString());

        var emptyExpected = await CallErrorAsync(_rpc, "history.reprint", new { id });
        Assert.Equal(RpcErrorCodes.ManifestMismatch, emptyExpected.GetProperty("code").GetInt32());
    }

    [Fact]
    public async Task History_caps_entries_at_1000_with_fifo_pruning()
    {
        var baseTime = new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        for (var i = 0; i < 1005; i++)
        {
            await CallSuccessAsync(_rpc, "history.record", new
            {
                entry = new
                {
                    templateName = "Cap Template",
                    printerName = "Test Queue",
                    jobId = (100000 + i).ToString(),
                    status = "SUCCESS",
                    timestamp = baseTime.AddSeconds(i).ToString("O"),
                    payloadSnapshot = new { recordCount = 1, labelCount = 1 }
                }
            });
        }

        var query = await CallSuccessAsync(_rpc, "history.query", new { page = 1, pageSize = 2000 });
        Assert.Equal(1000, query.GetProperty("storedCount").GetInt32());
        Assert.Equal(1000, query.GetProperty("maxCapacity").GetInt32());
        var items = query.GetProperty("items").EnumerateArray().ToArray();
        Assert.Equal(1000, items.Length);
        var jobIds = items.Select(i => i.GetProperty("jobId").GetString()).ToHashSet();
        Assert.DoesNotContain("100000", jobIds);
        Assert.Contains("101004", jobIds);
    }

    [Fact]
    public async Task Corrupt_audit_snapshot_is_rejected_and_not_overwritten()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_auditPath)!);
        var corrupt = "{ this is not valid json";
        File.WriteAllText(_auditPath, corrupt);

        var error = await CallErrorAsync(_rpc, "history.query", new { });
        Assert.Equal(RpcErrorCodes.AuditStoreError, error.GetProperty("code").GetInt32());
        Assert.Equal(corrupt, File.ReadAllText(_auditPath));

        var appendError = await CallErrorAsync(_rpc, "history.record", new
        {
            entry = new
            {
                templateName = "X",
                printerName = "Y",
                payloadSnapshot = new { recordCount = 1, labelCount = 1 }
            }
        });
        Assert.Equal(RpcErrorCodes.AuditStoreError, appendError.GetProperty("code").GetInt32());
        Assert.Equal(corrupt, File.ReadAllText(_auditPath));
    }

    [Fact]
    public async Task Data_loadSheet_reads_csv_and_rejects_invalid_paths()
    {
        var csvPath = Path.Combine(_tempDir, "data.csv");
        await File.WriteAllTextAsync(csvPath, "SKU;Name;Qty\nA-1;Alpha;2\nB-2;Beta;5\n", new UTF8Encoding(false));

        var loaded = await CallSuccessAsync(_rpc, "data.loadSheet", new
        {
            filePath = csvPath,
            headerRowIndex = 1
        });
        Assert.Equal("CSV", loaded.GetProperty("sheetName").GetString());
        var columns = loaded.GetProperty("columns").EnumerateArray().Select(c => c.GetProperty("name").GetString()).ToArray();
        Assert.Equal(new[] { "SKU", "Name", "Qty" }, columns);
        Assert.Equal(2, loaded.GetProperty("rows").GetArrayLength());
        Assert.Equal("A-1", loaded.GetProperty("rows")[0].GetProperty("SKU").GetString());

        var previews = await CallSuccessAsync(_rpc, "data.getSheetsWithPreview", new { filePath = csvPath, maxRows = 2 });
        Assert.Equal(JsonValueKind.Array, previews.ValueKind);
        Assert.Equal(2, previews[0].GetProperty("rows").GetArrayLength());

        var names = await CallSuccessAsync(_rpc, "data.getSheetNames", new { filePath = csvPath });
        Assert.Equal("CSV", names[0].GetString());

        var missing = await CallErrorAsync(_rpc, "data.loadSheet", new { filePath = Path.Combine(_tempDir, "nope.csv") });
        Assert.Equal(RpcErrorCodes.NotFound, missing.GetProperty("code").GetInt32());

        var badExt = Path.Combine(_tempDir, "data.txt");
        await File.WriteAllTextAsync(badExt, "hello");
        var invalid = await CallErrorAsync(_rpc, "data.loadSheet", new { filePath = badExt });
        Assert.Equal(RpcErrorCodes.InvalidParams, invalid.GetProperty("code").GetInt32());
    }

    [Fact]
    public async Task Data_watchFile_detects_external_changes_and_unwatch_stops_tracking()
    {
        var csvPath = Path.Combine(_tempDir, "watched.csv");
        await File.WriteAllTextAsync(csvPath, "SKU\nA\n");

        var watch = await CallSuccessAsync(_rpc, "data.watchFile", new { filePath = csvPath });
        Assert.True(watch.GetProperty("watching").GetBoolean());

        var initialPoll = await CallSuccessAsync(_rpc, "data.pollChanges", new { filePath = csvPath });
        Assert.False(initialPoll.GetProperty("changed").GetBoolean());
        Assert.True(initialPoll.GetProperty("isWatched").GetBoolean());

        await Task.Delay(50);
        await File.WriteAllTextAsync(csvPath, "SKU\nA\nB\n");

        var changedPoll = await CallSuccessAsync(_rpc, "data.pollChanges", new { filePath = csvPath });
        Assert.True(changedPoll.GetProperty("changed").GetBoolean());
        Assert.True(changedPoll.GetProperty("changeToken").GetInt64() > 1);

        var stablePoll = await CallSuccessAsync(_rpc, "data.pollChanges", new { filePath = csvPath });
        Assert.False(stablePoll.GetProperty("changed").GetBoolean());

        var unwatch = await CallSuccessAsync(_rpc, "data.unwatchFile", new { filePath = csvPath });
        Assert.True(unwatch.GetProperty("removed").GetBoolean());
        var afterUnwatch = await CallSuccessAsync(_rpc, "data.pollChanges", new { filePath = csvPath });
        Assert.False(afterUnwatch.GetProperty("isWatched").GetBoolean());
        Assert.False(afterUnwatch.GetProperty("changed").GetBoolean());
    }
}
