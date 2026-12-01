// Live scanner for the web: getUserMedia into a <video>, frames decoded by zxing-wasm in a
// Web Worker. Same props as the native ScannerView.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { getZxingWebReader } from '../../modules/zxing/src/web/client';
import { resultsToView, type Size } from './geometry';
import { createResultGate } from './resultGate';
import type { ScannerViewProps } from './types';
import { reportCameraOutcome, statusFromCameraError } from './useCameraPermission.web';
import { applyTorchAndZoom, cameraInfo, facesUser, openCamera, stopCamera } from './web/camera';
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
  onResults,
  paused = false,
  active = true,
  torch = false,
  zoom = 1,
  formats,
  style,
  onCameraInfo,
  onError,
}: ScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [view, setView] = useState<Size>({ width: 0, height: 0 });
  const [mirrored, setMirrored] = useState(false);

  const latest = useRef({ onResults, onError, onCameraInfo, view, mirrored, paused });
  useEffect(() => {
    latest.current = { onResults, onError, onCameraInfo, view, mirrored, paused };
  });

  // Created in an effect: the gate's callback reads the latest props.
  const gate = useRef<ReturnType<typeof createResultGate> | null>(null);
  useEffect(() => {
    const g = createResultGate((results, frame) => {
      const l = latest.current;
      l.onResults(results, frame, resultsToView(results, frame, l.view, 'cover', l.mirrored));
    });
    gate.current = g;
    return g.cancel;
  }, []);
  useEffect(() => {
    if (paused || !active) gate.current?.cancel();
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
    applyTorchAndZoom(track, torch, zoom).catch((e: unknown) =>
      latest.current.onError?.(String(e))
    );
  }, [stream, torch, zoom]);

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
          onDecoded: (d) => gate.current?.push(d.results, { width: d.width, height: d.height }),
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
