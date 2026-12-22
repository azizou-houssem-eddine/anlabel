/**
 * Canvas Thumbnail Generation Service
 * Renders pristine label graphics to 256px maximum dimension PNG.
 * Isolates label boundary and suppresses adorners/grid/guides.
 */

import Konva from 'konva';
import { LabelTemplate } from '../canvas/types';
import { mmToScreenPx } from '../canvas/coordinates';
import { MINIMAL_PNG_BYTES } from './lblzPackage';

/**
 * Captures the visual state of the Konva stage, isolating the label boundary.
 * Produces a crisp 256px maximum dimension PNG Blob with valid PNG magic bytes.
 */
export async function captureCanvasThumbnail(
  stage: Konva.Stage | null | undefined,
  template: LabelTemplate,
  targetMaxDimPx: number = 256
): Promise<Blob> {
  const fallbackBlob = new Blob([MINIMAL_PNG_BYTES], { type: 'image/png' });

  if (!stage || typeof stage.getLayers !== 'function') {
    return fallbackBlob;
  }

  try {
    const labelWidthPx = Math.max(1, mmToScreenPx(template.widthMm || 50));
    const labelHeightPx = Math.max(1, mmToScreenPx(template.heightMm || 25));

    // Compute scale factor such that the longest edge equals targetMaxDimPx
    const maxDim = Math.max(labelWidthPx, labelHeightPx);
    const pixelRatio = Math.max(0.01, targetMaxDimPx / maxDim);

    const layers = stage.getLayers();
    // In KonvaCanvas: layer 0 = background/roll layer, layer 1 = content, layer 2 = adorner
    const contentLayer = layers.length > 1 ? layers[1] : layers[0];
    const adornerLayer = layers.length > 2 ? layers[2] : null;

    // Temporarily hide adorners/selection handles
    const prevAdornerVisible = adornerLayer ? adornerLayer.visible() : true;
    if (adornerLayer) adornerLayer.visible(false);

    try {
      const dataUrl = contentLayer.toDataURL({
        x: 0,
        y: 0,
        width: labelWidthPx,
        height: labelHeightPx,
        pixelRatio,
        mimeType: 'image/png',
      });

      if (!dataUrl || !dataUrl.startsWith('data:image/png')) {
        return fallbackBlob;
      }

      const response = await fetch(dataUrl);
      return await response.blob();
    } finally {
      if (adornerLayer) adornerLayer.visible(prevAdornerVisible);
    }
  } catch (err) {
    console.warn('captureCanvasThumbnail error, falling back to minimal valid PNG:', err);
    return fallbackBlob;
  }
}
