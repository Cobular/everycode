/**
 * The result card's buttons (DESIGN.md, "Scan"): up to three, the first filled with the accent
 * and depending on the type (Join for Wi-Fi, Open for links, Add for contacts…), then
 * "Details". Pure: the screen performs them.
 */
import type { ActionKind, ParsedContent } from '@/core/parsers/types';

export type CardAction =
  | { id: 'primary'; label: string; kind: ActionKind; target?: string }
  | { id: 'copy'; label: string; value: string }
  | { id: 'details'; label: 'Details' };

function fieldValue(parsed: ParsedContent, key: string): string {
  return parsed.fields.find((f) => f.key === key)?.value ?? '';
}

/** What the Copy button copies, and its label. */
export function copyAction(parsed: ParsedContent, text: string): CardAction & { id: 'copy' } {
  switch (parsed.type) {
    case 'wifi': {
      const password = fieldValue(parsed, 'password');
      if (password) return { id: 'copy', label: 'Copy password', value: password };
      return { id: 'copy', label: 'Copy name', value: fieldValue(parsed, 'ssid') };
    }
    case 'url':
      return { id: 'copy', label: 'Copy link', value: parsed.primaryAction?.target ?? text };
    case 'tel':
      return { id: 'copy', label: 'Copy number', value: fieldValue(parsed, 'number') || text };
    default:
      return { id: 'copy', label: 'Copy', value: text };
  }
}

/** The card's buttons in order; the first is the accent-filled one. */
export function cardActions(parsed: ParsedContent, text: string): CardAction[] {
  const actions: CardAction[] = [];
  const primary = parsed.primaryAction;
  if (primary) {
    actions.push({
      id: 'primary',
      label: primary.short,
      kind: primary.kind,
      ...(primary.target ? { target: primary.target } : {}),
    });
  }
  actions.push(copyAction(parsed, text));
  actions.push({ id: 'details', label: 'Details' });
  return actions.slice(0, 3);
}

/** A link to open without asking ("Open links straight away"): http(s) only. */
export function autoOpenTarget(parsed: ParsedContent): string | null {
  const action = parsed.primaryAction;
  if (action?.kind !== 'open-url' || !action.target) return null;
  return /^https?:\/\//i.test(action.target) ? action.target : null;
}
