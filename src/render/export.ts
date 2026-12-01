/**
 * Export on iOS and Android (DESIGN.md, Editor: "Share, PNG · SVG · PDF, Print").
 *
 * - SVG: bwip-js's SVG as it is.
 * - PNG: rasterised in plain TypeScript (src/core/png.ts) at a whole-number scale, at least
 *   1024 px on the longer side. Hermes has no canvas, and bwip-js's own React Native PNG
 *   path needs a zlib package; drawing bars and modules on whole pixels from the same SVG keeps
 *   the PNG crisp, identical across platforms and testable (the tests decode it with zxing).
 * - PDF: a one-page vector PDF (src/core/pdf.ts) at the code's nominal size.
 * - Print: expo-print with an HTML page around the SVG.
 *
 * Files go to the cache directory and are shared through the system share sheet.
 */
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import { codePdf, codePng, utf8Encode } from '@/core';

import {
  exportFilename,
  MIME_TYPES,
  printHtml,
  renderOrThrow,
  UTIS,
  type ExportedFile,
  type ExportKind,
  type ExportSource,
} from './export-shared';

/** The file's bytes for an export kind. Throws with the render's message on bad input. */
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

/** Writes the code to a file in the cache directory. */
export async function exportCode(
  source: ExportSource,
  kind: ExportKind,
  pngSize?: number
): Promise<ExportedFile> {
  const bytes = exportBytes(source, kind, pngSize);
  const filename = exportFilename(source, kind);
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  return { uri: file.uri, filename, mimeType: MIME_TYPES[kind] };
}

/** Exports, then opens the share sheet (Save Image, AirDrop, Files…). */
export async function shareCode(source: ExportSource, kind: ExportKind = 'png'): Promise<void> {
  const file = await exportCode(source, kind);
  await Sharing.shareAsync(file.uri, {
    mimeType: file.mimeType,
    UTI: UTIS[kind],
    dialogTitle: file.filename,
  });
}

/** Opens the system print dialog with the code. */
export async function printCode(source: ExportSource): Promise<void> {
  await Print.printAsync({ html: printHtml(source) });
}
