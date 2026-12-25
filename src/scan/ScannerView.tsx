// Live scanner for iOS and Android: VisionCamera preview plus the zxing-cpp frame output.
// The web build uses ScannerView.web.tsx with the same props.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraPermission as useVisionCameraPermission,
  type CameraDevice,
} from 'react-native-vision-camera';

import { useZxingFrameOutput } from '../../modules/zxing';
import { logCameraError } from './cameraError';
import type { Size } from './geometry';
import { codesInView, createCodeTracker } from './tracker';
import type { ScannerViewProps } from './types';

/**
 * Device zoom factor of the main (1×) lens. On a virtual device that includes an
 * ultra-wide, zoom 1 is the ultra-wide and the main lens starts at the first switch-over.
 */
export function neutralZoom(device: CameraDevice): number {
  const hasUltraWide = device.physicalDevices.some((d) => d.type === 'ultra-wide-angle');
  return hasUltraWide ? (device.zoomLensSwitchFactors[0] ?? 1) : 1;
}

export function ScannerView({
  onCodes,
  paused = false,
  active = true,
  torch = false,
  zoom = 1,
  formats,
  style,
  onCameraInfo,
  onError,
}: ScannerViewProps) {
  const device = useCameraDevice('back', {
    physicalDevices: ['ultra-wide-angle', 'wide-angle', 'telephoto'],
  });
  const { hasPermission } = useVisionCameraPermission();
  const [view, setView] = useState<Size>({ width: 0, height: 0 });

  const latest = useRef({ onCodes, onError, view });
  useEffect(() => {
    latest.current = { onCodes, onError, view };
  });

  // Created in an effect: the tracker's callback reads the latest props.
  const tracker = useRef<ReturnType<typeof createCodeTracker> | null>(null);
  useEffect(() => {
    const t = createCodeTracker((codes, frame) => {
      const { onCodes: emit, view: size } = latest.current;
      emit(codesInView(codes, frame, size), frame);
    });
    tracker.current = t;
    return t.cancel;
  }, []);
  useEffect(() => {
    if (paused || !active) tracker.current?.cancel();
  }, [paused, active]);

  const formatsKey = (formats ?? []).join(',');
  const options = useMemo(
    () => (formatsKey ? { formats: formatsKey.split(',') } : undefined),
    [formatsKey]
  );
  const output = useZxingFrameOutput({
    options,
    enabled: !paused && active,
    onResults: (results, frame) => tracker.current?.push(results, frame),
    onError: (message) => latest.current.onError?.(message),
  });

  const neutral = device ? neutralZoom(device) : 1;
  useEffect(() => {
    if (!device) return;
    onCameraInfo?.({
      hasTorch: device.hasTorch,
      zoom:
        device.maxZoom > device.minZoom
          ? { min: device.minZoom / neutral, max: device.maxZoom / neutral }
          : null,
    });
    // Report once per device.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setView({ width, height });
  };

  const deviceZoom = device
    ? Math.min(device.maxZoom, Math.max(device.minZoom, zoom * neutral))
    : undefined;

  return (
    <View style={[styles.container, style]} onLayout={onLayout}>
      {device !== undefined && hasPermission && (
        <Camera
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={active}
          outputs={[output]}
          // Frames are read upright for the screen, as the preview is drawn. VisionCamera's
          // default follows the phone's tilt, which turns every outline whenever the phone and
          // the screen disagree: rotation lock on, upside down, or tilted over a table.
          orientationSource="interface"
          torchMode={device.hasTorch ? (torch ? 'on' : 'off') : undefined}
          onError={logCameraError}
          zoom={deviceZoom}
          resizeMode="cover"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden', backgroundColor: '#000' },
});
