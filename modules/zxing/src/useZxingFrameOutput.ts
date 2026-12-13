import { useCallback, useEffect, useMemo, useRef } from 'react';
import { NitroModules } from 'react-native-nitro-modules';
import {
  CommonResolutions,
  useFrameOutput,
  type CameraFrameOutput,
  type CameraOrientation,
  type Frame,
  type Size,
} from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';

import type { DecodeOptions, ScanResult } from '../../../src/core/scan-result';
import { settleReads } from '../../../src/core/settle-reads';
import type { NativeBarcode, ZxingFrameReader } from './specs/ZxingFrameReader.nitro';
import { resolveOptions, toScanResult } from './toScanResult';

/** Size of the upright frame that result positions refer to, in pixels. */
export interface FrameSize {
  width: number;
  height: number;
}

export interface UseZxingFrameOutputProps {
  /** Reader options; every readable format and every "try" option by default. */
  options?: DecodeOptions;
  /** Frame buffer size. 720p by default: plenty for zxing and cheap to scan every frame. */
  targetResolution?: Size;
  /** When false, frames are dropped without decoding (the preview keeps running). */
  enabled?: boolean;
  /** Called on the React thread with every frame that contained at least one symbol. */
  onResults: (results: ScanResult[], frame: FrameSize) => void;
  onError?: (message: string) => void;
}

/** A zxing-cpp reader for use inside a VisionCamera frame processor (worklet). */
export function createZxingFrameReader(): ZxingFrameReader {
  return NitroModules.createHybridObject<ZxingFrameReader>('ZxingFrameReader');
}

/**
 * Clockwise rotation that turns the frame's pixel data upright. VisionCamera streams in
 * the sensor's orientation and reports how the pixels are rotated relative to the output.
 */
export function uprightRotation(orientation: CameraOrientation): number {
  'worklet';
  switch (orientation) {
    case 'right':
      return 270;
    case 'down':
      return 180;
    case 'left':
      return 90;
    default:
      return 0;
  }
}

/**
 * A VisionCamera frame output that runs zxing-cpp on the luma plane of every frame, on the
 * camera's frame-processor thread. Pass it to `<Camera outputs={[output]} />`.
 *
 * Positions are upright for the Camera's output orientation. To draw them over the preview,
 * which is always upright for the screen, give the Camera `orientationSource="interface"`:
 * VisionCamera's default follows the phone's tilt instead.
 */
export function useZxingFrameOutput({
  options,
  targetResolution = CommonResolutions.HD_16_9,
  enabled = true,
  onResults,
  onError,
}: UseZxingFrameOutputProps): CameraFrameOutput {
  const reader = useMemo(createZxingFrameReader, []);
  const optionsKey = JSON.stringify(options ?? {});
  const nativeOptions = useMemo(
    () => resolveOptions(JSON.parse(optionsKey) as DecodeOptions),
    [optionsKey]
  );

  const onResultsRef = useRef(onResults);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onResultsRef.current = onResults;
    onErrorRef.current = onError;
  });

  const deliver = useCallback((found: NativeBarcode[], width: number, height: number) => {
    onResultsRef.current(settleReads(found.map(toScanResult)), { width, height });
  }, []);
  const reportError = useCallback((message: string) => {
    onErrorRef.current?.(message);
  }, []);

  const onFrame = useCallback(
    (frame: Frame) => {
      'worklet';
      if (!enabled) {
        frame.dispose();
        return;
      }
      try {
        const luma = frame.getPlanes()[0];
        if (luma === undefined) return;
        const rotation = uprightRotation(frame.orientation);
        const found = reader.readLuminance(
          luma.getPixelBuffer(),
          luma.width,
          luma.height,
          luma.bytesPerRow,
          rotation,
          nativeOptions
        );
        if (found.length > 0) {
          const turned = rotation === 90 || rotation === 270;
          scheduleOnRN(
            deliver,
            found,
            turned ? luma.height : luma.width,
            turned ? luma.width : luma.height
          );
        }
      } catch (e) {
        scheduleOnRN(reportError, String(e));
      } finally {
        frame.dispose();
      }
    },
    [enabled, reader, nativeOptions, deliver, reportError]
  );

  return useFrameOutput({
    pixelFormat: 'yuv',
    targetResolution,
    // A busy decoder drops frames by design; don't log each one.
    onFrameDropped: () => {},
    onFrame,
  });
}
