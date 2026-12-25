// Live scanner for iOS and Android: VisionCamera preview plus the zxing-cpp frame output.
// The web build uses ScannerView.web.tsx with the same props.
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import {
  type SharedValue,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import {
  Camera,
  useCameraDevice,
  useCameraPermission as useVisionCameraPermission,
  type CameraDevice,
  type CameraRef,
} from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';

import { useZxingFrameOutput } from '../../modules/zxing';
import { logCameraError, logUpdateError } from './cameraError';
import type { Size } from './geometry';
import { codesInView, createCodeTracker } from './tracker';
import type { ScannerViewProps } from './types';
import { clamp } from './zoom';

/**
 * Device zoom factor of the main (1×) lens. On a virtual device that includes an
 * ultra-wide, zoom 1 is the ultra-wide and the main lens starts at the first switch-over.
 */
export function neutralZoom(device: CameraDevice): number {
  const hasUltraWide = device.physicalDevices.some((d) => d.type === 'ultra-wide-angle');
  return hasUltraWide ? (device.zoomLensSwitchFactors[0] ?? 1) : 1;
}

/**
 * Where each lens takes over, in lens units, from the widest; null if the camera does not say
 * (VisionCamera has no lens factors on Android).
 */
export function lensFactors(device: CameraDevice): number[] | null {
  if (Platform.OS === 'android') return null;
  const neutral = neutralZoom(device);
  return [device.minZoom, ...device.zoomLensSwitchFactors].map((z) => z / neutral);
}

export function ScannerView({
  ref,
  onCodes,
  paused = false,
  active = true,
  torch = false,
  zoom,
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
          ? {
              min: device.minZoom / neutral,
              max: device.maxZoom / neutral,
              lenses: lensFactors(device),
            }
          : null,
    });
    // Report once per device.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setView({ width, height });
  };

  const minZoom = device?.minZoom ?? 1;
  const maxZoom = device?.maxZoom ?? 1;
  const still = useSharedValue(1);
  const wanted = zoom ?? still;
  const deviceZoom = useDerivedValue(() => clamp(wanted.get() * neutral, minZoom, maxZoom));

  const camera = useRef<CameraRef>(null);
  useImperativeHandle(ref, () => ({
    focusAt: (point) =>
      device?.supportsFocusMetering && camera.current
        ? camera.current.focusTo(point, { responsiveness: 'snappy' })
        : null,
  }));
  // On Android each zoom is sent on a thread of its own, so the last two of a movement can arrive
  // the wrong way round. Once zoom has been still for a moment, its value is sent again.
  const settling = useSharedValue<ReturnType<typeof setTimeout> | null>(null);
  const resendZoom = () => {
    camera.current?.controller?.setZoom(deviceZoom.get()).catch(logUpdateError);
  };
  useAnimatedReaction(
    () => deviceZoom.get(),
    (now, before) => {
      if (before === null || now === before) return;
      const timer = settling.get();
      if (timer !== null) clearTimeout(timer);
      settling.set(setTimeout(() => scheduleOnRN(resendZoom), 100));
    }
  );

  // CameraX drops zoom and torch when the camera stops, so they are set again when it is back.
  const onStarted = () => {
    const controller = camera.current?.controller;
    if (!device || !controller) return;
    controller.setZoom(deviceZoom.get()).catch(logUpdateError);
    if (torch && device.hasTorch) controller.setTorchMode('on').catch(logUpdateError);
  };

  return (
    <View style={[styles.container, style]} onLayout={onLayout}>
      {device !== undefined && hasPermission && (
        <Camera
          ref={camera}
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={active}
          outputs={[output]}
          // Frames are read upright for the screen, as the preview is drawn. VisionCamera's
          // default follows the phone's tilt, which turns every outline whenever the phone and
          // the screen disagree: rotation lock on, upside down, or tilted over a table.
          orientationSource="interface"
          torchMode={device.hasTorch ? (torch ? 'on' : 'off') : undefined}
          zoom={deviceZoom as SharedValue<number>}
          resizeMode="cover"
          onStarted={onStarted}
          onError={logCameraError}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden', backgroundColor: '#000' },
});
