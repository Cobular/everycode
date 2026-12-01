// Icons (DESIGN.md, "Icons"): SF Symbols on iOS; a matching outline set, drawn here on a
// 24-unit grid, on Android and web.
import type { SFSymbol } from 'expo-symbols';
import { SymbolView } from 'expo-symbols';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { ParsedType } from '@/core/parsers/types';

export type IconName =
  | 'torch'
  | 'torch-on'
  | 'photo'
  | 'chevron-down'
  | 'chevron-right'
  | 'wifi'
  | 'link'
  | 'person'
  | 'calendar'
  | 'envelope'
  | 'phone'
  | 'message'
  | 'pin'
  | 'text'
  | 'barcode'
  | 'box'
  | 'plane'
  | 'card'
  | 'key'
  | 'check'
  | 'stack'
  | 'lock'
  | 'camera'
  | 'copy'
  | 'xmark';

const SF: Record<IconName, SFSymbol> = {
  torch: 'flashlight.off.fill',
  'torch-on': 'flashlight.on.fill',
  photo: 'photo.on.rectangle',
  'chevron-down': 'chevron.down',
  'chevron-right': 'chevron.right',
  wifi: 'wifi',
  link: 'link',
  person: 'person.crop.circle',
  calendar: 'calendar',
  envelope: 'envelope',
  phone: 'phone',
  message: 'message',
  pin: 'mappin.and.ellipse',
  text: 'text.alignleft',
  barcode: 'barcode',
  box: 'shippingbox',
  plane: 'airplane',
  card: 'creditcard',
  key: 'key',
  check: 'checkmark.circle.fill',
  stack: 'square.stack.3d.up',
  lock: 'lock.fill',
  camera: 'camera',
  copy: 'doc.on.doc',
  xmark: 'xmark',
};

