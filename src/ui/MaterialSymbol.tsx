import type { AndroidSymbol } from 'expo-symbols';

export interface MaterialSymbolProps {
  name: AndroidSymbol;
  size: number;
  color: string;
}

/** Only Android draws Material Symbols (MaterialSymbol.android.tsx). */
export function MaterialSymbol(_: MaterialSymbolProps): null {
  return null;
}
