using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Data;
using System.Threading;
using System.Threading.Tasks;
using ANLAbel.Core.Models;
using ANLAbel.Data.Excel;
using ANLAbel.Printing.PrinterProfiles;

namespace ANLAbel.PrintEngine;

public static class Program
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Converters = { new JsonStringEnumConverter() }
    };

    private static readonly PrintService PrintService = new();
    private static readonly PrinterDiscoveryService DiscoveryService = new();
    private static readonly PrintPreflightValidator PreflightValidator = new();
    private static readonly WindowsSpoolJobStatusReader SpoolReader = new();
    private static readonly ExcelDataService ExcelService = new();

    [STAThread]
    public static async Task Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        Console.InputEncoding = System.Text.Encoding.UTF8;

        using var reader = new StreamReader(Console.OpenStandardInput(), System.Text.Encoding.UTF8);
        using var writer = new StreamWriter(Console.OpenStandardOutput(), false, System.Text.Encoding.UTF8)
        {
            AutoFlush = true
        };

        string? line;
        while ((line = await reader.ReadLineAsync()) != null)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;

            JsonRpcResponse response;
            try
            {
                var request = JsonSerializer.Deserialize<JsonRpcRequest>(line, JsonOptions);
                if (request == null || string.IsNullOrWhiteSpace(request.Method))
                {
                    response = JsonRpcResponse.FromError(null, -32600, "Invalid Request");
                }
                else
                {
                    response = await HandleMethodAsync(request);
                }
            }
            catch (Exception ex)
            {
                response = JsonRpcResponse.FromError(null, -32603, $"Internal Error: {ex.Message}");
            }

            var json = JsonSerializer.Serialize(response, JsonOptions);
            await writer.WriteLineAsync(json);
        }
    }

    private static async Task<JsonRpcResponse> HandleMethodAsync(JsonRpcRequest request)
    {
        switch (request.Method)
        {
            case "system.ping":
                return JsonRpcResponse.FromSuccess(request.Id, new
                {
                    status = "ok",
                    version = "0.1.0",
                    framework = "net8.0-windows"
                });

            case "printer.discover":
                var discovery = DiscoveryService.DiscoverInstalledPrinters();
                return JsonRpcResponse.FromSuccess(request.Id, discovery);

            case "print.preflight":
            {
                var preflightParams = request.GetParams<PreflightParams>(JsonOptions);
                if (preflightParams?.Template == null)
                {
                    return JsonRpcResponse.FromError(request.Id, -32602, "Template is required for preflight.");
                }

                var rows = preflightParams.Rows ?? new List<Dictionary<string, string>?> { null };
                var plan = PrintService.CreateDesignPlan(preflightParams.Template);
                var preflightResult = PreflightValidator.Validate(
                    preflightParams.Template,
                    rows,
                    plan.DpiX,
                    plan.DpiY);

                return JsonRpcResponse.FromSuccess(request.Id, preflightResult);
            }

            case "print.preview":
            {
                var previewParams = request.GetParams<PreviewParams>(JsonOptions);
                if (previewParams?.Template == null)
                {
                    return JsonRpcResponse.FromError(request.Id, -32602, "Template is required for preview.");
                }

                var plan = PrintService.CreateDesignPlan(previewParams.Template);
                var page = PrintService.CreatePreviewPage(
                    previewParams.Template,
                    previewParams.Row,
                    previewParams.PageNumber <= 0 ? 1 : previewParams.PageNumber,
                    plan);

                return JsonRpcResponse.FromSuccess(request.Id, new
                {
                    pageNumber = page.PageNumber,
                    widthDip = page.WidthDip,
                    heightDip = page.HeightDip,
                    documentHash = page.DocumentHash,
                    outputContractHash = page.OutputContractHash,
                    dpiX = page.DpiX,
                    dpiY = page.DpiY
                });
            }

            case "print.dispatch":
            {
                var dispatchParams = request.GetParams<DispatchParams>(JsonOptions);
                if (dispatchParams?.Template == null)
                {
                    return JsonRpcResponse.FromError(request.Id, -32602, "Template is required for dispatch.");
                }

                if (string.IsNullOrWhiteSpace(dispatchParams.PrinterName))
                {
                    return JsonRpcResponse.FromError(request.Id, -32602, "PrinterName is required for dispatch.");
                }

                var rows = dispatchParams.Rows ?? new List<Dictionary<string, string>?> { null };
                var printResult = await PrintService.PrintRowsWithResultAsync(
                    dispatchParams.Template,
                    rows,
                    dispatchParams.PrinterName,
                    dispatchParams.Description,
                    dispatchParams.ExpectedOutputContractHash);

                return JsonRpcResponse.FromSuccess(request.Id, printResult);
            }

            case "print.monitorSpool":
            {
                var monitorParams = request.GetParams<MonitorParams>(JsonOptions);
                if (string.IsNullOrWhiteSpace(monitorParams?.PrinterName) || monitorParams.SpoolJobId <= 0)
                {
                    return JsonRpcResponse.FromError(request.Id, -32602, "Valid PrinterName and positive SpoolJobId are required.");
                }

                var observation = await SpoolReader.ReadAsync(
                    monitorParams.PrinterName,
                    monitorParams.SpoolJobId);

                return JsonRpcResponse.FromSuccess(request.Id, observation);
            }

            case "data.getSheetNames":
            {
                var p = request.GetParams<DataGetSheetsParams>(JsonOptions);
                if (string.IsNullOrWhiteSpace(p?.FilePath))
                {
                    return JsonRpcResponse.FromError(request.Id, -32602, "FilePath is required.");
                }

                var sheetNames = await ExcelService.GetSheetNamesAsync(p.FilePath);
                return JsonRpcResponse.FromSuccess(request.Id, sheetNames);
            }

            case "data.getSheetsWithPreview":
            {
                var p = request.GetParams<DataPreviewParams>(JsonOptions);
                if (string.IsNullOrWhiteSpace(p?.FilePath))
                {
                    return JsonRpcResponse.FromError(request.Id, -32602, "FilePath is required.");
                }

                var previews = await ExcelService.GetSheetsWithPreviewAsync(
                    p.FilePath,
                    p.MaxRows <= 0 ? 15 : p.MaxRows);

                return JsonRpcResponse.FromSuccess(request.Id, previews);
            }

            case "data.loadSheet":
            {
                var p = request.GetParams<DataLoadParams>(JsonOptions);
                if (string.IsNullOrWhiteSpace(p?.FilePath))
                {
                    return JsonRpcResponse.FromError(request.Id, -32602, "FilePath is required.");
                }

                var isCsv = string.Equals(Path.GetExtension(p.FilePath), ".csv", StringComparison.OrdinalIgnoreCase);
                var sheetName = string.IsNullOrWhiteSpace(p.SheetName)
                    ? (isCsv ? ExcelDataService.CsvSheetName : (await ExcelService.GetSheetNamesAsync(p.FilePath)).FirstOrDefault() ?? "Sheet1")
                    : p.SheetName;

                var table = await ExcelService.LoadSheetAsync(
                    p.FilePath,
                    sheetName,
                    p.HeaderRowIndex <= 0 ? 1 : p.HeaderRowIndex);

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

                var allSheets = isCsv ? new[] { ExcelDataService.CsvSheetName } : (await ExcelService.GetSheetNamesAsync(p.FilePath)).ToArray();

                return JsonRpcResponse.FromSuccess(request.Id, new
                {
                    sheetNames = allSheets,
                    columns,
                    rows
                });
            }

            case "system.shutdown":
                _ = Task.Run(async () =>
                {
                    await Task.Delay(100);
                    Environment.Exit(0);
                });
                return JsonRpcResponse.FromSuccess(request.Id, new { status = "shutting_down" });

            default:
                return JsonRpcResponse.FromError(request.Id, -32601, $"Method '{request.Method}' not found");
        }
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
