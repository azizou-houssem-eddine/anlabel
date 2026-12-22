using System.Text.Json;
using System.Text.Json.Serialization;
using ANLAbel.Core.Printing;

namespace ANLAbel.Data.PrintLogs;

/// <summary>
/// Durable, sidecar-owned print audit store. One atomic JSON snapshot is kept
/// under <c>%APPDATA%\ANLAbel\audit</c> with a hard 1,000-entry FIFO cap.
/// A corrupt snapshot is rejected rather than silently overwritten so audit
/// evidence and reprint lineage cannot be lost without an operator decision.
/// </summary>
public sealed class PrintAuditStore
{
    public const int MaxEntries = 1000;
    private const string AuditFormatVersion = "anlabel-print-audit-v1";

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly object _gate = new();
    private List<PrintAuditEntry>? _entries;
    private string? _snapshotFingerprint;

    public PrintAuditStore()
        : this(Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "ANLAbel",
            "audit",
            "print-audit-v1.json"))
    {
    }

    public PrintAuditStore(string snapshotPath)
    {
        if (string.IsNullOrWhiteSpace(snapshotPath))
        {
            throw new ArgumentException("An audit snapshot path is required.", nameof(snapshotPath));
        }

        SnapshotPath = Path.GetFullPath(snapshotPath);
    }

    public string SnapshotPath { get; }

    public PrintAuditEntry Append(PrintAuditEntry entry)
    {
        ArgumentNullException.ThrowIfNull(entry);
        lock (_gate)
        {
            var entries = EnsureLoaded();
            entry.Id = string.IsNullOrWhiteSpace(entry.Id) ? Guid.NewGuid().ToString("N") : entry.Id;
            entry.Timestamp = string.IsNullOrWhiteSpace(entry.Timestamp)
                ? DateTimeOffset.UtcNow.ToString("O")
                : entry.Timestamp;

            var existingIndex = entries.FindIndex(e => string.Equals(e.Id, entry.Id, StringComparison.Ordinal));
            if (existingIndex >= 0)
            {
                entries[existingIndex] = entry;
            }
            else
            {
                entries.Add(entry);
            }

            Prune(entries);
            Persist(entries);
            return entry;
        }
    }

    public PrintAuditEntry? Get(string id)
    {
        if (string.IsNullOrWhiteSpace(id)) return null;
        lock (_gate)
        {
            return EnsureLoaded().FirstOrDefault(e => string.Equals(e.Id, id, StringComparison.Ordinal));
        }
    }

    public PrintAuditQueryResult Query(PrintAuditQuery query)
    {
        lock (_gate)
        {
            var entries = EnsureLoaded();
            IEnumerable<PrintAuditEntry> filtered = entries;

            if (!string.IsNullOrWhiteSpace(query.Search))
            {
                var q = query.Search.Trim();
                filtered = filtered.Where(e =>
                    e.Id.Contains(q, StringComparison.OrdinalIgnoreCase)
                    || e.JobId.Contains(q, StringComparison.OrdinalIgnoreCase)
                    || e.TemplateName.Contains(q, StringComparison.OrdinalIgnoreCase)
                    || e.PrinterName.Contains(q, StringComparison.OrdinalIgnoreCase)
                    || e.RecordSummary.Contains(q, StringComparison.OrdinalIgnoreCase)
                    || (!string.IsNullOrEmpty(e.ErrorMessage) && e.ErrorMessage.Contains(q, StringComparison.OrdinalIgnoreCase)));
            }

            if (!string.IsNullOrWhiteSpace(query.Status) && !string.Equals(query.Status, "ALL", StringComparison.OrdinalIgnoreCase))
            {
                filtered = filtered.Where(e => string.Equals(e.Status, query.Status, StringComparison.OrdinalIgnoreCase));
            }

            if (!string.IsNullOrWhiteSpace(query.PrinterName) && !string.Equals(query.PrinterName, "ALL", StringComparison.OrdinalIgnoreCase))
            {
                filtered = filtered.Where(e => string.Equals(e.PrinterName, query.PrinterName, StringComparison.OrdinalIgnoreCase));
            }

            if (!string.IsNullOrWhiteSpace(query.TemplateName) && !string.Equals(query.TemplateName, "ALL", StringComparison.OrdinalIgnoreCase))
            {
                filtered = filtered.Where(e => string.Equals(e.TemplateName, query.TemplateName, StringComparison.OrdinalIgnoreCase));
            }

            var descending = !string.Equals(query.SortDirection, "asc", StringComparison.OrdinalIgnoreCase);
            filtered = (query.SortField?.ToLowerInvariant()) switch
            {
                "jobid" => Order(filtered, e => e.JobId, descending, StringComparer.OrdinalIgnoreCase),
                "templatename" => Order(filtered, e => e.TemplateName, descending, StringComparer.OrdinalIgnoreCase),
                "printername" => Order(filtered, e => e.PrinterName, descending, StringComparer.OrdinalIgnoreCase),
                "copies" => Order(filtered, e => e.Copies, descending, Comparer<int>.Default),
                "durationms" => Order(filtered, e => e.DurationMs, descending, Comparer<long>.Default),
                "status" => Order(filtered, e => e.Status, descending, StringComparer.OrdinalIgnoreCase),
                _ => Order(filtered, e => e.Timestamp, descending, StringComparer.Ordinal)
            };

            var materialized = filtered.ToList();
            var page = Math.Max(1, query.Page);
            var pageSize = Math.Clamp(query.PageSize <= 0 ? 1000 : query.PageSize, 1, 1000);
            var items = materialized
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToList();

            return new PrintAuditQueryResult(
                items,
                materialized.Count,
                page,
                pageSize,
                MaxEntries,
                entries.Count,
                "sidecar-json");
        }
    }

    public bool Delete(string id)
    {
        if (string.IsNullOrWhiteSpace(id)) return false;
        lock (_gate)
        {
            var entries = EnsureLoaded();
            var removed = entries.RemoveAll(e => string.Equals(e.Id, id, StringComparison.Ordinal)) > 0;
            if (removed) Persist(entries);
            return removed;
        }
    }

    public int Clear()
    {
        lock (_gate)
        {
            var entries = EnsureLoaded();
            var count = entries.Count;
            entries.Clear();
            Persist(entries);
            return count;
        }
    }

    public bool IncrementReprintCount(string id)
    {
        lock (_gate)
        {
            var entries = EnsureLoaded();
            var entry = entries.FirstOrDefault(e => string.Equals(e.Id, id, StringComparison.Ordinal));
            if (entry is null) return false;
            entry.ReprintCount++;
            Persist(entries);
            return true;
        }
    }

    public int Count
    {
        get
        {
            lock (_gate)
            {
                return EnsureLoaded().Count;
            }
        }
    }

    private List<PrintAuditEntry> EnsureLoaded()
    {
        if (_entries is not null) return _entries;

        if (!File.Exists(SnapshotPath))
        {
            _entries = new List<PrintAuditEntry>();
            return _entries;
        }

        string raw;
        try
        {
            raw = File.ReadAllText(SnapshotPath);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            throw new InvalidDataException($"Audit snapshot could not be read: {ex.Message}", ex);
        }

        if (string.IsNullOrWhiteSpace(raw))
        {
            throw new InvalidDataException("Audit snapshot is empty or corrupt; operator intervention is required.");
        }

        AuditSnapshot? snapshot;
        try
        {
            snapshot = JsonSerializer.Deserialize<AuditSnapshot>(raw, JsonOptions);
        }
        catch (JsonException ex)
        {
            throw new InvalidDataException($"Audit snapshot is corrupt and was not overwritten: {ex.Message}", ex);
        }

        if (snapshot is null
            || !string.Equals(snapshot.Format, AuditFormatVersion, StringComparison.Ordinal)
            || snapshot.Entries is null)
        {
            throw new InvalidDataException("Audit snapshot has an unknown format or missing entries; it was not overwritten.");
        }

        if (snapshot.Entries.Count > MaxEntries)
        {
            throw new InvalidDataException($"Audit snapshot contains {snapshot.Entries.Count} entries, exceeding the supported cap of {MaxEntries}.");
        }

        var storedIntegrity = snapshot.Integrity;
        snapshot.Integrity = string.Empty;
        var expectedIntegrity = ComputeIntegrity(JsonSerializer.Serialize(snapshot, JsonOptions));
        if (string.IsNullOrWhiteSpace(storedIntegrity)
            || !string.Equals(storedIntegrity, expectedIntegrity, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidDataException("Audit snapshot integrity check failed; the file is corrupt or was modified externally and was not overwritten.");
        }

        snapshot.Integrity = storedIntegrity;

        foreach (var entry in snapshot.Entries)
        {
            if (entry is null
                || string.IsNullOrWhiteSpace(entry.Id)
                || string.IsNullOrWhiteSpace(entry.Timestamp)
                || string.IsNullOrWhiteSpace(entry.TemplateName)
                || string.IsNullOrWhiteSpace(entry.PrinterName)
                || entry.PayloadSnapshot is null)
            {
                throw new InvalidDataException("Audit snapshot contains an incomplete entry and was not overwritten.");
            }
        }

        _snapshotFingerprint = snapshot.Integrity;
        _entries = snapshot.Entries;
        return _entries;
    }

    private void Persist(List<PrintAuditEntry> entries)
    {
        var directory = Path.GetDirectoryName(SnapshotPath);
        if (!string.IsNullOrEmpty(directory))
        {
            Directory.CreateDirectory(directory);
        }

        var snapshot = new AuditSnapshot
        {
            Format = AuditFormatVersion,
            SavedAtUtc = DateTimeOffset.UtcNow.ToString("O"),
            Entries = entries
        };
        var payload = JsonSerializer.Serialize(snapshot, JsonOptions);
        snapshot.Integrity = ComputeIntegrity(payload);
        var finalJson = JsonSerializer.Serialize(snapshot, JsonOptions);

        var tempPath = $"{SnapshotPath}.{Environment.ProcessId}.{Guid.NewGuid():N}.tmp";
        try
        {
            using (var stream = new FileStream(tempPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            using (var writer = new StreamWriter(stream, new System.Text.UTF8Encoding(false)))
            {
                writer.Write(finalJson);
                writer.Flush();
                stream.Flush(flushToDisk: true);
            }

            File.Move(tempPath, SnapshotPath, overwrite: true);
            _snapshotFingerprint = snapshot.Integrity;
        }
        finally
        {
            if (File.Exists(tempPath))
            {
                try { File.Delete(tempPath); } catch { /* best effort cleanup */ }
            }
        }
    }

    private static string ComputeIntegrity(string payload)
    {
        var bytes = System.Text.Encoding.UTF8.GetBytes(payload);
        return Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes));
    }

    private static void Prune(List<PrintAuditEntry> entries)
    {
        if (entries.Count <= MaxEntries) return;
        var ordered = entries
            .OrderByDescending(e => ParseTimestamp(e.Timestamp))
            .Take(MaxEntries)
            .ToList();
        // Keep the stored order stable (oldest -> newest) while dropping the
        // oldest entries deterministically.
        ordered.Reverse();
        entries.Clear();
        entries.AddRange(ordered);
    }

    private static DateTimeOffset ParseTimestamp(string value)
        => DateTimeOffset.TryParse(value, out var parsed) ? parsed : DateTimeOffset.MinValue;

    private static IEnumerable<PrintAuditEntry> Order<TKey>(
        IEnumerable<PrintAuditEntry> source,
        Func<PrintAuditEntry, TKey> selector,
        bool descending,
        IComparer<TKey> comparer)
        => descending
            ? source.OrderByDescending(selector, comparer)
            : source.OrderBy(selector, comparer);

    private sealed class AuditSnapshot
    {
        public string Format { get; set; } = AuditFormatVersion;
        public string SavedAtUtc { get; set; } = string.Empty;
        public string Integrity { get; set; } = string.Empty;
        public List<PrintAuditEntry>? Entries { get; set; }
    }
}

