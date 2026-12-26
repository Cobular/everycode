import { decodeImport, parseVCard } from '@/core';

/** The vCard in a file. A file with several contacts gives the first. */
export function contactFileText(bytes: Uint8Array): string {
  const text = decodeImport(bytes);
  if (!parseVCard(text)) throw new Error('No contact in this file');
  return text;
}
