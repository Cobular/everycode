// Codes a screen has already loaded, kept so the next screen can show one in its first frame
// instead of opening blank and filling in when the database answers.
import type { Code } from '@/core';

const MAX = 500;
const codes = new Map<string, Code>();

export function rememberCodes(list: readonly Code[]): void {
  for (const code of list) {
    codes.delete(code.id);
    codes.set(code.id, code);
  }
  while (codes.size > MAX) codes.delete(codes.keys().next().value!);
}

export function recallCode(id: string): Code | undefined {
  return codes.get(id);
}

export function forgetCode(id: string): void {
  codes.delete(id);
}

/** Whether two loads of a code show the same thing, so a reload need not redraw the screen. */
export function sameCode(a: Code, b: Code): boolean {
  return (
    a.id === b.id &&
    a.updatedAt === b.updatedAt &&
    a.lastUsedAt === b.lastUsedAt &&
    a.scanCount === b.scanCount &&
    a.starred === b.starred &&
    a.name === b.name &&
    a.notes === b.notes
  );
}