public sealed class PrintAuditEntry
{
    public string Id { get; set; } = string.Empty;
    public string JobId { get; set; } = string.Empty;
    public string Timestamp { get; set; } = string.Empty;
    public string TemplateName { get; set; } = string.Empty;
    public string? TemplateId { get; set; }
    public string PrinterName { get; set; } = string.Empty;
    public int Copies { get; set; } = 1;
    public string Status { get; set; } = "FAILED";
    public long DurationMs { get; set; }
    public string RecordSummary { get; set; } = string.Empty;
    public PrintAuditSnapshot PayloadSnapshot { get; set; } = new();
    public string? ErrorMessage { get; set; }
    public string? ParentJobId { get; set; }
    public bool IsReprint { get; set; }
    public int ReprintCount { get; set; }
    public string? ReprintReason { get; set; }
    public string ManifestFingerprint { get; set; } = string.Empty;
    public string OutputContractHash { get; set; } = string.Empty;
    public string DocumentHash { get; set; } = string.Empty;
    public string Outcome { get; set; } = string.Empty;
    public string UserFacingStatus { get; set; } = string.Empty;
    public PrintJobManifest? Manifest { get; set; }
}

public sealed class PrintAuditSnapshot
{
    public JsonElement? Template { get; set; }
    public JsonElement? Records { get; set; }
    public int RecordCount { get; set; }
    public int LabelCount { get; set; }
    public PrintAuditSpoolInfo? SpoolInfo { get; set; }
    public string? OperatorId { get; set; }
    public string? Notes { get; set; }
    public string? ThumbnailUrl { get; set; }
    public string? MediaType { get; set; }
    public string? RawPayloadPreview { get; set; }
    public List<int>? SelectedRecordIndices { get; set; }
    public JsonElement? MediaConfig { get; set; }
}

public sealed class PrintAuditSpoolInfo
{
    public string? SpoolJobId { get; set; }
    public string? QueueState { get; set; }
    public long? DurationMs { get; set; }
    public string? DocumentHash { get; set; }
    public string? OutputContractHash { get; set; }
    public string? ManifestFingerprint { get; set; }
    public string? Outcome { get; set; }
    public string? UserFacingStatus { get; set; }
    public bool? PrintableAreaVerified { get; set; }
    public string? SceneHash { get; set; }
    public string? ErrorMessage { get; set; }
}

public sealed class PrintAuditQuery
{
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 1000;
    public string? Search { get; set; }
    public string? Status { get; set; }
    public string? PrinterName { get; set; }
    public string? TemplateName { get; set; }
    public string? SortField { get; set; }
    public string? SortDirection { get; set; }
}

public sealed record PrintAuditQueryResult(
    IReadOnlyList<PrintAuditEntry> Items,
    int TotalCount,
    int Page,
    int PageSize,
    int MaxCapacity,
    int StoredCount,
    string StorageBackend);
