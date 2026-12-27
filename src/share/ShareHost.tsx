// Opens what other apps share into Everycode over whatever is open, and says so when there is
// nothing to open (DESIGN.md, "Shared into Everycode"). One, at the root of the app.
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NoticeView, useNotice } from '@/ui/Notice';

import { currentIncoming, leaveFor, received, subscribe } from './arrivals';
import { OverEverything } from './OverEverything';

/** Reading is instant unless another app has to fetch the file. */
const SLOW_MS = 400;
/** A share switches to the app, and what a screen reader says of that drowns out the notice. */
const ANNOUNCE_MS = 1000;
/** Above the tab bar. */
const NOTICE_BOTTOM = 96;
/** Above the keyboard, which an Editor being gone back to can have up. */
const KEYBOARD_GAP = 16;

export function ShareHost() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardState((s) => (s.isVisible ? s.height : 0));
  const incoming = useSyncExternalStore(subscribe, currentIncoming, () => null);
  const { notice, show } = useNotice(3000);
  const reading = incoming?.state === 'reading';
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!reading) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [reading]);

  useEffect(() => {
    if (incoming?.state !== 'here') return;
    const { href, notice } = incoming.arrival;
    received();
    // Images shared after others take their place: those are dealt with, and there is no draft.
    const again = href === '/shared' && pathname === href;
    if (href) leaveFor(() => (again ? router.replace(href) : router.push(href)));
    if (notice) {
      show(notice);
      setTimeout(() => AccessibilityInfo.announceForAccessibility(notice), ANNOUNCE_MS);
    }
  });

  const text = notice ?? (slow ? 'Opening…' : null);
  if (!text) return null;
  return (
    <OverEverything>
      <NoticeView
        notice={text}
        bottom={Math.max(insets.bottom + NOTICE_BOTTOM, keyboard + KEYBOARD_GAP)}
      />
    </OverEverything>
  );
}
