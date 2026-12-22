using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using System.Threading;
using System.Threading.Tasks;
using ANLAbel.Core.Models;
using ANLAbel.Core.Printing;
using ANLAbel.Data.Excel;
using ANLAbel.Data.PrintLogs;
using ANLAbel.Printing.PrinterProfiles;
using ANLAbel.Printing.RenderPipeline;

namespace ANLAbel.PrintEngine;

public static class RpcErrorCodes
{
    public const int ParseError = -32700;
    public const int InvalidRequest = -32600;
    public const int MethodNotFound = -32601;
    public const int InvalidParams = -32602;
    public const int InternalError = -32603;
    public const int NotFound = -32004;
    public const int ManifestMismatch = -32009;
    public const int PrinterUnavailable = -32010;
    public const int DataReadError = -32011;
    public const int AuditStoreError = -32012;
}

public sealed class RpcException : Exception
{
    public RpcException(int code, string message, object? data = null)
        : base(message)
    {
        Code = code;
        ErrorData = data;
    }

    public int Code { get; }
    public object? ErrorData { get; }
}

/// <summary>
/// Line-delimited JSON-RPC 2.0 handler for the ANLAbel.PrintEngine sidecar.
/// Kept separate from process bootstrap so the RPC contract can be exercised
/// directly by the sidecar test project without spawning a child process.
/// </summary>
public sealed class PrintEngineRpc
{
    public const string EngineName = "ANLAbel.PrintEngine";
    public const string EngineVersion = "2.0.0";
    public const string FrameworkMoniker = "net8.0-windows";

    public const int MaxDispatchRows = 50_000;
    public const int MaxPreflightRows = 100_000;

    private static readonly string[] CapabilityList =
    {
        "system.ping",
        "system.info",
        "system.shutdown",
        "printer.discover",
        "print.preflight",
        "print.preview",
        "print.previewRaster",
        "print.dispatch",
        "print.monitorSpool",
        "data.getSheetNames",
        "data.getSheetsWithPreview",
        "data.loadSheet",
        "data.watchFile",
        "data.unwatchFile",
        "data.pollChanges",
        "history.record",
        "history.query",
        "history.get",
        "history.delete",
        "history.clear",
        "history.reprint",
    };

