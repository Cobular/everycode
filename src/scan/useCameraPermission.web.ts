// Camera permission on web: the Permissions API where the browser has it, otherwise the
// outcome of the last getUserMedia call (ScannerView reports it here too).
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import type { CameraPermission, CameraPermissionStatus } from './types';
import { cameraSupported, stopCamera } from './web/camera';

let current: CameraPermissionStatus = 'undetermined';
const listeners = new Set<() => void>();
let watching = false;

function set(status: CameraPermissionStatus) {
  if (status === current) return;
  current = status;
  listeners.forEach((l) => l());
}

function fromPermissionState(state: PermissionState): CameraPermissionStatus {
  return state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'undetermined';
}

/** Maps a getUserMedia failure to a permission status ('undetermined' if not about permission). */
export function statusFromCameraError(error: unknown): CameraPermissionStatus {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : current;
}

/** Records a getUserMedia outcome. */
export function reportCameraOutcome(status: CameraPermissionStatus): void {
  set(status);
}

function watch() {
  if (watching || typeof navigator === 'undefined') return;
  watching = true;
  if (!cameraSupported()) {
    // An insecure (http) page can never use the camera.
    set('denied');
    return;
  }
  navigator.permissions
    ?.query({ name: 'camera' as PermissionName })
    .then((p) => {
      set(fromPermissionState(p.state));
      p.addEventListener('change', () => set(fromPermissionState(p.state)));
    })
    .catch(() => {
      // Firefox before 131 cannot query 'camera'; the status comes from getUserMedia.
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCameraPermission(): CameraPermission {
  useEffect(watch, []);
  const status = useSyncExternalStore(
    subscribe,
    () => current,
    () => 'undetermined' as const
  );

  const request = useCallback(async (): Promise<CameraPermissionStatus> => {
    if (!cameraSupported()) {
      set('denied');
      return 'denied';
    }
    try {
      stopCamera(await navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
      set('granted');
    } catch (e) {
      set(statusFromCameraError(e));
    }
    return current;
  }, []);

  return {
    status,
    request,
    // Browsers don't let a page open their site settings.
    openSettings: async () => false,
    canOpenSettings: false,
  };
}
