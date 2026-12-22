/**
 * Universal Tiered File Dialog & Persistence Bridge
 * Tier 1: Tauri v2 Native IPC
 * Tier 2: Chromium File System Access API (showOpenFilePicker / showSaveFilePicker)
 * Tier 3: Standard Browser input[type=file] and Blob download anchor
 */

import { invoke } from '@tauri-apps/api/core';
import { packToLblzBlob, unpackLblzBlob, LblzLoadResult } from './lblzPackage';
import { LabelTemplate } from '../canvas/types';

export function isTauriEnvironment(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function openTemplateFileDialog(): Promise<LblzLoadResult | null> {
  // Tier 1: Tauri Native IPC (fail-closed on desktop; never fall back to browser pickers)
  if (isTauriEnvironment()) {
    const res = await invoke<{ bytes: number[]; path: string } | null>('open_template_file_dialog');
    if (!res || !res.bytes) {
      return null;
    }
    const uint8 = new Uint8Array(res.bytes);
    return await unpackLblzBlob(uint8);
  }

  // Tier 2: Chromium File System Access API
  if (typeof window !== 'undefined' && 'showOpenFilePicker' in window) {
    try {
      const [handle] = await (window as any).showOpenFilePicker({
        types: [
          {
            description: 'Label Templates (*.lblz, *.anlabel)',
            accept: {
              'application/x-lblz': ['.lblz'],
              'application/json': ['.anlabel', '.json'],
            },
          },
        ],
        multiple: false,
      });
      const file = await handle.getFile();
      const buffer = await file.arrayBuffer();
      return await unpackLblzBlob(buffer);
    } catch (err: any) {
      if (err.name === 'AbortError') return null;
      console.warn('showOpenFilePicker failed, falling back to input:', err);
    }
  }

  // Tier 3: Fallback HTML <input type="file">
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.lblz,.anlabel,.json';
    input.style.display = 'none';

    input.onchange = async () => {
      if (!input.files || input.files.length === 0) {
        resolve(null);
        return;
      }
      try {
        const file = input.files[0];
        const buffer = await file.arrayBuffer();
        const result = await unpackLblzBlob(buffer);
        resolve(result);
      } catch (e) {
        reject(e);
      } finally {
        input.remove();
      }
    };

    document.body.appendChild(input);
    input.click();
  });
}

export async function saveTemplateFileDialog(
  template: LabelTemplate,
  thumbnailBlob?: Blob | null,
  suggestedName?: string
): Promise<string | null> {
  const cleanName = (suggestedName || template.name || 'template').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const fileName = `${cleanName}.lblz`;
  const blob = await packToLblzBlob(template, thumbnailBlob);

  // Tier 1: Tauri Native IPC (fail-closed on desktop; never fall back to browser download)
  if (isTauriEnvironment()) {
    const buffer = await blob.arrayBuffer();
    const bytes = Array.from(new Uint8Array(buffer));
    const savedPath = await invoke<string | null>('save_template_file_dialog', {
      suggestedName: fileName,
      payload: bytes,
    });
    return savedPath ?? null;
  }

  // Tier 2: Chromium File System Access API
  if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: 'ANLAbel Archive (*.lblz)',
            accept: { 'application/x-lblz': ['.lblz'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return handle.name;
    } catch (err: any) {
      if (err.name === 'AbortError') return null;
      console.warn('showSaveFilePicker failed, falling back:', err);
    }
  }

  // Tier 3: Browser Download Fallback
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 500);

  return fileName;
}

/**
 * Opens a native picker for CSV/Excel data files on desktop and returns the file path
 * so the C# ANLAbel.PrintEngine sidecar can stream and watch it.
 */
export async function openDataFileDialog(): Promise<string | null> {
  if (!isTauriEnvironment()) {
    return null;
  }
  const path = await invoke<string | null>('open_data_file_dialog');
  return path ?? null;
}