    private static readonly HashSet<string> AllowedDataExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".csv", ".xlsx", ".xls", ".xlsm"
    };

    private static readonly JsonSerializerOptions ResponseJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.Never,
        Converters = { new JsonStringEnumConverter() }
    };

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly PrintService _printService;
    private readonly PrinterDiscoveryService _discoveryService;
    private readonly PrintPreflightValidator _preflightValidator;
    private readonly WindowsSpoolJobStatusReader _spoolReader;
    private readonly ExcelDataService _excelService;
    private readonly PrintAuditStore _auditStore;
    private readonly DataFileWatchManager _watchManager;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly Action<string> _log;

    public PrintEngineRpc(string? auditSnapshotPath = null, Action<string>? log = null)
    {
        _printService = new PrintService();
        _discoveryService = new PrinterDiscoveryService();
        _preflightValidator = new PrintPreflightValidator();
        _spoolReader = new WindowsSpoolJobStatusReader();
        _excelService = new ExcelDataService();
        _watchManager = new DataFileWatchManager();
        _auditStore = auditSnapshotPath is null
            ? new PrintAuditStore()
            : new PrintAuditStore(auditSnapshotPath);
        _log = log ?? (_ => { });
    }

    public string AuditSnapshotPath => _auditStore.SnapshotPath;

    /// <summary>Builds the standard options used for every JSON-RPC payload.</summary>
    public static JsonSerializerOptions SerializerOptions => JsonOptions;

    public static string SerializeRequest(string method, object? id, object? parameters)
    {
        var request = new JsonObject
        {
            ["jsonrpc"] = "2.0",
            ["id"] = id is null ? null : JsonSerializer.SerializeToNode(id, JsonOptions),
            ["method"] = method,
            ["params"] = parameters is null ? null : JsonSerializer.SerializeToNode(parameters, JsonOptions)
        };
        return request.ToJsonString();
    }

    public async Task<string> HandleLineAsync(string line)
    {
        if (string.IsNullOrWhiteSpace(line))
        {
            return string.Empty;
        }

        JsonRpcRequest? request = null;
        JsonRpcResponse response;
        try
        {
            request = JsonSerializer.Deserialize<JsonRpcRequest>(line, JsonOptions);
            if (request is null || string.IsNullOrWhiteSpace(request.Method))
            {
                response = JsonRpcResponse.FromError(null, RpcErrorCodes.InvalidRequest, "Invalid Request");
            }
            else
            {
                await _gate.WaitAsync().ConfigureAwait(false);
                try
                {
                    response = await HandleMethodAsync(request).ConfigureAwait(false);
                }
                finally
                {
                    _gate.Release();
                }
            }
        }
        catch (JsonException ex)
        {
            response = JsonRpcResponse.FromError(
                request?.Id,
                request is null ? RpcErrorCodes.ParseError : RpcErrorCodes.InvalidParams,
                $"{(request is null ? "Parse error" : "Invalid request JSON")}: {ex.Message}");
        }
        catch (RpcException ex)
        {
            response = JsonRpcResponse.FromError(request?.Id, ex.Code, ex.Message, ex.ErrorData);
        }
        catch (Exception ex)
        {
            _log($"Unhandled RPC error: {ex}");
            response = JsonRpcResponse.FromError(request?.Id, RpcErrorCodes.InternalError, $"Internal error: {ex.Message}");
        }

        return JsonSerializer.Serialize(response, ResponseJsonOptions);
    }

    private async Task<JsonRpcResponse> HandleMethodAsync(JsonRpcRequest request)
    {
        try
        {
            return await DispatchMethodAsync(request).ConfigureAwait(false);
        }
        catch (RpcException)
        {
            throw;
        }
        catch (InvalidDataException ex)
        {
            throw new RpcException(RpcErrorCodes.AuditStoreError, ex.Message);
        }
        catch (JsonException ex)
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, $"Invalid parameters: {ex.Message}");
        }
    }

    private async Task<JsonRpcResponse> DispatchMethodAsync(JsonRpcRequest request)
    {
        switch (request.Method)
        {
            case "system.ping":
                return JsonRpcResponse.FromSuccess(request.Id, new
                {
                    status = "ok",
                    engine = EngineName,
                    version = EngineVersion,
                    framework = FrameworkMoniker
                });

            case "system.info":
                return JsonRpcResponse.FromSuccess(request.Id, new
                {
                    engine = EngineName,
                    version = EngineVersion,
                    framework = FrameworkMoniker,
                    runtime = RuntimeInformation.FrameworkDescription,
                    os = RuntimeInformation.OSDescription,
                    processArchitecture = RuntimeInformation.ProcessArchitecture.ToString(),
                    pid = Environment.ProcessId,
                    auditSnapshotPath = _auditStore.SnapshotPath,
                    capabilities = CapabilityList
                });

            case "printer.discover":
            {
                var discovery = _discoveryService.DiscoverInstalledPrinters();
                return JsonRpcResponse.FromSuccess(request.Id, discovery);
            }

            case "print.preflight":
            {
                var p = RequireParams<PreflightParams>(request);
                ValidateTemplate(p.Template, "preflight");
                var template = p.Template!;
                var rows = NormalizeRows(p.Rows, MaxPreflightRows);
                var plan = await ResolvePlanAsync(template, p.PrinterName).ConfigureAwait(false);
                var result = _preflightValidator.Validate(template, rows, plan.DpiX, plan.DpiY);
                var node = ToJsonObject(result);
                node["validatedRowCount"] = rows.Count;
                node["documentHash"] = plan.DocumentHash;
                node["outputContractHash"] = plan.OutputContractHash;
                node["sceneHash"] = plan.SceneHash;
                node["dpiX"] = plan.DpiX;
                node["dpiY"] = plan.DpiY;
                return JsonRpcResponse.FromSuccess(request.Id, node);
            }

            case "print.preview":
            {
                var p = RequireParams<PreviewParams>(request);
                ValidateTemplate(p.Template, "preview");
                var template = p.Template!;
                var plan = await ResolvePlanAsync(template, p.PrinterName).ConfigureAwait(false);
                var page = await RunOnStaThreadAsync(() => _printService.CreatePreviewPage(
                    template,
                    p.Row,
                    p.PageNumber <= 0 ? 1 : p.PageNumber,
                    plan)).ConfigureAwait(false);
                return JsonRpcResponse.FromSuccess(request.Id, new
                {
                    pageNumber = page.PageNumber,
                    widthDip = page.WidthDip,
                    heightDip = page.HeightDip,
                    documentHash = page.DocumentHash,
                    textResourceFingerprint = page.TextResourceFingerprint,
                    imageRasterFingerprint = page.ImageRasterFingerprint,
                    sceneHash = page.SceneHash,
                    sceneCompilationVerified = page.SceneCompilationVerified,
                    outputContractHash = page.OutputContractHash,
                    outputContractTicketVerified = page.OutputContractTicketVerified,
                    printableAreaVerified = page.PrintableAreaVerified,
                    dpiX = page.DpiX,
                    dpiY = page.DpiY
                });
            }

            case "print.previewRaster":
            {
                var p = RequireParams<PreviewParams>(request);
                ValidateTemplate(p.Template, "preview rasterization");
                PreviewRasterResult raster;
                try
                {
                    raster = await PreviewRasterRenderer.RenderAsync(
                        _printService,
                        p.Template!,
                        p.Row,
                        p.PageNumber <= 0 ? 1 : p.PageNumber,
                        string.IsNullOrWhiteSpace(p.PrinterName) ? null : p.PrinterName.Trim())
                        .ConfigureAwait(false);
                }
                catch (InvalidOperationException ex)
                {
                    throw new RpcException(RpcErrorCodes.PrinterUnavailable, ex.Message);
                }

                return JsonRpcResponse.FromSuccess(request.Id, raster);
            }

            case "print.dispatch":
            {
                var p = RequireParams<DispatchParams>(request);
                ValidateTemplate(p.Template, "dispatch");
                if (string.IsNullOrWhiteSpace(p.PrinterName))
                {
                    throw new RpcException(
                        RpcErrorCodes.InvalidParams,
                        "PrinterName is required for dispatch; the Windows default queue is never used implicitly.");
                }

                var template = p.Template!;
                var printerName = p.PrinterName.Trim();
                var rows = NormalizeRows(p.Rows, MaxDispatchRows);
                var description = string.IsNullOrWhiteSpace(p.Description)
                    ? "ANLAbel Batch Print"
                    : p.Description.Trim();
                if (description.Length > 500)
                {
                    description = description[..500];
                }

                var started = Stopwatch.GetTimestamp();
                var printResult = await _printService.PrintRowsWithResultAsync(
                    template,
                    rows,
                    printerName,
                    description,
                    string.IsNullOrWhiteSpace(p.ExpectedOutputContractHash)
                        ? null
                        : p.ExpectedOutputContractHash.Trim()).ConfigureAwait(false);
                var durationMs = (long)Stopwatch.GetElapsedTime(started).TotalMilliseconds;

                var node = ToJsonObject(printResult);
                try
                {
                    var entry = RecordDispatchEntry(
                        template,
                        templateId: string.IsNullOrWhiteSpace(p.TemplateId) ? template.Id : p.TemplateId,
                        rows,
                        printResult,
                        durationMs,
                        copies: p.Copies > 0 ? p.Copies : rows.Count,
                        recordSummary: p.RecordSummary,
                        operatorId: p.OperatorId,
                        notes: p.Notes,
                        thumbnailUrl: p.ThumbnailUrl,
                        mediaType: p.MediaType,
                        selectedRecordIndices: p.SelectedRecordIndices,
                        mediaConfig: p.MediaConfig,
                        parentJobId: p.ParentJobId,
                        isReprint: p.IsReprint,
                        reprintReason: p.ReprintReason);
                    node["auditRecorded"] = true;
                    node["auditEntryId"] = entry.Id;
                    node["auditJobId"] = entry.JobId;
                }
                catch (Exception ex) when (ex is InvalidDataException or IOException or UnauthorizedAccessException)
                {
                    _log($"Audit persistence failed after dispatch: {ex.Message}");
                    node["auditRecorded"] = false;
                    node["auditError"] = ex.Message;
                }

                return JsonRpcResponse.FromSuccess(request.Id, node);
            }

            case "print.monitorSpool":
            {
                var p = RequireParams<MonitorParams>(request);
                if (string.IsNullOrWhiteSpace(p.PrinterName) || p.SpoolJobId <= 0)
                {
                    throw new RpcException(
                        RpcErrorCodes.InvalidParams,
                        "Valid PrinterName and positive SpoolJobId are required.");
                }

                var observation = await _spoolReader.ReadAsync(p.PrinterName.Trim(), p.SpoolJobId).ConfigureAwait(false);
                return JsonRpcResponse.FromSuccess(request.Id, observation);
            }

            case "data.getSheetNames":
            {
                var p = RequireParams<DataGetSheetsParams>(request);
                var path = RequireDataFile(p.FilePath);
                try
                {
                    var sheetNames = await _excelService.GetSheetNamesAsync(path).ConfigureAwait(false);
                    return JsonRpcResponse.FromSuccess(request.Id, sheetNames);
                }
                catch (Exception ex) when (ex is not RpcException and not OperationCanceledException)
                {
                    throw new RpcException(RpcErrorCodes.DataReadError, $"Failed to read data file: {ex.Message}");
                }
            }

            case "data.getSheetsWithPreview":
            {
                var p = RequireParams<DataPreviewParams>(request);
                var path = RequireDataFile(p.FilePath);
                var maxRows = Math.Clamp(p.MaxRows <= 0 ? 15 : p.MaxRows, 1, 200);
                try
                {
                    var previews = await _excelService.GetSheetsWithPreviewAsync(path, maxRows).ConfigureAwait(false);
                    return JsonRpcResponse.FromSuccess(request.Id, previews);
                }
                catch (Exception ex) when (ex is not RpcException and not OperationCanceledException)
                {
                    throw new RpcException(RpcErrorCodes.DataReadError, $"Failed to read data file: {ex.Message}");
                }
            }

            case "data.loadSheet":
            {
                var p = RequireParams<DataLoadParams>(request);
                var path = RequireDataFile(p.FilePath);
                if (p.HeaderRowIndex < 0 || p.HeaderRowIndex > 10_000)
                {
                    throw new RpcException(RpcErrorCodes.InvalidParams, "HeaderRowIndex must be between 1 and 10,000.");
                }

                var headerRowIndex = p.HeaderRowIndex <= 0 ? 1 : p.HeaderRowIndex;
                var isCsv = string.Equals(Path.GetExtension(path), ".csv", StringComparison.OrdinalIgnoreCase);
                try
                {
                    var allSheets = isCsv
                        ? new[] { ExcelDataService.CsvSheetName }
                        : (await _excelService.GetSheetNamesAsync(path).ConfigureAwait(false)).ToArray();
                    if (allSheets.Length == 0)
                    {
                        throw new RpcException(RpcErrorCodes.DataReadError, "The workbook does not contain any worksheet.");
                    }

                    var sheetName = string.IsNullOrWhiteSpace(p.SheetName)
                        ? allSheets[0]
                        : p.SheetName.Trim();

                    var table = await _excelService.LoadSheetAsync(path, sheetName, headerRowIndex).ConfigureAwait(false);
                    var columns = table.Columns.Cast<System.Data.DataColumn>().Select(c => new
                    {
                        name = c.ColumnName,
                        displayName = string.IsNullOrWhiteSpace(c.Caption) ? c.ColumnName : c.Caption,
                        type = c.DataType.Name
                    }).ToList();

                    var rows = new List<Dictionary<string, string?>>();
                    foreach (System.Data.DataRow row in table.Rows)
                    {
                        var dict = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);
                        foreach (System.Data.DataColumn col in table.Columns)
                        {
                            dict[col.ColumnName] = row.IsNull(col) ? null : row[col]?.ToString();
                        }
                        rows.Add(dict);
                    }

                    return JsonRpcResponse.FromSuccess(request.Id, new
                    {
                        filePath = path,
                        sheetName,
                        sheetNames = allSheets,
                        headerRowIndex,
                        columns,
                        rows
                    });
                }
                catch (Exception ex) when (ex is not RpcException and not OperationCanceledException)
                {
                    throw new RpcException(RpcErrorCodes.DataReadError, $"Failed to read data file: {ex.Message}");
                }
            }

            case "data.watchFile":
            {
                var p = RequireParams<DataWatchParams>(request);
                var path = RequireDataFile(p.FilePath);
                return JsonRpcResponse.FromSuccess(request.Id, _watchManager.Watch(path));
            }

            case "data.unwatchFile":
            {
                var p = RequireParams<DataWatchParams>(request);
                if (string.IsNullOrWhiteSpace(p.FilePath))
                {
                    throw new RpcException(RpcErrorCodes.InvalidParams, "FilePath is required.");
                }

                return JsonRpcResponse.FromSuccess(request.Id, new { removed = _watchManager.Unwatch(p.FilePath) });
            }

            case "data.pollChanges":
            {
                var p = RequireParams<DataWatchParams>(request);
                if (string.IsNullOrWhiteSpace(p.FilePath))
                {
                    throw new RpcException(RpcErrorCodes.InvalidParams, "FilePath is required.");
                }

                return JsonRpcResponse.FromSuccess(request.Id, _watchManager.PollChanges(p.FilePath));
            }

            case "history.record":
            {
                var p = RequireParams<HistoryRecordParams>(request);
                if (p.Entry is null)
                {
                    throw new RpcException(RpcErrorCodes.InvalidParams, "Entry is required.");
                }

                var entry = p.Entry;
                if (string.IsNullOrWhiteSpace(entry.TemplateName) || string.IsNullOrWhiteSpace(entry.PrinterName))
                {
                    throw new RpcException(RpcErrorCodes.InvalidParams, "Entry requires templateName and printerName.");
                }

                if (entry.PayloadSnapshot is null)
                {
                    throw new RpcException(RpcErrorCodes.InvalidParams, "Entry requires payloadSnapshot.");
                }

                var recorded = _auditStore.Append(entry);
                return JsonRpcResponse.FromSuccess(request.Id, recorded);
            }

            case "history.query":
            {
                var p = RequireParams<HistoryQueryParams>(request);
                var query = new PrintAuditQuery
                {
                    Page = p.Page <= 0 ? 1 : p.Page,
                    PageSize = p.PageSize <= 0 ? 1000 : p.PageSize,
                    Search = p.Search ?? p.Filter?.Search,
                    Status = p.Status ?? p.Filter?.Status,
                    PrinterName = p.PrinterName ?? p.Filter?.PrinterName,
                    TemplateName = p.TemplateName ?? p.Filter?.TemplateName,
                    SortField = p.SortField ?? p.Filter?.SortField,
                    SortDirection = p.SortDirection ?? p.Filter?.SortDirection
                };
                return JsonRpcResponse.FromSuccess(request.Id, _auditStore.Query(query));
            }

            case "history.get":
            {
                var p = RequireParams<HistoryIdParams>(request);
                RequireHistoryId(p.Id);
                return JsonRpcResponse.FromSuccess(request.Id, _auditStore.Get(p.Id));
            }

            case "history.delete":
            {
                var p = RequireParams<HistoryIdParams>(request);
                RequireHistoryId(p.Id);
                return JsonRpcResponse.FromSuccess(request.Id, new { deleted = _auditStore.Delete(p.Id) });
            }

            case "history.clear":
                return JsonRpcResponse.FromSuccess(request.Id, new { cleared = _auditStore.Clear() });

            case "history.reprint":
                return await HandleReprintAsync(request).ConfigureAwait(false);

            case "system.shutdown":
                _ = Task.Run(async () =>
                {
                    await Task.Delay(100).ConfigureAwait(false);
                    Environment.Exit(0);
                });
                return JsonRpcResponse.FromSuccess(request.Id, new { status = "shutting_down" });

            default:
                throw new RpcException(RpcErrorCodes.MethodNotFound, $"Method '{request.Method}' not found.");
        }
    }

    private async Task<JsonRpcResponse> HandleReprintAsync(JsonRpcRequest request)
    {
        var p = RequireParams<HistoryReprintParams>(request);
        RequireHistoryId(p.Id);

        var source = _auditStore.Get(p.Id)
            ?? throw new RpcException(RpcErrorCodes.NotFound, $"Audit entry '{p.Id}' was not found.");

        if (string.IsNullOrWhiteSpace(p.ExpectedManifestFingerprint)
            || string.IsNullOrWhiteSpace(source.ManifestFingerprint)
            || !string.Equals(
                p.ExpectedManifestFingerprint.Trim(),
                source.ManifestFingerprint.Trim(),
                StringComparison.Ordinal))
        {
            throw new RpcException(
                RpcErrorCodes.ManifestMismatch,
                "Reprint blocked: the manifest fingerprint does not match the captured audit snapshot. Refresh history before retrying.",
                new
                {
                    expectedManifestFingerprint = p.ExpectedManifestFingerprint ?? string.Empty,
                    actualManifestFingerprint = source.ManifestFingerprint ?? string.Empty,
                    entryId = source.Id
                });
        }

        var snapshot = source.PayloadSnapshot;
        if (snapshot?.Template is not JsonElement templateElement
            || templateElement.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
        {
            throw new RpcException(
                RpcErrorCodes.ManifestMismatch,
                "Reprint blocked: the audit snapshot has no captured template.");
        }

        LabelTemplate? template;
        try
        {
            template = templateElement.Deserialize<LabelTemplate>(JsonOptions);
        }
        catch (JsonException ex)
        {
            throw new RpcException(
                RpcErrorCodes.ManifestMismatch,
                $"Reprint blocked: the captured template snapshot is invalid: {ex.Message}");
        }

        if (template is null)
        {
            throw new RpcException(
                RpcErrorCodes.ManifestMismatch,
                "Reprint blocked: the captured template snapshot could not be reconstructed.");
        }

        ValidateTemplate(template, "reprint");

        var rows = DeserializeSnapshotRows(snapshot.Records);
        if (rows.Count == 0)
        {
            rows = new List<Dictionary<string, string>?> { null };
        }

        if (rows.Count > MaxDispatchRows)
        {
            throw new RpcException(
                RpcErrorCodes.ManifestMismatch,
                $"Reprint blocked: captured batch contains {rows.Count} rows, exceeding the supported limit of {MaxDispatchRows}.");
        }

        var printerName = string.IsNullOrWhiteSpace(p.PrinterName)
            ? source.PrinterName
            : p.PrinterName.Trim();
        if (string.IsNullOrWhiteSpace(printerName))
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, "PrinterName is required for reprint.");
        }

        var description = string.IsNullOrWhiteSpace(p.Description)
            ? $"Reprint of job {source.JobId}"
            : p.Description.Trim();
        if (description.Length > 500)
        {
            description = description[..500];
        }

        var samePrinter = string.Equals(printerName, source.PrinterName, StringComparison.OrdinalIgnoreCase);
        var expectedOutputContractHash = samePrinter && !string.IsNullOrWhiteSpace(source.OutputContractHash)
            ? source.OutputContractHash
            : null;

        var started = Stopwatch.GetTimestamp();
        var printResult = await _printService.PrintRowsWithResultAsync(
            template,
            rows,
            printerName,
            description,
            expectedOutputContractHash).ConfigureAwait(false);
        var durationMs = (long)Stopwatch.GetElapsedTime(started).TotalMilliseconds;

        var reprintReason = string.IsNullOrWhiteSpace(p.Reason)
            ? "Operator 1-Click Re-Print"
            : p.Reason.Trim();

        var childTemplateElement = snapshot.Template.Value;
        JsonElement? childRecordsElement = snapshot.Records;
        PrintAuditEntry? childEntry = null;
        string? auditError = null;
        try
        {
            childEntry = RecordDispatchEntry(
                template,
                templateId: source.TemplateId ?? template.Id,
                rows,
                printResult,
                durationMs,
                copies: source.Copies > 0 ? source.Copies : rows.Count,
                recordSummary: string.IsNullOrWhiteSpace(p.RecordSummary)
                    ? $"{source.RecordSummary} (Reprint)"
                    : p.RecordSummary,
                operatorId: p.OperatorId ?? snapshot.OperatorId,
                notes: p.Notes ?? snapshot.Notes,
                thumbnailUrl: snapshot.ThumbnailUrl,
                mediaType: snapshot.MediaType,
                selectedRecordIndices: snapshot.SelectedRecordIndices,
                mediaConfig: snapshot.MediaConfig,
                parentJobId: source.Id,
                isReprint: true,
                reprintReason: reprintReason,
                templateOverride: childTemplateElement,
                recordsOverride: childRecordsElement);
            _auditStore.IncrementReprintCount(source.Id);
        }
        catch (Exception ex) when (ex is InvalidDataException or IOException or UnauthorizedAccessException)
        {
            _log($"Audit persistence failed during reprint: {ex.Message}");
            auditError = ex.Message;
        }

        var updatedSource = childEntry is null ? source : _auditStore.Get(source.Id) ?? source;
        var resultNode = ToJsonObject(printResult);
        resultNode["auditRecorded"] = childEntry is not null;
        if (auditError is not null)
        {
            resultNode["auditError"] = auditError;
        }

        return JsonRpcResponse.FromSuccess(request.Id, new
        {
            manifestVerified = true,
            sourceEntry = updatedSource,
            entry = childEntry,
            result = resultNode
        });
    }

    private PrintAuditEntry RecordDispatchEntry(
        LabelTemplate template,
        string? templateId,
        IReadOnlyList<Dictionary<string, string>?> rows,
        PrintJobResult result,
        long durationMs,
        int copies,
        string? recordSummary,
        string? operatorId,
        string? notes,
        string? thumbnailUrl,
        string? mediaType,
        List<int>? selectedRecordIndices,
        JsonElement? mediaConfig,
        string? parentJobId,
        bool isReprint,
        string? reprintReason,
        JsonElement? templateOverride = null,
        JsonElement? recordsOverride = null)
    {
        var status = result.Outcome switch
        {
            PrintJobOutcome.SpoolAccepted => "SPOOLED",
            PrintJobOutcome.Completed or PrintJobOutcome.DeviceAcknowledged => "SUCCESS",
            _ => "FAILED"
        };

        var jobId = result.SpoolJobId is int spoolId && spoolId > 0
            ? spoolId.ToString(CultureInfo.InvariantCulture)
            : !string.IsNullOrWhiteSpace(result.ManifestFingerprint)
                ? result.ManifestFingerprint
                : $"job-{Guid.NewGuid():N}";

        var templateElement = templateOverride
            ?? JsonSerializer.SerializeToElement(template, JsonOptions);
        var recordsElement = recordsOverride
            ?? JsonSerializer.SerializeToElement(rows, JsonOptions);

        var snapshot = new PrintAuditSnapshot
        {
            Template = templateElement,
            Records = recordsElement,
            RecordCount = rows.Count,
            LabelCount = result.LabelCount,
            SpoolInfo = new PrintAuditSpoolInfo
            {
                SpoolJobId = result.SpoolJobId is int id ? id.ToString(CultureInfo.InvariantCulture) : null,
                QueueState = result.Outcome.ToString(),
                DurationMs = durationMs,
                DocumentHash = result.DocumentHash,
                OutputContractHash = result.OutputContractHash,
                ManifestFingerprint = result.ManifestFingerprint,
                Outcome = result.Outcome.ToString(),
                UserFacingStatus = result.UserFacingStatus,
                PrintableAreaVerified = result.PrintableAreaVerified,
                SceneHash = result.SceneHash,
                ErrorMessage = string.IsNullOrWhiteSpace(result.ErrorMessage) ? null : result.ErrorMessage
            },
            OperatorId = operatorId,
            Notes = notes,
            ThumbnailUrl = thumbnailUrl,
            MediaType = mediaType,
            SelectedRecordIndices = selectedRecordIndices,
            MediaConfig = mediaConfig
        };

        var summary = !string.IsNullOrWhiteSpace(recordSummary)
            ? recordSummary.Trim()
            : rows.Count <= 1
                ? "1 record"
                : $"{rows.Count} records";

        if (summary.Length > 500)
        {
            summary = summary[..500];
        }

        var entry = new PrintAuditEntry
        {
            Id = Guid.NewGuid().ToString("N"),
            JobId = jobId,
            Timestamp = DateTimeOffset.UtcNow.ToString("O"),
            TemplateName = string.IsNullOrWhiteSpace(template.Name) ? "Untitled Label" : template.Name,
            TemplateId = templateId,
            PrinterName = string.IsNullOrWhiteSpace(result.PrinterName) ? string.Empty : result.PrinterName,
            Copies = copies > 0 ? copies : Math.Max(1, rows.Count),
            Status = status,
            DurationMs = durationMs,
            RecordSummary = summary,
            PayloadSnapshot = snapshot,
            ErrorMessage = string.IsNullOrWhiteSpace(result.ErrorMessage) ? null : result.ErrorMessage,
            ParentJobId = string.IsNullOrWhiteSpace(parentJobId) ? null : parentJobId,
            IsReprint = isReprint,
            ReprintCount = 0,
            ReprintReason = string.IsNullOrWhiteSpace(reprintReason) ? null : reprintReason,
            ManifestFingerprint = result.ManifestFingerprint ?? string.Empty,
            OutputContractHash = result.OutputContractHash ?? string.Empty,
            DocumentHash = result.DocumentHash ?? string.Empty,
            Outcome = result.Outcome.ToString(),
            UserFacingStatus = result.UserFacingStatus ?? string.Empty,
            Manifest = result.Manifest
        };

        if (string.IsNullOrWhiteSpace(entry.PrinterName))
        {
            entry.PrinterName = "Unknown printer";
        }

        return _auditStore.Append(entry);
    }

    private static List<Dictionary<string, string>?> DeserializeSnapshotRows(JsonElement? recordsElement)
    {
        if (recordsElement is not JsonElement element
            || element.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
        {
            return new List<Dictionary<string, string>?>();
        }

        if (element.ValueKind != JsonValueKind.Array)
        {
            throw new RpcException(
                RpcErrorCodes.ManifestMismatch,
                "Reprint blocked: captured record snapshot is not an array.");
        }

        try
        {
            return element.Deserialize<List<Dictionary<string, string>?>>(JsonOptions)
                ?? new List<Dictionary<string, string>?>();
        }
        catch (JsonException ex)
        {
            throw new RpcException(
                RpcErrorCodes.ManifestMismatch,
                $"Reprint blocked: captured record snapshot is invalid: {ex.Message}");
        }
    }

    private async Task<PrintRenderPlan> ResolvePlanAsync(LabelTemplate template, string? printerName)
    {
        if (string.IsNullOrWhiteSpace(printerName))
        {
            return _printService.CreateDesignPlan(template);
        }

        try
        {
            return await _printService.CreateEffectivePlanAsync(template, printerName.Trim()).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is not OperationCanceledException and not RpcException)
        {
            throw new RpcException(RpcErrorCodes.PrinterUnavailable, $"Printer '{printerName.Trim()}' is unavailable: {ex.Message}");
        }
    }

    private static Task<T> RunOnStaThreadAsync<T>(Func<T> operation)
    {
        var completion = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
        var thread = new Thread(() =>
        {
            try
            {
                completion.TrySetResult(operation());
            }
            catch (Exception ex)
            {
                completion.TrySetException(ex);
            }
        })
        {
            IsBackground = true,
            Name = "ANLAbel.PrintEngine.Preview.STA"
        };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return completion.Task;
    }

    private T RequireParams<T>(JsonRpcRequest request) where T : class
    {
        T? parsed;
        try
        {
            parsed = request.GetParams<T>(JsonOptions);
        }
        catch (JsonException ex)
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, $"Invalid parameters for '{request.Method}': {ex.Message}");
        }

        return parsed ?? throw new RpcException(RpcErrorCodes.InvalidParams, $"Parameters are required for '{request.Method}'.");
    }

    private static void RequireHistoryId(string? id)
    {
        if (string.IsNullOrWhiteSpace(id))
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, "History entry id is required.");
        }
    }

    private static void ValidateTemplate(LabelTemplate? template, string context)
    {
        if (template is null)
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, $"Template is required for {context}.");
        }

        if (!double.IsFinite(template.WidthMm) || template.WidthMm <= 0
            || !double.IsFinite(template.HeightMm) || template.HeightMm <= 0)
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, "Template label dimensions must be positive millimetres.");
        }

        if (template.WidthMm > 5_000 || template.HeightMm > 5_000)
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, "Template label dimensions exceed the supported maximum of 5,000 mm.");
        }

        template.Objects ??= new System.Collections.ObjectModel.ObservableCollection<LabelObject>();
        template.Guides ??= new System.Collections.ObjectModel.ObservableCollection<LabelGuide>();
        template.DataTransforms ??= new System.Collections.ObjectModel.ObservableCollection<ANLAbel.Core.Data.DataTransformDefinition>();
        if (template.PrinterProfile is null)
        {
            template.PrinterProfile = new PrinterProfile();
        }

        if (template.DatabaseConfig is null)
        {
            template.DatabaseConfig = new DatabaseConfig();
        }
    }

    private static List<Dictionary<string, string>?> NormalizeRows(
        List<Dictionary<string, string>?>? rows,
        int maxRows)
    {
        if (rows is null || rows.Count == 0)
        {
            return new List<Dictionary<string, string>?> { null };
        }

        if (rows.Count > maxRows)
        {
            throw new RpcException(
                RpcErrorCodes.InvalidParams,
                $"Row count {rows.Count} exceeds the supported limit of {maxRows}.");
        }

        return rows;
    }

    private static string RequireDataFile(string? filePath)
    {
        if (string.IsNullOrWhiteSpace(filePath))
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, "FilePath is required.");
        }

        string fullPath;
        try
        {
            fullPath = Path.GetFullPath(filePath.Trim());
        }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException or PathTooLongException)
        {
            throw new RpcException(RpcErrorCodes.InvalidParams, $"Invalid data file path: {ex.Message}");
        }

        var extension = Path.GetExtension(fullPath);
        if (!AllowedDataExtensions.Contains(extension))
        {
            throw new RpcException(
                RpcErrorCodes.InvalidParams,
                $"Unsupported data file extension '{extension}'. Supported extensions: .csv, .xlsx, .xls, .xlsm.");
        }

        if (!File.Exists(fullPath))
        {
            throw new RpcException(RpcErrorCodes.NotFound, $"Data file not found: {fullPath}");
        }

        return fullPath;
    }

    private static JsonObject ToJsonObject(object? value)
    {
        if (value is null)
        {
            return new JsonObject();
        }

        return JsonSerializer.SerializeToNode(value, JsonOptions) as JsonObject
            ?? throw new InvalidOperationException("RPC result could not be serialized as a JSON object.");
    }
}

