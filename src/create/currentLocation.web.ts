// Where the device is, from the browser, which asks for access itself.
import type { Coordinates } from './currentLocation';
import type { AccessStatus, PickerAccess } from './usePicker';

export type { Coordinates } from './currentLocation';

const TIMEOUT_MS = 20_000;

const query = async () => navigator.permissions?.query({ name: 'geolocation' });

async function status(): Promise<AccessStatus> {
  const permission = await query();
  if (permission?.state === 'granted') return 'granted';
  return permission?.state === 'denied' ? 'off' : 'ask';
}

export const CAN_LOCATE = typeof navigator !== 'undefined' && 'geolocation' in navigator;

export const locationAccess: PickerAccess = {
  status,
  onChange(listener) {
    let permission: PermissionStatus | undefined;
    let stopped = false;
    query().then(
      (p) => {
        if (stopped) return;
        permission = p;
        p?.addEventListener('change', listener);
      },
      () => {}
    );
    return () => {
      stopped = true;
      permission?.removeEventListener('change', listener);
    };
  },
};

export async function currentLocation(): Promise<Coordinates | 'denied' | null> {
  try {
    const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: TIMEOUT_MS,
      })
    );
    return { latitude: coords.latitude, longitude: coords.longitude };
  } catch (e) {
    if ((e as GeolocationPositionError).code !== 1) throw e;
    // Refused, or the question was closed and can be asked again.
    return (await status().catch(() => 'off')) === 'ask' ? null : 'denied';
  }
}
