// Live scanner for the web: getUserMedia into a <video>, frames decoded by zxing-wasm in a
// Web Worker. Same props as the native ScannerView.
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useAnimatedReaction, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { getZxingWebReader } from '../../modules/zxing/src/web/client';
import type { Size } from './geometry';
import { codesInView, createCodeTracker } from './tracker';
import type { ScannerViewProps } from './types';
import { reportCameraOutcome, statusFromCameraError } from './useCameraPermission.web';
import {
  cameraInfo,
  cameraSettings,
  type CameraSettings,
  facesUser,
  openCamera,
  stopCamera,
} from './web/camera';
import { startFrameLoop } from './web/frameLoop';

export function cameraErrorMessage(error: unknown): string {
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera access is off.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera found.';
    case 'NotReadableError':
      return 'The camera is in use by another app.';
    default:
      return String(error);
  }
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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [view, setView] = useState<Size>({ width: 0, height: 0 });
  const [mirrored, setMirrored] = useState(false);
  const settings = useRef<CameraSettings | null>(null);
  const still = useSharedValue(1);
  const wanted = zoom ?? still;

  const latest = useRef({ onCodes, onError, onCameraInfo, view, mirrored, paused });
  useEffect(() => {
    latest.current = { onCodes, onError, onCameraInfo, view, mirrored, paused };
  });

  // Created in an effect: the tracker's callback reads the latest props.
  const tracker = useRef<ReturnType<typeof createCodeTracker> | null>(null);
  useEffect(() => {
    const t = createCodeTracker((codes, frame) => {
      const l = latest.current;
      l.onCodes(codesInView(codes, frame, l.view, l.mirrored), frame);
    });
    tracker.current = t;
    return t.cancel;
  }, []);
  useEffect(() => {
    if (paused || !active) tracker.current?.cancel();
  }, [paused, active]);

  // Open the camera while active; release it (the webcam light goes off) otherwise.
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let opened: MediaStream | null = null;
    openCamera().then(
      (s) => {
        if (cancelled) {
          stopCamera(s);
          return;
        }
        opened = s;
        reportCameraOutcome('granted');
        const track = s.getVideoTracks()[0];
        if (track) {
          setMirrored(facesUser(track));
          latest.current.onCameraInfo?.(cameraInfo(track));
        }
        setStream(s);
      },
      (e: unknown) => {
        if (cancelled) return;
        reportCameraOutcome(statusFromCameraError(e));
        latest.current.onError?.(cameraErrorMessage(e));
      }
    );
    return () => {
      cancelled = true;
      stopCamera(opened);
      setStream(null);
    };
  }, [active]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) video.play().catch(() => {});
  }, [stream]);

  useEffect(() => {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    settings.current = cameraSettings(track, (e) => latest.current.onError?.(String(e)));
    return () => {
      settings.current = null;
    };
  }, [stream]);
  useEffect(() => {
    settings.current?.set({ torch, zoom: wanted.get() });
  }, [stream, torch, wanted]);
  const applyZoom = (z: number) => settings.current?.set({ zoom: z });
  useAnimatedReaction(
    () => wanted.get(),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(applyZoom, now);
    }
  );

  // Browsers have no way to focus on a point that works across cameras.
  useImperativeHandle(ref, () => ({ focusAt: () => null }), []);

  const formatsKey = (formats ?? []).join(',');
  useEffect(() => {
    const video = videoRef.current;
    if (!stream || !video) return;
    const options = formatsKey ? { formats: formatsKey.split(',') } : undefined;
    let stop: (() => void) | null = null;
    let cancelled = false;
    getZxingWebReader().then(
      (reader) => {
        if (cancelled) return;
        stop = startFrameLoop({
          video,
          acceptsBitmaps: reader.acceptsBitmaps,
          read: (frame) => reader.readFrame(frame, options),
          isPaused: () => latest.current.paused,
          onDecoded: (d) => tracker.current?.push(d.results, { width: d.width, height: d.height }),
          onError: (message) => latest.current.onError?.(message),
        });
      },
      (e: unknown) => latest.current.onError?.(String(e))
    );
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [stream, formatsKey]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setView({ width, height });
  };

  return (
    <View style={[styles.container, style]} onLayout={onLayout}>
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: mirrored ? 'scaleX(-1)' : undefined,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden', backgroundColor: '#000' },
});