public sealed class JsonRpcRequest
{
    [JsonPropertyName("jsonrpc")]
    public string JsonRpc { get; set; } = "2.0";

    [JsonPropertyName("id")]
    public object? Id { get; set; }

    [JsonPropertyName("method")]
    public string Method { get; set; } = string.Empty;

    [JsonPropertyName("params")]
    public JsonElement? Params { get; set; }

    public T? GetParams<T>(JsonSerializerOptions options) where T : class
    {
        if (Params is null || Params.Value.ValueKind == JsonValueKind.Null || Params.Value.ValueKind == JsonValueKind.Undefined)
        {
            return null;
        }

        if (Params.Value.ValueKind != JsonValueKind.Object)
        {
            throw new JsonException("Params must be a JSON object.");
        }

        return JsonSerializer.Deserialize<T>(Params.Value.GetRawText(), options);
    }
}

public sealed class JsonRpcResponse
{
    [JsonPropertyName("jsonrpc")]
    public string JsonRpc { get; set; } = "2.0";

    [JsonPropertyName("id")]
    public object? Id { get; set; }

    [JsonPropertyName("result")]
    public object? Result { get; set; }

    [JsonPropertyName("error")]
    public JsonRpcError? Error { get; set; }

    public static JsonRpcResponse FromSuccess(object? id, object? result) =>
        new() { Id = id, Result = result };

