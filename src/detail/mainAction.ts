// The type's main action on Detail (DESIGN.md, Detail 3): Join this network, Add to
// Contacts and Add to Calendar through src/actions; links, calls, messages, mail and maps open
// in their apps.
import { Linking, Platform } from 'react-native';

import { type ActionResult, addContact, addEvent, joinWifiNetwork } from '@/actions';
import type { ActionKind, ParsedContent } from '@/core';

const OPENS_TARGET: ReadonlySet<ActionKind> = new Set([
  'open-url',
  'call',
  'send-sms',
  'send-email',
  'open-map',
]);

/** True when Detail has a main action to show for this content. */
export function hasMainAction(parsed: ParsedContent): boolean {
  const action = parsed.primaryAction;
  if (!action) return false;
  if (OPENS_TARGET.has(action.kind)) return Boolean(action.target);
  return (
    action.kind === 'join-wifi' || action.kind === 'add-contact' || action.kind === 'add-event'
  );
}

function mapsUrl(target: string): string {
  if (Platform.OS !== 'ios' || !target.toLowerCase().startsWith('geo:')) return target;
  const [coords] = target.slice(4).split(/[?;]/);
  return `maps://?ll=${encodeURIComponent(coords ?? '')}&q=${encodeURIComponent(coords ?? '')}`;
}

function notice(result: ActionResult): string | null {
  switch (result.kind) {
    case 'done':
      return result.notice ?? null;
    case 'failed':
      return result.notice;
    case 'unsupported':
      return 'Not available here';
    default:
      return null;
  }
}

/** Runs the main action for the code whose decoded text is `text`; a notice to show, if any. */
export async function runMainAction(parsed: ParsedContent, text: string): Promise<string | null> {
  const action = parsed.primaryAction;
  if (!action) return null;
  switch (action.kind) {
    case 'join-wifi':
      return notice(await joinWifiNetwork(text));
    case 'add-contact':
      return notice(await addContact(text));
    case 'add-event':
      return notice(await addEvent(text));
    default:
      if (!action.target) return null;
      try {
        await Linking.openURL(action.kind === 'open-map' ? mapsUrl(action.target) : action.target);
        return null;
      } catch {
        return 'No app can open this';
      }
  }
}
