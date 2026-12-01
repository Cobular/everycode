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

export function cameraInfo(track: MediaStreamTrack): CameraInfo {
  const caps = capabilities(track);
  const zoom = caps.zoom && caps.zoom.max > caps.zoom.min ? caps.zoom : null;
  return {
    hasTorch: caps.torch === true,
    zoom: zoom ? { min: zoom.min, max: zoom.max } : null,
  };
}

/** True when the track shows the user (a webcam or selfie camera), so it is mirrored. */
export function facesUser(track: MediaStreamTrack): boolean {
  return track.getSettings().facingMode === 'user';
}

/** Applies torch and zoom where the camera supports them; ignores them otherwise. */
export async function applyTorchAndZoom(
  track: MediaStreamTrack,
  torch: boolean,
  zoom: number
): Promise<void> {
  const caps = capabilities(track);
  const advanced: Record<string, unknown> = {};
  if (caps.torch) advanced.torch = torch;
  if (caps.zoom && caps.zoom.max > caps.zoom.min) {
    advanced.zoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min, zoom));
  }
  if (Object.keys(advanced).length === 0) return;
  await track.applyConstraints({ advanced: [advanced as MediaTrackConstraintSet] });
}