    public static JsonRpcResponse FromError(object? id, int code, string message, object? data = null) =>
        new() { Id = id, Error = new JsonRpcError { Code = code, Message = message, Data = data } };
}

public sealed class JsonRpcError
{
    [JsonPropertyName("code")]
    public int Code { get; set; }

    [JsonPropertyName("message")]
    public string Message { get; set; } = string.Empty;

    [JsonPropertyName("data")]
    public object? Data { get; set; }
}

public sealed class PreflightParams
{
    public LabelTemplate? Template { get; set; }
    public List<Dictionary<string, string>?>? Rows { get; set; }
    public string? PrinterName { get; set; }
}

public sealed class PreviewParams
{
    public LabelTemplate? Template { get; set; }
    public Dictionary<string, string>? Row { get; set; }
    public int PageNumber { get; set; } = 1;
    public string? PrinterName { get; set; }
}

public sealed class DispatchParams
{
    public LabelTemplate? Template { get; set; }
    public List<Dictionary<string, string>?>? Rows { get; set; }
    public string PrinterName { get; set; } = string.Empty;
    public string Description { get; set; } = "ANLAbel Batch Print";
    public string? ExpectedOutputContractHash { get; set; }
    public int Copies { get; set; }
    public string? TemplateId { get; set; }
    public string? RecordSummary { get; set; }
    public string? OperatorId { get; set; }
    public string? Notes { get; set; }
    public string? ThumbnailUrl { get; set; }
    public string? MediaType { get; set; }
    public List<int>? SelectedRecordIndices { get; set; }
    public JsonElement? MediaConfig { get; set; }
    public string? ParentJobId { get; set; }
    public bool IsReprint { get; set; }
    public string? ReprintReason { get; set; }
}

