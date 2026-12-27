import { act } from 'react';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { createRoot } from 'test-renderer';

import { redirectSystemPath } from '@/app/+native-intent';
import { GOOGLE_CALENDAR, GOOGLE_CONTACTS, IOS_CONTACT } from '@/core/import-fixtures';
import { heldFileEvents } from '@/create/heldEvents';
import { takePendingImport } from '@/create/pendingImport';

import { heldSharedImages } from '@/scan/sharedImages';

import { onLeaving, received } from './arrivals';
import { ShareHost } from './ShareHost';

const SHARE = 'everycode://expo-sharing';
const VCF = 'content://com.android.contacts/contacts/as_vcard/0r1-2A4C';

type Payload = { shareType: string; value: string; mimeType?: string };
let mockPayloads: Payload[] = [];
const mockClear = jest.fn(() => {
  mockPayloads = [];
});
jest.mock('expo-sharing', () => ({
  getSharedPayloads: () => mockPayloads,
  clearSharedPayloads: () => mockClear(),
}));

/** Files by their URI. A promise is one that another app is still fetching. */
let mockFiles: Record<string, string | Buffer | Promise<string>> = {};
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    get exists() {
      return this.uri in mockFiles;
    }
    get size() {
      return (mockFiles[this.uri] as string).length;
    }
    get type() {
      return this.uri.endsWith('.png') ? 'image/png' : '';
    }
    async copy(to: { uri: string }) {
      if (!this.exists) throw new Error('No permission');
      mockFiles[to.uri] = await mockFiles[this.uri];
    }
    async text() {
      const bytes = await this.bytes();
      const { Platform: mockPlatform } = jest.requireActual('react-native');
      return new TextDecoder('utf-8', { fatal: mockPlatform.OS === 'ios' }).decode(bytes);
    }
    async bytes() {
      if (!this.exists) throw new Error('No such file');
      const file = await mockFiles[this.uri];
      return new Uint8Array(typeof file === 'string' ? Buffer.from(file) : file);
    }
    delete() {
      delete mockFiles[this.uri];
    }
  },
}));
const mockPush = jest.fn();
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
const mockReplace = jest.fn();
let mockPathname = '/library';
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => mockPathname,
}));
/** A screenshot, as the reader measures it; anything else is no image. */
jest.mock('../../modules/zxing', () => ({
  imageSize: async (uri: string) => {
    if (mockFiles[uri] !== 'screenshot') throw new Error('Could not read an image');
    return { width: 1080, height: 2340 };
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('./OverEverything', () => ({
  OverEverything: ({ children }: { children: React.ReactNode }) => children,
}));

const system = Platform.OS;
beforeEach(() => {
  jest.useFakeTimers();
  Platform.OS = 'android';
  mockPayloads = [];
  mockFiles = {};
  mockPathname = '/library';
  received();
  jest.clearAllMocks();
});
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((root) => root.unmount()));
  Platform.OS = system;
  jest.useRealTimers();
});

/** The import an Editor route opens with. */
const imported = (href: string | null) =>
  takePendingImport(new URL(href!, 'app://x').searchParams.get('import') ?? undefined);

const launch = (path: string) => redirectSystemPath({ path, initial: true });

async function running() {
  const root = createRoot();
  roots.push(root);
  await act(async () => root.render(<ShareHost />));
  return {
    said: () => root.container.queryAll((i) => i.type === 'Text').map((i) => i.children.join('')),
    /** How far the notice is from the bottom of the screen. */
    noticeBottom: () =>
      root.container
        .queryAll((i) => i.type === 'View')
        .map((i) => StyleSheet.flatten(i.props.style)?.bottom)
        .find((bottom) => bottom !== undefined),
    share: (path: string) =>
      act(async () => {
        expect(await redirectSystemPath({ path, initial: false })).toBeNull();
        await jest.advanceTimersByTimeAsync(0);
      }),
    wait: (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms)),
  };
}

it('leaves other links alone', () => {
  for (const path of ['everycode://library', '/code/7f3a', 'everycode://editor?type=wifi']) {
    expect(redirectSystemPath({ path, initial: true })).toBe(path);
    expect(redirectSystemPath({ path, initial: false })).toBe(path);
  }
});

