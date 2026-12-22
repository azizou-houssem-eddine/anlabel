/**
 * Custom Font Embedding & FontFace Loader for .lblz Archives (WS3)
 */
import JSZip from 'jszip';

export interface EmbeddedFontAsset {
  familyName: string;
  fileName: string;
  data: Uint8Array;
}

export function packFontsIntoZip(zip: JSZip, fonts: EmbeddedFontAsset[]): string[] {
  const paths: string[] = [];
  for (const font of fonts) {
    const safeName = font.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const entryPath = `fonts/${safeName}`;
    zip.file(entryPath, font.data);
    paths.push(entryPath);
  }
  return paths;
}

export async function loadEmbeddedFontsFromZip(zip: JSZip): Promise<string[]> {
  const loaded: string[] = [];
  const fontEntries = Object.values(zip.files).filter(
    (f) => !f.dir && f.name.startsWith('fonts/') && /\.(ttf|otf|woff2?)$/i.test(f.name)
  );

  for (const entry of fontEntries) {
    const baseName = entry.name.split('/').pop() || 'CustomFont';
    const familyName = baseName.replace(/\.(ttf|otf|woff2?)$/i, '');
    const bytes = await entry.async('uint8array');

    if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
      try {
        const face = new FontFace(familyName, bytes as BufferSource);
        await face.load();
        document.fonts.add(face);
      } catch (err) {
        console.warn(`Failed to register embedded font '${familyName}':`, err);
      }
    }
    loaded.push(familyName);
  }

  return loaded;
}