public sealed class MonitorParams
{
    public string PrinterName { get; set; } = string.Empty;
    public int SpoolJobId { get; set; }
}

public sealed class DataGetSheetsParams
{
    public string FilePath { get; set; } = string.Empty;
}

public sealed class DataPreviewParams
{
    public string FilePath { get; set; } = string.Empty;
    public int MaxRows { get; set; } = 15;
}

public sealed class DataLoadParams
{
    public string FilePath { get; set; } = string.Empty;
    public string? SheetName { get; set; }
    public int HeaderRowIndex { get; set; } = 1;
}

public sealed class DataWatchParams
{
    public string FilePath { get; set; } = string.Empty;
}

public sealed class HistoryIdParams
{
    public string Id { get; set; } = string.Empty;
}

public sealed class HistoryFilterParams
{
    public string? Search { get; set; }
    public string? Status { get; set; }
    public string? PrinterName { get; set; }
    public string? TemplateName { get; set; }
    public string? SortField { get; set; }
    public string? SortDirection { get; set; }
}

public sealed class HistoryQueryParams
{
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 1000;
    public string? Search { get; set; }
    public string? Status { get; set; }
    public string? PrinterName { get; set; }
    public string? TemplateName { get; set; }
    public string? SortField { get; set; }
    public string? SortDirection { get; set; }
    public HistoryFilterParams? Filter { get; set; }
}

public sealed class HistoryRecordParams
{
    public PrintAuditEntry? Entry { get; set; }
}

public sealed class HistoryReprintParams
{
    public string Id { get; set; } = string.Empty;
    public string? PrinterName { get; set; }
    public string? ExpectedManifestFingerprint { get; set; }
    public string? Reason { get; set; }
    public string? OperatorId { get; set; }
    public string? Notes { get; set; }
    public string? Description { get; set; }
    public string? RecordSummary { get; set; }
}