describe('starting the app', () => {
  it('opens the Editor filled in, and forgets the share', async () => {
    mockPayloads = [{ shareType: 'url', value: 'https://hollowoak.example/menu' }];
    const href = await launch(SHARE);
    expect(href).toMatch(/^\/editor\?type=link&import=\w+$/);
    expect(imported(href)?.text).toBe('https://hollowoak.example/menu');
    expect(mockClear).toHaveBeenCalledTimes(1);
  });

  it('reads a shared contact and keeps no copy of it', async () => {
    mockFiles = { [VCF]: IOS_CONTACT };
    mockPayloads = [{ shareType: 'file', value: VCF, mimeType: 'text/x-vcard' }];
    expect(imported(await launch(SHARE))).toMatchObject({ type: 'contact' });
    expect(Object.keys(mockFiles)).toEqual([VCF]);
  });

  it('lists the events of a file opened with the app', async () => {
    const ics = 'content://media/external/downloads/31';
    mockFiles = { [ics]: GOOGLE_CALENDAR };
    expect(await launch(ics)).toBe('/editor/events?from=share');
    expect(heldFileEvents().map((c) => c.title)).toEqual(['Sourdough workshop', 'Another event']);
    expect(mockClear).not.toHaveBeenCalled();
  });

  it('deletes the Inbox copy iOS makes, and nothing else', async () => {
    Platform.OS = 'ios';
    const inbox = 'file:///private/var/mobile/Documents/Inbox/Adaeze%20Okafor.vcf';
    const other = 'file:///private/var/mobile/Documents/Adaeze.vcf';
    mockFiles = { [inbox]: IOS_CONTACT, [other]: IOS_CONTACT };
    expect(imported(await launch(inbox))?.type).toBe('contact');
    expect(imported(await launch(other))?.type).toBe('contact');
    expect(Object.keys(mockFiles)).toEqual([other]);
  });

  it.each(['android', 'ios'] as const)('reads a file that is not UTF-8 (%s)', async (os) => {
    Platform.OS = os;
    const uri = os === 'ios' ? 'file:///private/var/mobile/Documents/Inbox/a.vcf' : VCF;
    const card = 'BEGIN:VCARD\r\nVERSION:2.1\r\nN:Lindqvist;Zoë\r\nTEL:555-0142\r\nEND:VCARD\r\n';
    for (const file of [
      Buffer.from(card, 'latin1'),
      Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(card, 'utf16le')]),
    ]) {
      mockFiles = { [uri]: file };
      expect(imported(await launch(uri))?.text).toContain('N:Lindqvist;Zoë');
    }
  });

  it('opens on Scan and says why there is nothing to see', async () => {
    mockPayloads = [{ shareType: 'file', value: VCF, mimeType: 'text/x-vcard' }];
    expect(await launch(SHARE)).toBe('/');
    const app = await running();
    expect(app.said()).toEqual(['Can’t read that file']);
    await app.wait(3000);
    expect(app.said()).toEqual([]);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('does not hold the splash screen for a file that is slow to come', async () => {
    let fetched = (_: string) => {};
    mockFiles = { [VCF]: new Promise<string>((resolve) => (fetched = resolve)) };
    const starting = launch(VCF);
    await jest.advanceTimersByTimeAsync(1500);
    expect(await starting).toBe('/');
    const app = await running();
    await app.wait(400);
    expect(app.said()).toEqual(['Opening…']);
    fetched(IOS_CONTACT);
    await app.wait(0);
    expect(app.said()).toEqual([]);
    expect(imported(mockPush.mock.calls[0][0])?.type).toBe('contact');
  });
});

