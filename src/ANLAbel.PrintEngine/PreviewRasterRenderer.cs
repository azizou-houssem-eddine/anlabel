using System;
using System.IO;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using ANLAbel.Core.Models;
using ANLAbel.Core.Printing;
using ANLAbel.Printing.PrinterProfiles;
using ANLAbel.Printing.RenderPipeline;

namespace ANLAbel.PrintEngine;

/// <summary>
/// Renders the exact WPF preview drawing produced by <see cref="PrintService"/>
/// to a 300 DPI PBGRA32 PNG on a dedicated STA worker. The returned identity
/// carries the frozen plan hashes and the raster golden fingerprint so the
/// frontend can display the real print scene and pass the output contract hash
/// to dispatch.
/// </summary>
public static class PreviewRasterRenderer
{
    public const double PreviewDpi = 300;
    public const long MaxPreviewPixels = 32_000_000;
    public const int MaxRasterDimension = 32_767;

    public static Task<PreviewRasterResult> RenderAsync(
        PrintService printService,
        LabelTemplate template,
        IReadOnlyDictionary<string, string>? row,
        int pageNumber,
        string? printerName,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(printService);
        ArgumentNullException.ThrowIfNull(template);
        cancellationToken.ThrowIfCancellationRequested();

        var completion = new TaskCompletionSource<PreviewRasterResult>(
            TaskCreationOptions.RunContinuationsAsynchronously);
        var thread = new Thread(() =>
        {
            try
            {
                cancellationToken.ThrowIfCancellationRequested();
                completion.TrySetResult(RenderOnSta(
                    printService,
                    template,
                    row,
                    pageNumber,
                    printerName,
                    cancellationToken));
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                completion.TrySetCanceled(cancellationToken);
            }
            catch (Exception ex)
            {
                completion.TrySetException(ex);
            }
        })
        {
            IsBackground = true,
            Name = "ANLAbel.PrintEngine.PreviewRaster.STA"
        };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        return completion.Task;
    }

    private static PreviewRasterResult RenderOnSta(
        PrintService printService,
        LabelTemplate template,
        IReadOnlyDictionary<string, string>? row,
        int pageNumber,
        string? printerName,
        CancellationToken cancellationToken)
    {
        var resolvedPage = Math.Max(1, pageNumber);
        PrintRenderPlan plan = string.IsNullOrWhiteSpace(printerName)
            ? printService.CreateDesignPlan(template)
            : printService.CreateEffectivePlan(template, printerName);
        cancellationToken.ThrowIfCancellationRequested();

        var page = printService.CreatePreviewPage(template, row, resolvedPage, plan);
        cancellationToken.ThrowIfCancellationRequested();

        var drawing = ExtractFrozenDrawing(page.Visual, printService, template, row, plan);
        var pixelWidth = GetPixelDimension(page.WidthDip);
        var pixelHeight = GetPixelDimension(page.HeightDip);
        var pixelCount = (long)pixelWidth * pixelHeight;
        if (pixelCount > MaxPreviewPixels)
        {
            throw new InvalidOperationException(
                $"Preview label is too large to rasterize safely at {PreviewDpi:0} DPI ({pixelWidth:n0} x {pixelHeight:n0} pixels).");
        }

        cancellationToken.ThrowIfCancellationRequested();
        var target = new RenderTargetBitmap(
            pixelWidth,
            pixelHeight,
            PreviewDpi,
            PreviewDpi,
            PixelFormats.Pbgra32);
        var visual = new DrawingVisual();
        using (var context = visual.RenderOpen())
        {
            context.DrawDrawing(drawing);
        }

        target.Render(visual);
        target.Freeze();
        cancellationToken.ThrowIfCancellationRequested();

        var stride = checked(pixelWidth * 4);
        var pixels = new byte[checked(stride * pixelHeight)];
        target.CopyPixels(pixels, stride, 0);
        var identity = RasterGoldenContract.Describe(
            target.PixelWidth,
            target.PixelHeight,
            checked((int)Math.Round(target.DpiX)),
            checked((int)Math.Round(target.DpiY)),
            stride,
            "Pbgra32",
            pixels);
        if (!identity.IsValid)
        {
            throw new InvalidOperationException("Preview raster identity could not be computed for the rendered frame.");
        }

        byte[] pngBytes;
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(target));
        using (var stream = new MemoryStream())
        {
            encoder.Save(stream);
            pngBytes = stream.ToArray();
        }

        var pngSha256 = Convert.ToHexString(SHA256.HashData(pngBytes));
        return new PreviewRasterResult(
            page.PageNumber,
            page.WidthDip,
            page.HeightDip,
            pixelWidth,
            pixelHeight,
            page.DpiX,
            page.DpiY,
            checked((int)Math.Round(PreviewDpi)),
            page.DocumentHash,
            page.OutputContractHash,
            page.SceneHash,
            page.TextResourceFingerprint,
            page.ImageRasterFingerprint,
            page.SceneCompilationVerified,
            page.OutputContractTicketVerified,
            page.PrintableAreaVerified,
            identity,
            Convert.ToBase64String(pngBytes),
            pngSha256,
            pngBytes.Length);
    }

    private static Drawing ExtractFrozenDrawing(
        Visual visual,
        PrintService printService,
        LabelTemplate template,
        IReadOnlyDictionary<string, string>? row,
        PrintRenderPlan plan)
    {
        Drawing? drawing = visual switch
        {
            DrawingVisual drawingVisual => drawingVisual.Drawing,
            ContainerVisual container when container.Children.Count == 1 && container.Children[0] is DrawingVisual child =>
                child.Drawing,
            _ => null
        };

        if (drawing is null)
        {
            // Fall back to the explicit drawing snapshot API which guarantees a
            // frozen, free-threadable drawing.
            drawing = printService.CreatePreviewDrawing(template, row, plan).Drawing;
        }

        if (!drawing.CanFreeze)
        {
            drawing = drawing.Clone();
            if (!drawing.CanFreeze)
            {
                throw new InvalidOperationException("Preview drawing contains a thread-affine resource.");
            }
        }

        if (!drawing.IsFrozen)
        {
            drawing.Freeze();
        }

        return drawing;
    }

    private static int GetPixelDimension(double dimensionDip)
    {
        if (!double.IsFinite(dimensionDip) || dimensionDip <= 0)
        {
            throw new InvalidOperationException("Preview dimensions must be finite and greater than zero.");
        }

        var scaled = dimensionDip * (PreviewDpi / 96.0);
        if (!double.IsFinite(scaled) || scaled > MaxRasterDimension)
        {
            throw new InvalidOperationException(
                "Preview dimensions exceed the safe raster size supported by the print engine.");
        }

        return Math.Max(1, (int)Math.Ceiling(scaled));
    }
}

public sealed record PreviewRasterResult(
    int PageNumber,
    double WidthDip,
    double HeightDip,
    int PixelWidth,
    int PixelHeight,
    int DpiX,
    int DpiY,
    int RasterDpi,
    string DocumentHash,
    string OutputContractHash,
    string SceneHash,
    string TextResourceFingerprint,
    string ImageRasterFingerprint,
    bool SceneCompilationVerified,
    bool OutputContractTicketVerified,
    bool PrintableAreaVerified,
    RasterGoldenIdentity RasterIdentity,
    string PngBase64,
    string PngSha256,
    int PngByteLength);
