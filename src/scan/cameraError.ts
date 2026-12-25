// Camera errors on iOS and Android. VisionCamera sends every one here.

/**
 * CameraX cancels what is still pending (a torch or zoom update) when the camera stops, as it does
 * each time Scan is left, and reports that as an error. Nothing went wrong.
 */
const STOPPED = /CameraControl\$OperationCanceledException: Camera is not active/;

/** Logs a camera error, as VisionCamera's own default does, unless it only says it stopped. */
export function logCameraError(error: Error): void {
  if (STOPPED.test(`${error.name}: ${error.message}`)) return;
  console.error(error);
}
