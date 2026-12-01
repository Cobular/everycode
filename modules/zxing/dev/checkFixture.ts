// Dev-only: decodes one fixture image and checks it against what the reader must report.
// Shared by the native and web test screens.
import { Asset } from 'expo-asset';

import type { DecodeOptions, ScanResult } from '@/core/scan-result';

import type { ZxingFixture } from '../fixtures/fixtures';

export interface Outcome {
  id: string;
  pass: boolean;
  detail: string;
}

export async function checkFixture(
  fixture: ZxingFixture,
  decode: (uri: string, options?: DecodeOptions) => Promise<ScanResult[]>
): Promise<Outcome> {
  try {
    const [asset] = await Asset.loadAsync(fixture.image);
    const uri = asset?.localUri ?? asset?.uri;
    if (!uri) return { id: fixture.id, pass: false, detail: 'no local asset' };
    const results = await decode(uri, fixture.options);
    const first = results[0];
    if (!first) return { id: fixture.id, pass: false, detail: 'nothing decoded' };
    const problems = [
      first.format !== fixture.format && `format ${first.format}`,
      first.text !== fixture.text && `text ${JSON.stringify(first.text)}`,
      fixture.contentType !== undefined &&
        first.contentType !== fixture.contentType &&
        `contentType ${first.contentType}`,
      fixture.hasECI !== undefined && first.hasECI !== fixture.hasECI && `hasECI ${first.hasECI}`,
      first.bytes.length === 0 && 'no bytes',
    ].filter(Boolean);
    return {
      id: fixture.id,
      pass: problems.length === 0,
      detail: problems.length ? problems.join(', ') : summarize(first),
    };
  } catch (e) {
    return { id: fixture.id, pass: false, detail: String(e) };
  }
}

export function summarize(r: ScanResult): string {
  const [tl, , br] = r.position;
  return [
    `${r.format} (${r.symbology}) ${r.symbologyIdentifier}`,
    `${r.contentType}${r.hasECI ? ' ECI' : ''} · ${r.bytes.length}/${r.bytesECI.length} B`,
    r.version && `v${r.version}`,
    r.ecLevel && `ec ${r.ecLevel}`,
    r.sequence && `seq ${r.sequence.index + 1}/${r.sequence.size}`,
    `${tl.x},${tl.y}–${br.x},${br.y} ${r.orientation}°`,
    JSON.stringify(r.extra),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** ScanResult as JSON, with bytes as hex so the raw payload is readable. */
export function scanResultJson(results: readonly ScanResult[]): string {
  return JSON.stringify(
    results,
    (_key, value: unknown) =>
      value instanceof Uint8Array
        ? Array.from(value, (b) => b.toString(16).padStart(2, '0')).join(' ')
        : value,
    2
  );
}
