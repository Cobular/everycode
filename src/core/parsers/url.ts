/** Web links: http(s) URLs, plus "www." hosts without a scheme (labelled as inferred). */
import type { ParsedContent } from './types';
import { Fields, percentDecode, Spans } from './util';

export interface UrlData {
  /** The URL to open: the text itself, or https:// + text for a bare "www." host. */
  href: string;
  scheme: string;
  host: string;
  port?: string;
  path: string;
  query: string;
  fragment: string;
  /** The scheme was added to a bare "www." host. */
  inferredScheme: boolean;
}

const URL_RE =
  /^([a-z][a-z0-9+.-]*):\/\/(?:([^@/?#\s]*)@)?(\[[0-9a-f:.]+\]|[^:/?#\s]+)(?::(\d{1,5}))?(\/[^?#\s]*)?(?:\?([^#\s]*))?(?:#(\S*))?$/i;

const WEB_SCHEMES = new Set(['http', 'https']);

export function parseUrl(text: string): { data: UrlData; spans: Spans } | null {
  const trimmed = text.trim();
  if (trimmed !== text) return null;
  let m = URL_RE.exec(text);
  let inferred = false;
  if (!m && /^www\.[^\s/]+\.[^\s/]+/i.test(text)) {
    m = URL_RE.exec(`https://${text}`);
    inferred = true;
  }
  if (!m) return null;
  const scheme = m[1].toLowerCase();
  if (!WEB_SCHEMES.has(scheme)) return null;
  const host = m[3];
  if (!/^(\[.*\]|[a-z0-9-]+(\.[a-z0-9-]+)*\.?|[^\x00-\x7f.]+(\.[^.]+)*)$/i.test(host)) return null;
  const spans = new Spans();
  const schemeEnd = m[1].length + 3;
  if (!inferred) spans.punct(0, schemeEnd);
  const hostStart = text.indexOf(host, inferred ? 0 : schemeEnd);
  spans.key(hostStart, hostStart + host.length);
  const after = hostStart + host.length + (m[4] ? m[4].length + 1 : 0);
  if (after < text.length) spans.value(after, text.length);
  return {
    data: {
      href: inferred ? `https://${text}` : text,
      scheme,
      host: host.toLowerCase(),
      port: m[4],
      path: m[5] ?? '',
      query: m[6] ?? '',
      fragment: m[7] ?? '',
      inferredScheme: inferred,
    },
    spans,
  };
}

/** "example.com/menu/today" — host without "www." and the decoded path, for names. */
export function hostAndPath(data: UrlData): string {
  const host = data.host.replace(/^www\./, '');
  const path = percentDecode(data.path).replace(/\/+$/, '');
  return host + path;
}

export function urlContent(text: string): ParsedContent | null {
  const parsed = parseUrl(text);
  if (!parsed) return null;
  const { data } = parsed;
  const fields = new Fields()
    .add('url', 'Link', data.href, {
      copyable: true,
      ...(data.inferredScheme ? { note: 'https inferred' } : {}),
    })
    .add('host', 'Host', data.host)
    .add('path', 'Path', data.path.length > 1 ? percentDecode(data.path) : '');
  return {
    type: 'url',
    label: 'Link',
    fields: fields.list,
    spans: parsed.spans.list,
    primaryAction: { kind: 'open-url', label: 'Open link', short: 'Open', target: data.href },
  };
}
