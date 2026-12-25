/**
 * Wi-Fi network configuration: "WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;"
 * (the ZXing format, also used by the Wi-Fi Alliance's WPA3 spec). Values escape \ ; , : " with
 * a backslash; an SSID or password may be wrapped in double quotes.
 */
import type { ParsedContent } from './types';
import { Fields, Spans, terminatorStart } from './util';

export type WifiSecurity = 'WPA' | 'WPA2' | 'WPA3' | 'WEP' | 'nopass' | 'WPA2-EAP';

export interface WifiData {
  ssid: string;
  password: string;
  /** As written in the payload's T field, normalised; 'nopass' when absent. */
  security: WifiSecurity | string;
  hidden: boolean;
  /** WPA2-Enterprise extras. */
  eap?: { method?: string; identity?: string; anonymousIdentity?: string; phase2?: string };
  /** R: transition-disable flags (WPA3). */
  transitionDisable?: string;
  /** The payload had no T field, so the security was inferred from the password. */
  securityInferred?: boolean;
}

const PREFIX = /^WIFI:/i;

interface Pair {
  key: string;
  value: string;
  keyStart: number;
  valueStart: number;
  valueEnd: number;
}

function unescapeValue(raw: string): string {
  let v = raw;
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
  return v.replace(/\\(.)/g, '$1');
}

function pairs(text: string, start: number): Pair[] {
  const out: Pair[] = [];
  let i = start;
  while (i < text.length) {
    if (text[i] === ';') {
      i++;
      continue;
    }
    const colon = text.indexOf(':', i);
    if (colon < 0) break;
    const key = text.slice(i, colon);
    let j = colon + 1;
    while (j < text.length && text[j] !== ';') {
      if (text[j] === '\\') j++;
      j++;
    }
    const valueEnd = Math.min(j, text.length);
    out.push({
      key,
      value: text.slice(colon + 1, valueEnd),
      keyStart: i,
      valueStart: colon + 1,
      valueEnd,
    });
    i = valueEnd + 1;
  }
  return out;
}

function normaliseSecurity(t: string): WifiSecurity | string {
  const u = t.trim().toUpperCase();
  if (u === '' || u === 'NOPASS' || u === 'NONE' || u === 'OPEN') return 'nopass';
  if (u === 'SAE' || u === 'WPA3') return 'WPA3';
  if (u === 'WPA2') return 'WPA2';
  if (u === 'WPA') return 'WPA';
  if (u === 'WEP') return 'WEP';
  if (u === 'WPA2-EAP' || u === 'EAP') return 'WPA2-EAP';
  return t;
}

/** Display text for a security value, as the Editor's picker shows it. */
export function securityLabel(security: string): string {
  switch (security) {
    case 'WPA':
      return 'WPA/2/3';
    case 'WPA2':
      return 'WPA2';
    case 'WPA3':
      return 'WPA3';
    case 'WEP':
      return 'WEP';
    case 'WPA2-EAP':
      return 'WPA2 Enterprise';
    case 'nopass':
      return 'None';
    default:
      return security;
  }
}

export function parseWifi(text: string): { data: WifiData; spans: Spans } | null {
  if (!PREFIX.test(text)) return null;
  const spans = new Spans().key(0, 5);
  const data: WifiData = { ssid: '', password: '', security: 'nopass', hidden: false };
  let hasSsid = false;
  let hasType = false;
  for (const p of pairs(text, 5)) {
    const key = p.key.toUpperCase();
    const value = unescapeValue(p.value);
    const secret = key === 'P';
    spans.key(p.keyStart, p.valueStart).value(p.valueStart, p.valueEnd, secret);
    if (p.valueEnd < text.length) spans.punct(p.valueEnd, p.valueEnd + 1);
    switch (key) {
      case 'S':
        data.ssid = value;
        hasSsid = true;
        break;
      case 'P':
        data.password = value;
        break;
      case 'T':
        data.security = normaliseSecurity(value);
        hasType = true;
        break;
      case 'H':
        data.hidden = /^(true|1|yes)$/i.test(value);
        break;
      case 'E':
        data.eap = { ...data.eap, method: value };
        break;
      case 'I':
        data.eap = { ...data.eap, identity: value };
        break;
      case 'A':
        data.eap = { ...data.eap, anonymousIdentity: value };
        break;
      case 'PH2':
        data.eap = { ...data.eap, phase2: value };
        break;
      case 'R':
        data.transitionDisable = value;
        break;
      default:
        break;
    }
  }
  // A trailing ";;" terminator.
  const tail = terminatorStart(text);
  if (tail >= 0) spans.punct(tail, text.length);
  if (!hasSsid) return null;
  if (!hasType && data.password !== '') {
    data.security = 'WPA';
    data.securityInferred = true;
  }
  return { data, spans };
}

export function wifiContent(text: string): ParsedContent | null {
  const parsed = parseWifi(text);
  if (!parsed) return null;
  const { data } = parsed;
  const fields = new Fields()
    .add('ssid', 'Network', data.ssid, { copyable: true })
    .add('password', 'Password', data.password, { secret: true, copyable: true })
    .add('security', 'Security', securityLabel(data.security), {
      ...(data.securityInferred ? { note: 'inferred' } : {}),
    })
    .add('hidden', 'Hidden network', data.hidden ? 'Yes' : 'No')
    .add('eap', 'EAP method', data.eap?.method)
    .add('identity', 'Identity', data.eap?.identity, { copyable: true })
    .add('anonymousIdentity', 'Anonymous identity', data.eap?.anonymousIdentity)
    .add('phase2', 'Phase 2', data.eap?.phase2);
  return {
    type: 'wifi',
    label: 'Wi-Fi network',
    fields: fields.list,
    spans: dedupe(parsed.spans.list),
    primaryAction: { kind: 'join-wifi', label: 'Join this network', short: 'Join' },
  };
}

function dedupe<T extends { start: number; end: number }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((s) => {
    const k = `${s.start}:${s.end}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function escapeValue(v: string): string {
  return v.replace(/([\\;,:"])/g, '\\$1');
}

/** Builds the payload: "WIFI:T:WPA;S:…;P:…;H:true;;" (H only when hidden). */
export function encodeWifi(data: WifiData): string {
  const parts = [
    `T:${data.security === 'nopass' ? 'nopass' : data.security}`,
    `S:${escapeValue(data.ssid)}`,
  ];
  if (data.security !== 'nopass' && data.password !== '')
    parts.push(`P:${escapeValue(data.password)}`);
  if (data.eap?.method) parts.push(`E:${escapeValue(data.eap.method)}`);
  if (data.eap?.anonymousIdentity) parts.push(`A:${escapeValue(data.eap.anonymousIdentity)}`);
  if (data.eap?.identity) parts.push(`I:${escapeValue(data.eap.identity)}`);
  if (data.eap?.phase2) parts.push(`PH2:${escapeValue(data.eap.phase2)}`);
  if (data.hidden) parts.push('H:true');
  return `WIFI:${parts.join(';')};;`;
}
