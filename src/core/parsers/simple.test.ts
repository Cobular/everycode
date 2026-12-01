import { highlightSegments } from '../bytes';
import type { ParsedContent } from './types';
import {
  emailContent,
  encodeGeo,
  encodeMailto,
  encodeSms,
  encodeTel,
  geoContent,
  otpauthContent,
  parseEmail,
  parseGeo,
  parseOtpauth,
  parseSms,
  smsContent,
  telContent,
} from './uris';
import { hostAndPath, parseUrl, urlContent } from './url';
import { encodeWifi, parseWifi, securityLabel, wifiContent } from './wifi';

const values = (p: ParsedContent | null) =>
  Object.fromEntries((p?.fields ?? []).map((f) => [f.key, f.value]));

/** The text covered by spans of a role, in order. */
const spanTexts = (text: string, p: ParsedContent | null, role: string) =>
  (p?.spans ?? []).filter((s) => s.role === role).map((s) => text.slice(s.start, s.end));

describe('Wi-Fi', () => {
  const text = 'WIFI:T:WPA;S:Hollow Oak Guest;P:sourdough-starter;H:false;;';

  it('parses the design canvas network', () => {
    const p = wifiContent(text);
    expect(p?.type).toBe('wifi');
    expect(p?.label).toBe('Wi-Fi network');
    expect(values(p)).toEqual({
      ssid: 'Hollow Oak Guest',
      password: 'sourdough-starter',
      security: 'WPA/2/3',
      hidden: 'No',
    });
    expect(p?.fields.find((f) => f.key === 'password')?.secret).toBe(true);
    expect(p?.primaryAction).toMatchObject({ kind: 'join-wifi', short: 'Join' });
    expect(spanTexts(text, p, 'key')).toEqual(['WIFI:', 'T:', 'S:', 'P:', 'H:']);
    expect(spanTexts(text, p, 'value')).toContain('Hollow Oak Guest');
    const segs = highlightSegments(text, p!.spans);
    expect(segs.find((s) => s.secret)?.text).toBe('sourdough-starter');
  });

  it('unescapes \\; \\: \\" \\\\ and quoted values', () => {
    const p = parseWifi('WIFI:S:My\\;Net\\:work;T:WPA2;P:pa\\"ss\\\\word;H:true;;');
    expect(p?.data).toMatchObject({
      ssid: 'My;Net:work',
      password: 'pa"ss\\word',
      security: 'WPA2',
      hidden: true,
    });
    expect(parseWifi('WIFI:S:"12345";T:WPA;P:"abc";;')?.data.ssid).toBe('12345');
  });

  it('reads WEP, open, WPA3/SAE and enterprise networks', () => {
    expect(parseWifi('WIFI:T:WEP;S:OldRouter;P:0123456789;;')?.data.security).toBe('WEP');
    expect(values(wifiContent('wifi:T:nopass;S:Cafe Free WiFi;;')).security).toBe('None');
    expect(parseWifi('WIFI:T:SAE;S:HomeNet;P:correct horse;R:1;;')?.data).toMatchObject({
      security: 'WPA3',
      transitionDisable: '1',
    });
    const eap = wifiContent(
      'WIFI:T:WPA2-EAP;S:eduroam;E:PEAP;PH2:MSCHAPV2;A:anonymous@uni.edu;I:student@uni.edu;P:secret;;'
    );
    expect(values(eap)).toMatchObject({
      security: 'WPA2 Enterprise',
      eap: 'PEAP',
      identity: 'student@uni.edu',
      phase2: 'MSCHAPV2',
    });
  });

  it('labels security inferred from a password when T is missing', () => {
    const p = wifiContent('WIFI:S:Attic;P:hunter22;;');
    expect(p?.fields.find((f) => f.key === 'security')).toMatchObject({
      value: 'WPA/2/3',
      note: 'inferred',
    });
    expect(wifiContent('WIFI:T:WPA;P:nossid;;')).toBeNull();
    expect(wifiContent('MECARD:N:x;;')).toBeNull();
    expect(securityLabel('WPA3')).toBe('WPA3');
    expect(securityLabel('ODD')).toBe('ODD');
  });

  it('round-trips through the encoder', () => {
    const data = { ssid: 'Café; "Guest"', password: 'p:a,s\\s', security: 'WPA', hidden: true };
    const encoded = encodeWifi(data);
    expect(encoded).toBe('WIFI:T:WPA;S:Café\\; \\"Guest\\";P:p\\:a\\,s\\\\s;H:true;;');
    expect(parseWifi(encoded)?.data).toMatchObject(data);
    expect(encodeWifi({ ssid: 'Open', password: '', security: 'nopass', hidden: false })).toBe(
      'WIFI:T:nopass;S:Open;;'
    );
  });
});

