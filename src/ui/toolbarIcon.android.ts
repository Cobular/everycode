// Android header buttons and menus take image sources, so Material Symbols are rendered to
// images here (DESIGN.md, "Icons").
import { unstable_getMaterialSymbolSourceAsync } from 'expo-symbols';
import { useEffect, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';

import { type IconName, MD } from './Icon';

export type ToolbarIcon = ImageSourcePropType;

const SIZE = 24;

export function useToolbarIcons<K extends string>(
  names: Record<K, IconName>,
  color: string
): Record<K, ToolbarIcon | undefined> {
  const [icons, setIcons] = useState<Partial<Record<K, ToolbarIcon>>>({});
  const key = `${color}:${Object.values(names).join(',')}`;
  useEffect(() => {
    let cancelled = false;
    const entries = Object.entries(names) as [K, IconName][];
    void Promise.all(
      entries.map(async ([k, name]) => {
        const source = await unstable_getMaterialSymbolSourceAsync(MD[name], SIZE, color);
        return [k, source ?? undefined] as const;
      })
    ).then((loaded) => {
      if (!cancelled) setIcons(Object.fromEntries(loaded) as Partial<Record<K, ToolbarIcon>>);
    });
    return () => {
      cancelled = true;
    };
    // `key` covers `names` and `color`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return icons as Record<K, ToolbarIcon | undefined>;
}