/** Outline drawings for Android and web. */
function Outline({ name }: { name: IconName }) {
  switch (name) {
    case 'torch':
    case 'torch-on':
      return (
        <>
          <Path d="M8 2h8v4l-2 4v11a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V10L8 6z" />
          <Path d="M8 6h8" />
          {name === 'torch-on' && <Path d="M12 13v3" />}
        </>
      );
    case 'photo':
      return (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={3} />
          <Circle cx={9} cy={10} r={1.6} />
          <Path d="M3.5 17l5-5 4 4 2.5-2.5L21 18" />
        </>
      );
    case 'chevron-down':
      return <Path d="M6 9l6 6 6-6" />;
    case 'chevron-right':
      return <Path d="M9 6l6 6-6 6" />;
    case 'wifi':
      return (
        <>
          <Path d="M2.5 9a14 14 0 0 1 19 0" />
          <Path d="M5.5 12.5a9.5 9.5 0 0 1 13 0" />
          <Path d="M8.5 16a5 5 0 0 1 7 0" />
          <Circle cx={12} cy={19.5} r={0.8} />
        </>
      );
    case 'link':
      return (
        <>
          <Path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
          <Path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
        </>
      );
    case 'person':
      return (
        <>
          <Circle cx={12} cy={12} r={9.5} />
          <Circle cx={12} cy={10} r={3.2} />
          <Path d="M6 18.5c1.4-2.2 3.5-3.3 6-3.3s4.6 1.1 6 3.3" />
        </>
      );
    case 'calendar':
      return (
        <>
          <Rect x={3.5} y={5} width={17} height={15.5} rx={3} />
          <Path d="M3.5 10h17M8 3v4M16 3v4" />
        </>
      );
    case 'envelope':
      return (
        <>
          <Rect x={3} y={5.5} width={18} height={13} rx={2.5} />
          <Path d="M3.5 7l8.5 6 8.5-6" />
        </>
      );
    case 'phone':
      return (
        <Path d="M5 3.5h3.5l1.5 4.5-2.2 1.4a11 11 0 0 0 4.8 4.8l1.4-2.2 4.5 1.5V17a2.5 2.5 0 0 1-2.5 2.5A15.5 15.5 0 0 1 2.5 6 2.5 2.5 0 0 1 5 3.5z" />
      );
    case 'message':
      return (
        <Path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z" />
      );
    case 'pin':
      return (
        <>
          <Path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
          <Circle cx={12} cy={10} r={2.3} />
        </>
      );
    case 'text':
      return <Path d="M4 6h16M4 10.5h16M4 15h16M4 19.5h10" />;
    case 'barcode':
      return <Path d="M4 5v14M7 5v14M10.5 5v14M13 5v14M17 5v14M20 5v14" />;
    case 'box':
      return (
        <>
          <Path d="M12 2.8l8.5 4.6v9.2L12 21.2l-8.5-4.6V7.4z" />
          <Path d="M3.8 7.6L12 12l8.2-4.4M12 12v9" />
        </>
      );
    case 'plane':
      return (
        <Path d="M10.5 3.5a1.5 1.5 0 0 1 3 0v6l7.5 4.5v2l-7.5-2.3v4.8l2.2 1.6V22L12 21l-3.7 1v-1.9l2.2-1.6v-4.8L3 16v-2l7.5-4.5z" />
      );
    case 'card':
      return (
        <>
          <Rect x={2.5} y={5} width={19} height={14} rx={2.5} />
          <Path d="M2.5 9.5h19M6 15h4" />
        </>
      );
    case 'key':
      return (
        <>
          <Circle cx={8} cy={14} r={4.5} />
          <Path d="M11.2 10.8L20 2M16.5 5.5l2.5 2.5M14 8l2 2" />
        </>
      );
    case 'check':
      return (
        <>
          <Circle cx={12} cy={12} r={9.5} />
          <Path d="M7.5 12.5l3 3 6-6.5" />
        </>
      );
    case 'stack':
      return (
        <>
          <Path d="M12 3l9 4.5-9 4.5-9-4.5z" />
          <Path d="M3 12l9 4.5 9-4.5M3 16.5L12 21l9-4.5" />
        </>
      );
    case 'lock':
      return (
        <>
          <Rect x={4.5} y={10.5} width={15} height={11} rx={2.5} />
          <Path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
        </>
      );
    case 'camera':
      return (
        <>
          <Path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h2l1.5-2.5h6L16.5 6h2A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
          <Circle cx={12} cy={12.5} r={4} />
        </>
      );
    case 'copy':
      return (
        <>
          <Rect x={8.5} y={8.5} width={12} height={12} rx={2.5} />
          <Path d="M15.5 8.5V6A2.5 2.5 0 0 0 13 3.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" />
        </>
      );
    case 'xmark':
      return <Path d="M6 6l12 12M18 6L6 18" />;
  }
}

export interface IconProps {
  name: IconName;
  size?: number;
  color: string;
  /** Stroke width of the outline drawings (Android and web). */
  weight?: number;
  style?: StyleProp<ViewStyle>;
}

export function Icon({ name, size = 22, color, weight = 1.8, style }: IconProps) {
  if (Platform.OS === 'ios') {
    return (
      <SymbolView
        name={SF[name]}
        size={size}
        tintColor={color}
        style={[{ width: size, height: size }, style]}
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
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      <Outline name={name} />
    </Svg>
  );
}

/** The icon for a content type, on the result card's tile. */
export function iconForType(type: ParsedType): IconName {
  switch (type) {
    case 'wifi':
      return 'wifi';
    case 'url':
      return 'link';
    case 'vcard':
    case 'mecard':
    case 'aamva':
      return 'person';
    case 'vevent':
      return 'calendar';
    case 'email':
      return 'envelope';
    case 'tel':
      return 'phone';
    case 'sms':
      return 'message';
    case 'geo':
      return 'pin';
    case 'gs1':
    case 'isbn':
      return 'box';
    case 'bcbp':
      return 'plane';
    case 'epc':
    case 'swissqr':
      return 'card';
    case 'otpauth':
      return 'key';
    default:
      return 'text';
  }
}
