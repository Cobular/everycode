// Web: paste (Cmd/Ctrl+V) or drop an image anywhere on the page to scan every code in it.
import { useEffect, useRef, useState } from 'react';

import type { DecodeOptions } from '@/core/scan-result';

import { decodeImageFile } from './pickImage.web';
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
  onDecoded,
  onError,
  options,
  enabled = true,
}: ImagePasteAndDropOptions): { dragging: boolean } {
  const [dragging, setDragging] = useState(false);
  const latest = useRef<{
    onDecoded: ImagePasteAndDropOptions['onDecoded'];
    onError?: ImagePasteAndDropOptions['onError'];
    options?: DecodeOptions;
  }>({ onDecoded, onError, options });
  useEffect(() => {
    latest.current = { onDecoded, onError, options };
  });

  useEffect(() => {
    if (!enabled) return;
    const decodeAll = (files: File[]) => {
      for (const file of files) {
        const { onDecoded: decoded, onError: failed, options: o } = latest.current;
        decodeImageFile(file, o).then(decoded, (e: unknown) => failed?.(String(e)));
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const files = imageFiles(e.clipboardData);
      // Text pastes (into a search field, say) go through untouched.
      if (files.length === 0) return;
      e.preventDefault();
      decodeAll(files);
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
      decodeAll(imageFiles(e.dataTransfer));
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