describe('while the app is open', () => {
  it('opens the Editor over the current screen', async () => {
    const app = await running();
    mockPayloads = [{ shareType: 'text', value: 'geo:37.7955,-122.3937' }];
    await app.share(SHARE);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(imported(mockPush.mock.calls[0][0])?.type).toBe('location');
    expect(app.said()).toEqual([]);
  });

  it('says it opened the first of several contacts', async () => {
    const app = await running();
    mockFiles = { [VCF]: GOOGLE_CONTACTS };
    mockPayloads = [{ shareType: 'file', value: VCF, mimeType: 'text/x-vcard' }];
    await app.share(SHARE);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(app.said()).toEqual(['First of 2 contacts']);
  });

  it('keeps its notice above the keyboard', async () => {
    const app = await running();
    await app.share(SHARE);
    expect(app.noticeBottom()).toBe(96);

    const keyboard = { isVisible: true, height: 336 } as ReturnType<typeof useKeyboardState>;
    const mocked = jest.mocked(useKeyboardState);
    const down = mocked.getMockImplementation();
    mocked.mockImplementation(((select: (s: typeof keyboard) => unknown) =>
      select(keyboard)) as typeof useKeyboardState);
    await app.share(SHARE);
    expect(app.noticeBottom()).toBe(352);
    mocked.mockImplementation(down);
  });

  it('says so when a share is empty', async () => {
    const app = await running();
    await app.share(SHARE);
    expect(app.said()).toEqual(['Nothing to open']);
    expect(mockPush).not.toHaveBeenCalled();
    await app.wait(1000);
    expect(announce).toHaveBeenCalledWith('Nothing to open');
  });

  it('opens only the newest, and does not clear one that came while it read', async () => {
    const app = await running();
    let fetched = (_: string) => {};
    mockFiles = { [VCF]: new Promise<string>((resolve) => (fetched = resolve)) };
    mockPayloads = [{ shareType: 'file', value: VCF, mimeType: 'text/x-vcard' }];
    await app.share(SHARE);
    mockPayloads = [{ shareType: 'text', value: 'Two loaves of rye, please' }];
    fetched(IOS_CONTACT);
    await app.wait(0);
    expect(mockClear).not.toHaveBeenCalled();
    mockPush.mockClear();
    await app.share(SHARE);
    expect(mockClear).toHaveBeenCalledTimes(1);
    expect(imported(mockPush.mock.calls[0][0])?.type).toBe('text');
  });

  it('waits for Scan to put its sheet away, but not for ever', async () => {
    const app = await running();
    let closed = () => {};
    const stop = onLeaving((go) => (closed = go));
    mockPayloads = [{ shareType: 'text', value: 'Rye' }];
    await app.share(SHARE);
    expect(mockPush).not.toHaveBeenCalled();
    closed();
    expect(mockPush).toHaveBeenCalledTimes(1);
    await app.wait(2000);
    expect(mockPush).toHaveBeenCalledTimes(1);

    mockPayloads = [{ shareType: 'text', value: 'Wheat' }];
    await app.share(SHARE);
    await app.wait(1000);
    expect(mockPush).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe('images', () => {
  const PHOTOS = 'content://media/external/images/media/';
  const share = (...files: string[]) => {
    mockFiles = Object.fromEntries(files.map((file, i) => [`${PHOTOS}${i}`, file]));
    mockPayloads = files.map((_, i) => ({
      shareType: 'image',
      value: `${PHOTOS}${i}`,
      mimeType: 'image/png',
    }));
  };

  it('opens a copy of a shared image to scan', async () => {
    share('screenshot');
    expect(await launch(SHARE)).toBe('/shared');
    const [image] = heldSharedImages();
    expect(image).toMatchObject({ width: 1080, height: 2340 });
    expect(image.uri).toMatch(/^file:\/\/\/cache\//);
    expect(mockFiles[image.uri]).toBe('screenshot');
    expect(mockClear).toHaveBeenCalledTimes(1);
  });

  it('opens an image file, and deletes the Inbox copy iOS makes', async () => {
    Platform.OS = 'ios';
    const inbox = 'file:///data/Documents/Inbox/ticket.png';
    mockFiles = { [inbox]: 'screenshot' };
    expect(await launch(inbox)).toBe('/shared');
    expect(Object.keys(mockFiles)).toEqual([heldSharedImages()[0].uri]);
  });

  it('says so when none can be read, and opens the rest when some can', async () => {
    const app = await running();
    share('%PDF-1.7');
    await app.share(SHARE);
    expect(app.said()).toEqual(['Can’t read that file']);
    expect(mockPush).not.toHaveBeenCalled();
    share('screenshot', '%PDF-1.7');
    await app.share(SHARE);
    expect(mockPush).toHaveBeenCalledWith('/shared');
    expect(heldSharedImages()).toHaveLength(2);
  });

  it('takes the first 20', async () => {
    const app = await running();
    share(...Array<string>(34).fill('screenshot'));
    await app.share(SHARE);
    expect(heldSharedImages()).toHaveLength(20);
    expect(app.said()).toEqual(['First 20 of 34 images']);
  });

  it('replaces images still on screen', async () => {
    mockPathname = '/shared';
    const app = await running();
    share('screenshot');
    await app.share(SHARE);
    expect(mockReplace).toHaveBeenCalledWith('/shared');
    expect(mockPush).not.toHaveBeenCalled();
  });
});
