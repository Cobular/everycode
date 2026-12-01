// Runs a result-card button. Links, calls, messages, mail and maps open in their apps; Wi-Fi
// copies the password (apps cannot join a network without a native entitlement) and opens the
// system Wi-Fi settings where the platform allows; contacts, events and one-time codes go to
// Detail, which owns adding them.
import * as Clipboard from 'expo-clipboard';
import { Linking, Platform } from 'react-native';

import type { CardAction } from './cardActions';

export type ActionOutcome =
  { kind: 'done'; notice?: string } | { kind: 'details' } | { kind: 'failed'; notice: string };

function mapsUrl(target: string): string {
  if (Platform.OS !== 'ios' || !target.toLowerCase().startsWith('geo:')) return target;
  const [coords] = target.slice(4).split(/[?;]/);
  return `maps://?ll=${encodeURIComponent(coords ?? '')}&q=${encodeURIComponent(coords ?? '')}`;
}

async function open(url: string): Promise<ActionOutcome> {
  try {
    await Linking.openURL(url);
    return { kind: 'done' };
  } catch {
    return { kind: 'failed', notice: 'No app can open this' };
  }
}

export async function performCardAction(
  action: CardAction,
  copyValue: string
): Promise<ActionOutcome> {
  switch (action.id) {
    case 'details':
      return { kind: 'details' };
    case 'copy':
      await Clipboard.setStringAsync(action.value);
      return { kind: 'done', notice: 'Copied' };
    case 'primary':
      switch (action.kind) {
        case 'open-url':
        case 'call':
        case 'send-sms':
        case 'send-email':
          return action.target ? open(action.target) : { kind: 'details' };
        case 'open-map':
          return action.target ? open(mapsUrl(action.target)) : { kind: 'details' };
        case 'join-wifi': {
          if (copyValue) await Clipboard.setStringAsync(copyValue);
          if (Platform.OS === 'android') {
            try {
              await Linking.sendIntent('android.settings.WIFI_SETTINGS');
            } catch {
              // The copied password is still useful.
            }
          }
          return { kind: 'done', notice: copyValue ? 'Password copied' : undefined };
        }
        default:
          return { kind: 'details' };
      }
  }
}
