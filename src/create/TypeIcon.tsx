// The data-type tiles' icons on Create: SF Symbols on iOS, the matching outline set elsewhere.
import type { SFSymbol } from 'expo-symbols';
import { SymbolView } from 'expo-symbols';
import { Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { DataType } from '@/core';

const SF: Record<DataType, SFSymbol> = {
  text: 'textformat',
  link: 'link',
  wifi: 'wifi',
  contact: 'person.crop.circle',
  event: 'calendar',
  email: 'envelope',
  phone: 'phone',
  message: 'message',
  location: 'mappin.and.ellipse',
  product: 'barcode',
  gs1: 'tag',
  bytes: 'chevron.left.forwardslash.chevron.right',
};

const OUTLINE: Record<DataType, string> = {
  text: 'M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  wifi: 'M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01',
  contact: 'M12 4.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7zM5 20a7 7 0 0 1 14 0',
  event:
    'M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5zM3.5 10h17M8 3v4M16 3v4',
  email:
    'M5.5 5.5h13A2.5 2.5 0 0 1 21 8v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16V8a2.5 2.5 0 0 1 2.5-2.5zM3.5 7.5l8.5 6 8.5-6',
  phone:
    'M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z',
  message:
    'M4 5.5h16A1.5 1.5 0 0 1 21.5 7v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z',
  location:
    'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 7.7a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 1 1 0-4.6z',
  product: 'M4 5v14M7 5v14M9.5 5v14M13 5v14M15.5 5v14M18 5v14M20 5v14',
  gs1: 'M3.5 12.5V5A1.5 1.5 0 0 1 5 3.5h7.5L21 12l-8.5 8.5zM8 6.6a1.4 1.4 0 1 1 0 2.8a1.4 1.4 0 1 1 0-2.8z',
  bytes: 'M8 7l-4 5 4 5M16 7l4 5-4 5M13.5 5l-3 14',
};

export function TypeIcon({
  type,
  color,
  size = 19,
}: {
  type: DataType;
  color: string;
  size?: number;
}) {
  if (Platform.OS === 'ios') {
    return (
      <SymbolView
        name={SF[type]}
        size={size}
        tintColor={color}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d={OUTLINE[type]} />
    </Svg>
  );
}
