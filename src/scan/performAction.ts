// Runs a result-card button. Links, calls, messages, mail and maps open in their apps; Wi-Fi
// joins the network, and contacts and events open the system's prefilled form (src/actions).
// What a platform can't do, and one-time codes, go to Detail.
import * as Clipboard from 'expo-clipboard';
import { Linking, Platform } from 'react-native';

import { type ActionResult, addContact, addEvent, joinWifiNetwork } from '@/actions';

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

function outcome(result: ActionResult): ActionOutcome {
  switch (result.kind) {
    case 'done':
      return { kind: 'done', ...(result.notice ? { notice: result.notice } : {}) };
    case 'cancelled':
      return { kind: 'done' };
    case 'unsupported':
      return { kind: 'details' };
    case 'failed':
      return { kind: 'failed', notice: result.notice };
  }
}

/** Runs a card button for the code whose decoded text is `text`. */
export async function performCardAction(action: CardAction, text: string): Promise<ActionOutcome> {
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
        case 'join-wifi':
          return outcome(await joinWifiNetwork(text));
        case 'add-contact':
          return outcome(await addContact(text));
        case 'add-event':
          return outcome(await addEvent(text));
        default:
          return { kind: 'details' };
      }
  }
}
