// Icons (DESIGN.md, "Icons"): SF Symbols on iOS, Material Symbols on Android, and a matching
// outline set, drawn here on a 24-unit grid in the style of SF Symbols, on web.
import { type AndroidSymbol, type SFSymbol, SymbolView } from 'expo-symbols';
import { Platform, type StyleProp, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { ParsedType } from '@/core/parsers/types';

import { MaterialSymbol } from './MaterialSymbol';

export type IconName =
  | 'torch'
  | 'torch-on'
  | 'photo'
  | 'chevron-down'
  | 'chevron-up'
  | 'chevron-right'
  | 'wifi'
  | 'link'
  | 'person'
  | 'calendar'
  | 'envelope'
  | 'phone'
  | 'message'
  | 'pin'
  | 'location'
  | 'text'
  | 'file'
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
  | 'xmark'
  | 'star'
  | 'star-fill'
  | 'share'
  | 'pencil'
  | 'gear'
  | 'ellipsis'
  | 'search'
  | 'eye'
  | 'eye-slash'
  | 'chevron-left'
  | 'trash'
  | 'rotate'
  | 'circle'
  | 'viewfinder'
  | 'books'
  | 'plus-square'
  | 'filter'
  | 'filter-fill'
  | 'checkmark'
  | 'chevron-up-down';

const SF: Record<IconName, SFSymbol> = {
  torch: 'flashlight.off.fill',
  'torch-on': 'flashlight.on.fill',
  photo: 'photo.on.rectangle',
  'chevron-down': 'chevron.down',
  'chevron-up': 'chevron.up',
  'chevron-right': 'chevron.right',
  wifi: 'wifi',
  link: 'link',
  person: 'person.crop.circle',
  calendar: 'calendar',
  envelope: 'envelope',
  phone: 'phone',
  message: 'message',
  pin: 'mappin.and.ellipse',
  location: 'location',
  text: 'text.alignleft',
  file: 'doc',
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
  star: 'star',
  'star-fill': 'star.fill',
  share: 'square.and.arrow.up',
  pencil: 'pencil',
  gear: 'gearshape',
  ellipsis: 'ellipsis',
  search: 'magnifyingglass',
  eye: 'eye',
  'eye-slash': 'eye.slash',
  'chevron-left': 'chevron.left',
  trash: 'trash',
  rotate: 'rotate.right',
  circle: 'circle',
  viewfinder: 'barcode.viewfinder',
  books: 'books.vertical',
  'plus-square': 'plus.square',
  // Glass toolbar buttons draw their own circle, so the glyph has none.
  filter: 'line.3.horizontal.decrease',
  'filter-fill': 'line.3.horizontal.decrease',
  checkmark: 'checkmark',
  'chevron-up-down': 'chevron.up.chevron.down',
};

/** Material Symbols for Android (DESIGN.md, "Icons"). */
export const MD: Record<IconName, AndroidSymbol> = {
  torch: 'flashlight_off',
  'torch-on': 'flashlight_on',
  photo: 'photo_library',
  'chevron-down': 'keyboard_arrow_down',
  'chevron-up': 'keyboard_arrow_up',
  'chevron-right': 'chevron_right',
  wifi: 'wifi',
  link: 'link',
  person: 'account_circle',
  calendar: 'calendar_today',
  envelope: 'mail',
  phone: 'call',
  message: 'chat_bubble',
  pin: 'location_on',
  location: 'my_location',
  text: 'notes',
  file: 'description',
  barcode: 'barcode',
  box: 'package_2',
  plane: 'flight',
  card: 'credit_card',
  key: 'key',
  check: 'check_circle',
  stack: 'stacks',
  lock: 'lock',
  camera: 'photo_camera',
  copy: 'content_copy',
  xmark: 'close',
  star: 'star',
  'star-fill': 'star',
  share: 'share',
  pencil: 'edit',
  gear: 'settings',
  ellipsis: 'more_vert',
  search: 'search',
  eye: 'visibility',
  'eye-slash': 'visibility_off',
  'chevron-left': 'chevron_left',
  trash: 'delete',
  rotate: 'rotate_right',
  circle: 'radio_button_unchecked',
  viewfinder: 'qr_code_scanner',
  books: 'library_books',
  'plus-square': 'add_box',
  filter: 'filter_list',
  'filter-fill': 'filter_list',
  checkmark: 'check',
  'chevron-up-down': 'unfold_more',
};

export { SF };

const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z';

/** Outline drawings for web. */
function Outline({ name, color }: { name: IconName; color: string }) {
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
    case 'filter':
    case 'filter-fill':
      return (
        <>
          <Circle cx={12} cy={12} r={9.5} />
          <Path d="M7.5 9h9M9.5 12.5h5M11 16h2" />
        </>
      );
    case 'checkmark':
      return <Path d="M5 12.5l4.5 4.5L19 7.5" />;
    case 'chevron-up-down':
      return <Path d="M7 9.5l5-5 5 5M7 14.5l5 5 5-5" />;
    case 'chevron-down':
      return <Path d="M6 9l6 6 6-6" />;
    case 'chevron-up':
      return <Path d="M6 15l6-6 6 6" />;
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
    case 'location':
      return <Path d="M20.5 3.5L3.5 10.8l7.7 2 2 7.7z" />;
    case 'text':
      return <Path d="M4 6h16M4 10.5h16M4 15h16M4 19.5h10" />;
    case 'file':
      return (
        <>
          <Path d="M13.5 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8.5z" />
          <Path d="M13.5 3v5.5H19" />
        </>
      );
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
    case 'star':
      return <Path d={STAR} />;
    case 'star-fill':
      return <Path d={STAR} fill={color} />;
    case 'share':
      return (
        <Path d="M12 3v12M8 7l4-4 4 4M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
      );
    case 'pencil':
      return <Path d="M4 20h4L19.5 8.5a2.8 2.8 0 0 0-4-4L4 16v4zM13.5 6.5l4 4" />;
    case 'gear':
      return (
        <>
          <Circle cx={12} cy={12} r={3} />
          <Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </>
      );
    case 'ellipsis':
      return (
        <>
          <Circle cx={6} cy={12} r={1.4} fill={color} />
          <Circle cx={12} cy={12} r={1.4} fill={color} />
          <Circle cx={18} cy={12} r={1.4} fill={color} />
        </>
      );
    case 'search':
      return <Path d="M11 4.5a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13zM20 20l-4.2-4.2" />;
    case 'eye':
      return (
        <Path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 1 0 5.6a2.8 2.8 0 1 1 0-5.6z" />
      );
    case 'eye-slash':
      return (
        <>
          <Path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 1 0 5.6a2.8 2.8 0 1 1 0-5.6z" />
          <Path d="M4 4l16 16" />
        </>
      );
    case 'chevron-left':
      return <Path d="M15 6l-6 6 6 6" />;
    case 'trash':
      return (
        <Path d="M4 6.5h16M9.5 6.5V4.5h5v2M6.5 6.5l1 13a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5l1-13M10 10.5v6M14 10.5v6" />
      );
    case 'rotate':
      return <Path d="M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4" />;
    case 'circle':
      return <Circle cx={12} cy={12} r={9.5} />;
    case 'viewfinder':
      return (
        <>
          <Path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16" />
          <Path d="M7.5 8v8M10 8v8M13 8v8M16.5 8v8" />
        </>
      );
    case 'books':
      return (
        <>
          <Rect x={3.5} y={4} width={4.5} height={16} rx={1} />
          <Rect x={8} y={6} width={4.5} height={14} rx={1} />
          <Path d="M14.2 7.4l3.9-1 3 12.4-3.9 1z" />
        </>
      );
    case 'plus-square':
      return (
        <>
          <Rect x={3.5} y={3.5} width={17} height={17} rx={4} />
          <Path d="M12 8v8M8 12h8" />
        </>
      );
  }
}

export interface IconProps {
  name: IconName;
  size?: number;
  color: string;
  /** Stroke width of the outline drawings (web). */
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
  if (Platform.OS === 'android') {
    return (
      <View style={[{ width: size, height: size }, style]}>
        <MaterialSymbol name={MD[name]} size={size} color={color} />
      </View>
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
      <Outline name={name} color={color} />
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
