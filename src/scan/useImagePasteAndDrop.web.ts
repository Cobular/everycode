// Web: paste (Cmd/Ctrl+V) or drop an image anywhere on the page to scan every code in it.
import { useEffect, useRef, useState } from 'react';

import { decodeImageFile } from './pickImage.web';
import type { OpenedImage } from './types';
import type { ImagePasteAndDropOptions } from './useImagePasteAndDrop';

/** Image files in a clipboard or drag payload. */
export function imageFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []);
  if (files.length === 0) {
    for (const item of Array.from(data.items ?? [])) {
      const file = item.kind === 'file' ? item.getAsFile() : null;
      if (file) files.push(file);
    }
  }
  return files.filter((f) => f.type.startsWith('image/'));
}

function carriesFiles(data: DataTransfer | null): boolean {
  return !!data && Array.from(data.types).includes('Files');
}

export function useImagePasteAndDrop({
  onOpened,
  onDecoded,
  onError,
  options,
  accepts,
  enabled = true,
}: ImagePasteAndDropOptions): { dragging: boolean } {
  const [dragging, setDragging] = useState(false);
  const latest = useRef<Omit<ImagePasteAndDropOptions, 'enabled'>>({
    onOpened,
    onDecoded,
    onError,
    options,
    accepts,
  });
  useEffect(() => {
    latest.current = { onOpened, onDecoded, onError, options, accepts };
  });

  useEffect(() => {
    if (!enabled) return;
    /** Reads the images, unless there are none or another listener takes this many. */
    const take = (files: File[]): boolean => {
      const l = latest.current;
      if (files.length === 0 || l.accepts?.(files.length) === false) return false;
      // Only a lone image is opened, to be shown while it is read.
      const show = files.length === 1 ? l.onOpened : undefined;
      for (const file of files) {
        let image: OpenedImage | undefined;
        const open = show
          ? (i: OpenedImage) => {
              image = i;
              show(i);
            }
          : undefined;
        decodeImageFile(file, l.options, open).then(
          (d) => l.onDecoded(d, image !== undefined),
          (e: unknown) => l.onError?.(String(e), image)
        );
      }
      return true;
    };
    const onPaste = (e: ClipboardEvent) => {
      // Text pastes (into a search field, say) go through untouched.
      if (take(imageFiles(e.clipboardData))) e.preventDefault();
    };
    let depth = 0;
    const onDragEnter = (e: DragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      depth += 1;
      setDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault(); // Allows the drop.
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!carriesFiles(e.dataTransfer)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      take(imageFiles(e.dataTransfer));
    };
    document.addEventListener('paste', onPaste);
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('paste', onPaste);
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      setDragging(false);
    };
  }, [enabled]);

  return { dragging };
}
