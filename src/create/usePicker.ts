// What a picker row does (DESIGN.md, "Editor" › "Picker row"): it asks for access only when it is
// tapped, shows that it is working, and leads to Settings while access is denied.
import { useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Linking } from 'react-native';

export type PickerState = 'idle' | 'working' | 'off';

/** `off`: denied, and the system won't ask again. `ask`: it will. */
export type AccessStatus = 'granted' | 'ask' | 'off';

export interface PickerAccess {
  /** Reads the status. Never asks for access. */
  status(): Promise<AccessStatus>;
  /** Web: calls back when access changes while the page is in front. */
  onChange?(listener: () => void): () => void;
}

/**
 * `pick` asks for access if it has to, opens the picker and fills the fields. It resolves
 * 'denied' when access was denied, and handles its own errors. `access` must not change between
 * renders; leave it out for a picker that needs none.
 */
export function usePicker(
  pick: () => Promise<'denied' | void>,
  access?: PickerAccess
): { state: PickerState; onPress(): void } {
  const [working, setWorking] = useState(false);
  const [off, setOff] = useState(false);
  // They went to Settings, or changed the browser's: a denial before that no longer counts.
  const reconsidered = useRef(false);

  useEffect(() => {
    if (!access) return;
    const check = () =>
      access.status().then(
        (status) => {
          if (status === 'off') setOff(true);
          // Android may still be able to ask after a denial; that alone doesn't undo the answer.
          else if (status === 'granted' || reconsidered.current) setOff(false);
        },
        () => {}
      );
    void check();
    const returned = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    const changed = access.onChange?.(() => {
      reconsidered.current = true;
      void check();
    });
    return () => {
      returned.remove();
      changed?.();
    };
  }, [access]);

  const onPress = () => {
    if (working) return;
    Keyboard.dismiss();
    if (off) {
      reconsidered.current = true;
      void Linking.openSettings().catch(() => {});
      return;
    }
    reconsidered.current = false;
    setWorking(true);
    void pick()
      .then((result) => setOff(result === 'denied'))
      .finally(() => setWorking(false));
  };

  return { state: off ? 'off' : working ? 'working' : 'idle', onPress };
}
