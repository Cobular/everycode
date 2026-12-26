// Android header buttons and menus take image sources, so Material Symbols are rendered to
// images here (DESIGN.md, "Icons").
import { unstable_getMaterialSymbolSourceAsync } from 'expo-symbols';
import { useEffect, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';

import { type IconName, MD } from './Icon';

export type ToolbarIcon = ImageSourcePropType;

const SIZE = 24;

/**
 * Icons already rendered, by name and colour. A button that joins the header while its screen is
 * still moving in can be left out of it, so a screen has the icons it can from its first frame.
 */
const rendered = new Map<string, ToolbarIcon>();
const cached = (name: IconName, color: string) => rendered.get(`${MD[name]}:${color}`);

export function useToolbarIcons<K extends string>(
  names: Record<K, IconName>,
  color: string
): Record<K, ToolbarIcon | undefined> {
  const [icons, setIcons] = useState<Partial<Record<K, ToolbarIcon>>>(() => {
    const entries = Object.entries(names) as [K, IconName][];
    return Object.fromEntries(entries.map(([k, name]) => [k, cached(name, color)])) as Partial<
      Record<K, ToolbarIcon>
    >;
  });
  const key = `${color}:${Object.values(names).join(',')}`;
  useEffect(() => {
    let cancelled = false;
    const entries = Object.entries(names) as [K, IconName][];
    void Promise.all(
      entries.map(async ([k, name]) => {
        const source =
          cached(name, color) ??
          (await unstable_getMaterialSymbolSourceAsync(MD[name], SIZE, color)) ??
          undefined;
        if (source) rendered.set(`${MD[name]}:${color}`, source);
        return [k, source] as const;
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
