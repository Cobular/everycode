import { act } from 'react';
import { createRoot } from 'test-renderer';

import type { DecodedImage, OpenedImage } from '../types';
import type { ImagePasteAndDropOptions } from '../useImagePasteAndDrop';
import { useImagePasteAndDrop } from '../useImagePasteAndDrop.web';

// The hook listens on document (paste) and window (drag and drop); window is global here.
const page = new EventTarget();
Object.assign(globalThis, {
  document: page,
  addEventListener: page.addEventListener.bind(page),
  removeEventListener: page.removeEventListener.bind(page),
});

// zxing-wasm is not loaded: each file "decodes" to its own blob: URL at an iPhone screenshot's size.
const mockDecode = jest.fn(
  async (
    file: File,
    _options: unknown,
    onOpened?: (image: OpenedImage) => void
  ): Promise<DecodedImage> => {
    const image = { uri: `blob:http://localhost:8081/${file.name}`, width: 0, height: 0 };
    onOpened?.(image);
    return { ...image, width: 1170, height: 2532, results: [] };
  }
);
jest.mock('../pickImage.web', () => ({
  decodeImageFile: (...args: Parameters<typeof mockDecode>) => mockDecode(...args),
}));

function Listener(props: ImagePasteAndDropOptions) {
  useImagePasteAndDrop(props);
  return null;
}

const roots: ReturnType<typeof createRoot>[] = [];
async function listen(props: ImagePasteAndDropOptions) {
  const root = createRoot();
  roots.push(root);
  await act(async () => root.render(<Listener {...props} />));
}

/** Pastes image files as a browser would; true if the paste was taken (its default stopped). */
async function paste(names: string[]): Promise<boolean> {
  const files = names.map(
    (n) => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], n, { type: 'image/png' })
  );
  const event = new Event('paste', { cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files, items: [], types: ['Files'] } });
  await act(async () => {
    page.dispatchEvent(event);
  });
  return event.defaultPrevented;
}

describe('useImagePasteAndDrop on web', () => {
  beforeEach(() => mockDecode.mockClear());
  afterEach(async () => {
    await act(async () => roots.splice(0).forEach((root) => root.unmount()));
  });

  it('opens a lone image to show it while it is read, and only reads several at once', async () => {
    const onOpened = jest.fn();
    const onDecoded = jest.fn();
    await listen({ onOpened, onDecoded });

    expect(await paste(['ticket.png'])).toBe(true);
    expect(onOpened).toHaveBeenCalledWith({
      uri: 'blob:http://localhost:8081/ticket.png',
      width: 0,
      height: 0,
    });
    expect(onDecoded).toHaveBeenLastCalledWith(
      expect.objectContaining({ uri: 'blob:http://localhost:8081/ticket.png', width: 1170 }),
      true
    );

    onOpened.mockClear();
    onDecoded.mockClear();
    expect(await paste(['boarding-pass.png', 'loyalty-card.png'])).toBe(true);
    expect(onOpened).not.toHaveBeenCalled();
    expect(onDecoded).toHaveBeenCalledTimes(2);
    expect(onDecoded.mock.calls.map(([image, opened]) => [image.uri, opened])).toEqual([
      ['blob:http://localhost:8081/boarding-pass.png', false],
      ['blob:http://localhost:8081/loyalty-card.png', false],
    ]);
  });

  it('leaves a paste of a count it does not take to other listeners', async () => {
    const onDecoded = jest.fn();
    await listen({ onDecoded, accepts: (count) => count === 1 });

    expect(await paste(['boarding-pass.png', 'loyalty-card.png'])).toBe(false);
    expect(mockDecode).not.toHaveBeenCalled();
    expect(onDecoded).not.toHaveBeenCalled();
  });
});
