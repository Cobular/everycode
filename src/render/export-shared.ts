/** Export pieces both platforms share: file names, MIME types, the print page. */
import {
  displayName,
  getFormat,
  renderCode,
  storedRenderInput,
  type Code,
  type RenderInput,
  type RenderedCode,
} from '@/core';

export type ExportKind = 'png' | 'svg' | 'pdf';

/** What to export: a render input plus the name used for the file and the print caption. */
export interface ExportSource extends RenderInput {
  name?: string;
}

export interface ExportedFile {
  /** file:// URI on native; an object URL on web (revoked shortly after the download). */
  uri: string;
  filename: string;
  mimeType: string;
}

export const MIME_TYPES: Record<ExportKind, string> = {
  png: 'image/png',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
};

/** iOS share sheet types. */
export const UTIS: Record<ExportKind, string> = {
  png: 'public.png',
  svg: 'public.svg-image',
  pdf: 'com.adobe.pdf',
};

/** An export source for a stored code, named by its display name. */
export function exportSourceFromCode(code: Code): ExportSource {
  return { ...storedRenderInput(code), name: displayName(code) };
}

/** A safe file name: "Hollow Oak Guest.png". */
export function exportFilename(source: ExportSource, kind: ExportKind): string {
  const base =
    (source.name ?? '')
      .replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60)
      .replace(/^\.+/, '') || `${getFormat(source.format)?.name ?? 'Code'}`;
  return `${base}.${kind}`;
}

/** Renders or throws with the render's message. */
export function renderOrThrow(source: ExportSource): RenderedCode {
  const result = renderCode(source);
  if (!result.ok) throw new Error(result.message);
  return result;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * A page that prints one code, centred, on white: 2D codes 60 mm wide, 1D, stacked and
 * postal codes 90 mm, never wider than the page. The name, if any, goes underneath.
 */
export function printHtml(source: ExportSource): string {
  const rendered = renderOrThrow({ ...source, options: { ...(source.options ?? {}), scale: 1 } });
  const shape = getFormat(source.format)?.shape;
  const widthMm = shape === 'matrix' ? 60 : 90;
  const caption = source.name?.trim() ? `<p>${escapeHtml(source.name.trim())}</p>` : '';
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(source.name?.trim() || 'Code')}</title>
<style>
  @page { margin: 15mm; }
  html, body { margin: 0; background: #fff; color: #000; }
  body { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 90vh; font-family: -apple-system, system-ui, sans-serif; }
  svg { width: ${widthMm}mm; max-width: 100%; height: auto; }
  p { margin: 6mm 0 0; font-size: 11pt; }
</style></head>
<body>${rendered.svg}${caption}</body></html>`;
}
