// The last format picked per data type (DESIGN.md, Settings → Creating), kept in the library
// database's `kv` table and opened once per store.
import type { FormatMemory } from '@/core';
import { formatMemory, KeyValueStore } from '@/data/kv';
import type { CodeStore } from '@/data/store';

const opened = new WeakMap<CodeStore, Promise<FormatMemory>>();

export function openFormatMemory(store: CodeStore): Promise<FormatMemory> {
  let memory = opened.get(store);
  if (!memory) {
    memory = KeyValueStore.open(store.db).then(formatMemory);
    memory.catch(() => opened.delete(store));
    opened.set(store, memory);
  }
  return memory;
}
