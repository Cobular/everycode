/**
 * Export on the web: SVG and PDF as on native (src/core), PNG through a canvas, downloads
 * through an object URL, Share through the Web Share API where it can share files, and Print
 * through a hidden iframe so only the code prints.
 */
import { codePdf, codePng, pngScale, utf8Encode } from '@/core';

import {
  exportFilename,
  MIME_TYPES,
  printHtml,
  renderOrThrow,
  type ExportedFile,
  type ExportKind,
  type ExportSource,
} from './export-shared';

/** PNG through a canvas at a whole-number scale; falls back to the pure-TypeScript encoder. */
async function canvasPng(source: ExportSource, pngSize?: number): Promise<Blob> {
  const probe = renderOrThrow({ ...source, options: { ...(source.options ?? {}), scale: 1 } });
  const scale = pngScale(probe.width, probe.height, pngSize);
  const rendered = renderOrThrow({ ...source, options: { ...(source.options ?? {}), scale } });
  try {
    const url = URL.createObjectURL(new Blob([rendered.svg], { type: MIME_TYPES.svg }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = rendered.width;
      canvas.height = rendered.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No canvas');
      ctx.drawImage(img, 0, 0, rendered.width, rendered.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, MIME_TYPES.png));
      if (!blob) throw new Error('No PNG');
      return blob;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    const png = codePng(source, pngSize);
    if (!png.ok) throw new Error(png.message);
    return new Blob([png.png as Uint8Array<ArrayBuffer>], { type: MIME_TYPES.png });
  }
}

async function exportBlob(source: ExportSource, kind: ExportKind, pngSize?: number): Promise<Blob> {
  if (kind === 'png') return canvasPng(source, pngSize);
  if (kind === 'svg') {
    const bytes = utf8Encode(renderOrThrow(source).svg);
    return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: MIME_TYPES.svg });
  }
  const pdf = codePdf(source, source.name);
  if (!pdf.ok) throw new Error(pdf.message);
  return new Blob([pdf.pdf as Uint8Array<ArrayBuffer>], { type: MIME_TYPES.pdf });
}

/** The file's bytes for an export kind (PNG here is the pure-TypeScript one). */
export function exportBytes(source: ExportSource, kind: ExportKind, pngSize?: number): Uint8Array {
  if (kind === 'svg') return utf8Encode(renderOrThrow(source).svg);
  if (kind === 'png') {
    const png = codePng(source, pngSize);
    if (!png.ok) throw new Error(png.message);
    return png.png;
  }
  const pdf = codePdf(source, source.name);
  if (!pdf.ok) throw new Error(pdf.message);
  return pdf.pdf;
}

function download(blob: Blob, filename: string): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return url;
}

/** Downloads the code as a file. */
export async function exportCode(
  source: ExportSource,
  kind: ExportKind,
  pngSize?: number
): Promise<ExportedFile> {
  const blob = await exportBlob(source, kind, pngSize);
  const filename = exportFilename(source, kind);
  return { uri: download(blob, filename), filename, mimeType: MIME_TYPES[kind] };
}

/** Shares the file where the browser can (mobile Safari, Chrome on Android), else downloads it. */
export async function shareCode(source: ExportSource, kind: ExportKind = 'png'): Promise<void> {
  const blob = await exportBlob(source, kind);
  const filename = exportFilename(source, kind);
  const file = new File([blob], filename, { type: MIME_TYPES[kind] });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: source.name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  download(blob, filename);
}

/** Prints only the code, from a hidden iframe. */
export async function printCode(source: ExportSource): Promise<void> {
  const html = printHtml(source);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) throw new Error('Cannot print');
    doc.open();
    doc.write(html);
    doc.close();
    await new Promise((r) => setTimeout(r, 50));
    win.focus();
    win.print();
  } finally {
    setTimeout(() => frame.remove(), 1000);
  }
}
