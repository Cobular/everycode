/**
 * PDF export: the code as vector paths on a page of its own size, written in plain TypeScript
 * so it is identical on iOS, Android and the web (expo-print cannot write files on the web).
 * bwip-js points are PDF points, so the code prints at its nominal size.
 */
import { latin1Encode } from './bytes';
import { renderCode, type RenderFailure, type RenderInput } from './render';
import { parseBwipSvg, type Vec2, type Segment } from './vector';

const fmt = (n: number) => {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};

const rgb = (hex: string) =>
  [0, 2, 4].map((i) => fmt(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');

function pathOps(segments: readonly Segment[], height: number): string {
  // PDF's y axis points up; the SVG's points down.
  const p = ([x, y]: Vec2) => `${fmt(x)} ${fmt(height - y)}`;
  return segments
    .map((s) => {
      switch (s.type) {
        case 'M':
          return `${p(s.to)} m`;
        case 'L':
          return `${p(s.to)} l`;
        case 'C':
          return `${p(s.c1)} ${p(s.c2)} ${p(s.to)} c`;
        default:
          return 'h';
      }
    })
    .join('\n');
}

/** The content stream for a bwip-js SVG drawn at scale 1. */
export function svgToPdfContent(svg: string): { content: string; width: number; height: number } {
  const code = parseBwipSvg(svg);
  const { width, height } = code;
  const ops: string[] = [];
  if (code.background) {
    ops.push(`${rgb(code.background)} rg`, `0 0 ${fmt(width)} ${fmt(height)} re f`);
  }
  for (const shape of code.shapes) {
    const fill = shape.rule === 'evenodd' ? 'f*' : 'f';
    if (shape.clip) {
      ops.push('q', pathOps(shape.clip, height), 'W n');
    }
    ops.push(`${rgb(shape.color)} rg`, pathOps(shape.segments, height), fill);
    if (shape.clip) ops.push('Q');
  }
  return { content: ops.join('\n'), width, height };
}

/** A one-page PDF 1.4 file around a content stream. */
export function buildPdf(
  content: string,
  width: number,
  height: number,
  title = 'Code'
): Uint8Array {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, '?');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(width)} ${fmt(height)}] /Contents 4 0 R /Resources << >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    `<< /Title (${esc(title)}) /Producer (Everycode) >>`,
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return latin1Encode(out);
}

export interface CodePdf {
  ok: true;
  pdf: Uint8Array;
  /** Page size in points. */
  width: number;
  height: number;
}

/** Draws a code as a one-page vector PDF at its nominal size. */
export function codePdf(input: RenderInput, title?: string): CodePdf | RenderFailure {
  const rendered = renderCode({ ...input, options: { ...(input.options ?? {}), scale: 1 } });
  if (!rendered.ok) return rendered;
  const { content, width, height } = svgToPdfContent(rendered.svg);
  return { ok: true, pdf: buildPdf(content, width, height, title), width, height };
}
