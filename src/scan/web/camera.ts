// getUserMedia helpers for the web scanner: open the rear camera where there is one, and
// drive torch and zoom through track constraints where the browser supports them.
import type { CameraInfo } from '../types';

/** Torch and zoom are not in TypeScript's DOM lib yet. */
interface ExtendedCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  zoom?: { min: number; max: number; step?: number };
}

export function cameraSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/** Opens the rear camera (any camera if there is none). Video only, never audio. */
export async function openCamera(): Promise<MediaStream> {
  if (!cameraSupported()) {
    throw new Error('Camera access needs a secure (https) page.');
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
  });
}

export function stopCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

function capabilities(track: MediaStreamTrack): ExtendedCapabilities {
  return (track.getCapabilities?.() ?? {}) as ExtendedCapabilities;
}

/**
 * The camera's own zoom range, and its value for 1×. Phones count from the main lens (1); a USB
 * webcam may count in percent or other units from its widest view, which is then its 1×.
 */
function zoomRange(caps: ExtendedCapabilities): { min: number; max: number; one: number } | null {
  const { zoom } = caps;
  if (!zoom || zoom.max <= zoom.min) return null;
  return { min: zoom.min, max: zoom.max, one: zoom.min > 1 ? zoom.min : 1 };
}

export function cameraInfo(track: MediaStreamTrack): CameraInfo {
  const caps = capabilities(track);
  const zoom = zoomRange(caps);
  return {
    hasTorch: caps.torch === true,
    zoom: zoom ? { min: zoom.min / zoom.one, max: zoom.max / zoom.one, lenses: null } : null,
  };
}

/** True when the track shows the user (a webcam or selfie camera), so it is mirrored. */
export function facesUser(track: MediaStreamTrack): boolean {
  return track.getSettings().facingMode === 'user';
}

export interface CameraSettings {
  set(change: { torch?: boolean; zoom?: number }): void;
}

/**
 * Torch and zoom, where the camera supports them; ignored otherwise. A camera takes a while over
 * each change and zoom changes on every frame of a pinch, so only the latest is sent next.
 */
export function cameraSettings(
  track: MediaStreamTrack,
  onError: (error: unknown) => void
): CameraSettings {
  const caps = capabilities(track);
  const range = zoomRange(caps);
  // Sent whole each time: new constraints replace the last ones, so zoom alone would drop the torch.
  let wanted: MediaTrackConstraintSet = {};
  let changed = false;
  let busy = false;

  const send = async () => {
    if (busy) return;
    busy = true;
    while (changed) {
      changed = false;
      try {
        await track.applyConstraints({ advanced: [wanted] });
      } catch (e) {
        onError(e);
      }
    }
    busy = false;
  };

  return {
    set({ torch, zoom }) {
      const change: Record<string, unknown> = {};
      if (caps.torch && torch !== undefined) change.torch = torch;
      if (range && zoom !== undefined) {
        change.zoom = Math.min(range.max, Math.max(range.min, zoom * range.one));
      }
      if (Object.keys(change).length === 0) return;
      wanted = { ...wanted, ...change };
      changed = true;
      void send();
    },
  };
}