describe('URL', () => {
  it('parses links with paths, ports and queries', () => {
    const text = 'https://www.example.com:8443/menu/today?table=12#top';
    const p = urlContent(text);
    expect(values(p)).toEqual({ url: text, host: 'www.example.com', path: '/menu/today' });
    expect(spanTexts(text, p, 'key')).toEqual(['www.example.com']);
    expect(p?.primaryAction).toMatchObject({ kind: 'open-url', target: text });
    expect(hostAndPath(parseUrl(text)!.data)).toBe('example.com/menu/today');
  });

  it('infers https for bare www hosts and says so', () => {
    const p = urlContent('www.gs1.org/standards');
    expect(p?.fields[0]).toMatchObject({
      value: 'https://www.gs1.org/standards',
      note: 'https inferred',
    });
  });

  it('rejects other schemes and non-links', () => {
    expect(urlContent('ftp://example.com/file')).toBeNull();
    expect(urlContent('hello world')).toBeNull();
    expect(urlContent(' https://example.com')).toBeNull();
    expect(urlContent('https://exa mple.com')).toBeNull();
  });
});

describe('tel, geo, sms, email, otpauth', () => {
  it('tel:', () => {
    const p = telContent('tel:+1-201-555-0123');
    expect(values(p)).toEqual({ number: '+1-201-555-0123' });
    expect(p?.primaryAction?.target).toBe('tel:+1-201-555-0123');
    expect(telContent('tel:abc')).toBeNull();
    expect(encodeTel('+44 20 7946 0958')).toBe('tel:+442079460958');
  });

  it('geo: with altitude, uncertainty and query', () => {
    const p = geoContent('geo:37.786971,-122.399677,15;u=35?q=Moscone%20Center');
    expect(values(p)).toEqual({
      place: 'Moscone Center',
      coordinates: '37.786971, -122.399677',
      altitude: '15 m',
      uncertainty: '35 m',
    });
    expect(parseGeo('geo:91,0')).toBeNull();
    const data = { latitude: 51.5007, longitude: -0.1246, query: 'Big Ben' };
    expect(parseGeo(encodeGeo(data))?.data).toMatchObject(data);
  });

  it('sms: and SMSTO:', () => {
    expect(parseSms('SMSTO:+15555550123:Running 10 min late')?.data).toEqual({
      recipients: ['+15555550123'],
      body: 'Running 10 min late',
    });
    expect(parseSms('sms:+15555550123,+15555550199?body=Gate%20B12')?.data).toEqual({
      recipients: ['+15555550123', '+15555550199'],
      body: 'Gate B12',
    });
    expect(values(smsContent('smsto:+447700900123'))).toEqual({ to: '+447700900123' });
    const data = { recipients: ['+15555550123'], body: 'See you at 7?' };
    expect(parseSms(encodeSms(data))?.data).toEqual(data);
    expect(parseSms('hello')).toBeNull();
  });

  it('mailto: and MATMSG:', () => {
    const mailto =
      'mailto:jane@example.com?cc=ops@example.com&bcc=log@example.com&subject=Order%20%23123&body=Hi%20there';
    expect(values(emailContent(mailto))).toEqual({
      to: 'jane@example.com',
      cc: 'ops@example.com',
      bcc: 'log@example.com',
      subject: 'Order #123',
      body: 'Hi there',
    });
    const matmsg = 'MATMSG:TO:jane@example.com;SUB:Hello\\; again;BODY:See you soon;;';
    expect(parseEmail(matmsg)?.data).toMatchObject({
      to: ['jane@example.com'],
      subject: 'Hello; again',
      body: 'See you soon',
    });
    expect(values(emailContent('jane@example.com'))).toEqual({ to: 'jane@example.com' });
    const data = { to: ['a@b.co'], subject: 'Hi & bye', body: 'Line 1\nLine 2' };
    expect(parseEmail(encodeMailto(data))?.data).toMatchObject(data);
    expect(emailContent('MATMSG:;;')).toBeNull();
  });

  it('otpauth:// masks the secret in fields and spans', () => {
    const text =
      'otpauth://totp/Example:alice@google.com?secret=JBSWY3DPEHPK3PXP&issuer=Example&algorithm=SHA256&digits=8&period=60';
    const p = otpauthContent(text);
    expect(values(p)).toEqual({
      issuer: 'Example',
      account: 'alice@google.com',
      secret: 'JBSWY3DPEHPK3PXP',
      type: 'Time-based (TOTP)',
      algorithm: 'SHA256',
      digits: '8',
      period: '60 s',
    });
    expect(p?.fields.find((f) => f.key === 'secret')?.secret).toBe(true);
    const secretSpan = p!.spans.find((s) => s.secret)!;
    expect(text.slice(secretSpan.start, secretSpan.end)).toBe('JBSWY3DPEHPK3PXP');
    expect(parseOtpauth('otpauth://hotp/Bank?secret=abc&counter=7')?.data).toMatchObject({
      type: 'hotp',
      account: 'Bank',
      counter: 7,
      secret: 'ABC',
    });
    expect(parseOtpauth('otpauth://totp/NoSecret')).toBeNull();
  });
});
