using System;
using System.Collections.Generic;
using System.IO;

namespace ANLAbel.PrintEngine;

/// <summary>
/// Tracks watched data files for the request-response polling protocol used by
/// the frontend (<c>data.watchFile</c> / <c>data.pollChanges</c>). Detection is
/// based on a file stamp (existence, last write time, length) so atomic
/// replaces performed by Excel/editors are observed reliably even when a
/// transient FileSystemWatcher event is coalesced or missed.
/// </summary>
public sealed class DataFileWatchManager
{
    private readonly object _gate = new();
    private readonly Dictionary<string, WatchedFile> _watched = new(StringComparer.OrdinalIgnoreCase);

    public DataWatchStatus Watch(string filePath)
    {
        var fullPath = Normalize(filePath);
        lock (_gate)
        {
            if (_watched.ContainsKey(fullPath))
            {
                return ToStatus(_watched[fullPath]);
            }

            var stamp = FileStamp.Capture(fullPath);
            var watched = new WatchedFile(fullPath, stamp, 1);
            _watched[fullPath] = watched;
            return ToStatus(watched);
        }
    }

    public bool Unwatch(string filePath)
    {
        var fullPath = Normalize(filePath);
        lock (_gate)
        {
            return _watched.Remove(fullPath);
        }
    }

    public DataChangePollResult PollChanges(string filePath)
    {
        var fullPath = Normalize(filePath);
        lock (_gate)
        {
            if (!_watched.TryGetValue(fullPath, out var watched))
            {
                return new DataChangePollResult(fullPath, false, 0, false, FileStamp.Capture(fullPath).ToDto(), false);
            }

            var current = FileStamp.Capture(fullPath);
            var changed = current != watched.LastSeen;
            if (changed)
            {
                watched.LastSeen = current;
                watched.ChangeToken++;
            }

            return new DataChangePollResult(
                fullPath,
                changed,
                watched.ChangeToken,
                true,
                current.ToDto(),
                true);
        }
    }

    public void Clear()
    {
        lock (_gate)
        {
            _watched.Clear();
        }
    }

    private static string Normalize(string filePath)
    {
        if (string.IsNullOrWhiteSpace(filePath))
        {
            throw new ArgumentException("A data file path is required.", nameof(filePath));
        }

        return Path.GetFullPath(filePath);
    }

    private static DataWatchStatus ToStatus(WatchedFile watched) =>
        new(watched.FilePath, true, watched.ChangeToken, watched.LastSeen.ToDto());

    private sealed class WatchedFile
    {
        public WatchedFile(string filePath, FileStamp lastSeen, long changeToken)
        {
            FilePath = filePath;
            LastSeen = lastSeen;
            ChangeToken = changeToken;
        }

        public string FilePath { get; }
        public FileStamp LastSeen { get; set; }
        public long ChangeToken { get; set; }
    }

    private readonly record struct FileStamp(bool Exists, long Length, long LastWriteUtcTicks, string Fingerprint)
    {
        public static FileStamp Capture(string path)
        {
            try
            {
                var info = new FileInfo(path);
                if (!info.Exists)
                {
                    return new FileStamp(false, 0, 0, "missing");
                }

                var length = info.Length;
                var ticks = info.LastWriteTimeUtc.Ticks;
                return new FileStamp(true, length, ticks, $"{length}:{ticks}");
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException)
            {
                return new FileStamp(false, 0, 0, $"error:{ex.GetType().Name}");
            }
        }

        public DataFileStamp ToDto() => new(
            Exists,
            Length,
            LastWriteUtcTicks <= 0 ? null : new DateTime(LastWriteUtcTicks, DateTimeKind.Utc).ToString("O"),
            Fingerprint);
    }
}

public sealed record DataFileStamp(bool Exists, long Length, string? LastWriteUtc, string Fingerprint);

public sealed record DataWatchStatus(string FilePath, bool Watching, long ChangeToken, DataFileStamp Stamp);

public sealed record DataChangePollResult(
    string FilePath,
    bool Changed,
    long ChangeToken,
    bool IsWatched,
    DataFileStamp Stamp,
    bool WatcherActive);
