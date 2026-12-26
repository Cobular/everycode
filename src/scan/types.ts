import type { Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import type { Point, ScanResult } from '@/core/scan-result';

import type { Corners, Size } from './geometry';
import type { ZoomRange } from './zoom';

export type { Point };

export type CameraPermissionStatus = 'undetermined' | 'granted' | 'denied';

export interface CameraPermission {
  status: CameraPermissionStatus;
  /** Asks for the camera (the system prompt); resolves with the new status. */
  request(): Promise<CameraPermissionStatus>;
  /** Opens the app's system settings. Resolves false where that is impossible (web). */
  openSettings(): Promise<boolean>;
  canOpenSettings: boolean;
}

/** What the camera in use can do, for showing or hiding the torch and zoom controls. */
export interface CameraInfo {
  hasTorch: boolean;
  /**
   * Zoom range in ScannerView `zoom` units (1 = the main lens), and where each lens takes over
   * (null where the platform does not say); null if zoom is fixed.
   */
  zoom: (ZoomRange & { lenses: number[] | null }) | null;
}

/** A code in the camera frame, followed from frame to frame. */
export interface CodeInView {
  /** Stable while the code stays in view. Two copies of one code have different ids. */
  id: string;
  /** The latest reading. */
  result: ScanResult;
  /** Its corners in the ScannerView's own coordinates, ready for an outline. */
  corners: Corners;
}

export interface ScannerHandle {
  /**
   * Focuses on a point in the view. Resolves once focused, rejects if that was cut short; null
   * where the camera cannot focus on a point.
   */
  focusAt(point: Point): Promise<void> | null;
}

export interface ScannerViewProps {
  ref?: Ref<ScannerHandle>;
  /**
   * The codes in the camera frame, after every frame that had codes in it. A code the reader
   * misses for a moment stays where it was last read, so each code arrives once and leaves
   * once; called with [] when the last one has left. `frame` is the size (px) of the frame
   * that was read.
   */
  onCodes(codes: CodeInView[], frame: Size): void;
  /** Stop reading codes; the preview keeps running. */
  paused?: boolean;
  /** Turn the camera off entirely (e.g. when the Scan tab is not focused). Default true. */
  active?: boolean;
  torch?: boolean;
  /**
   * 1 = the main lens; 0.5 the ultra-wide where there is one; 2 = 2×. Clamped; 1 if
   * left out. A shared value, so the camera follows it without a render.
   */
  zoom?: Readonly<SharedValue<number>>;
  /** zxing format names to look for; all readable formats by default. */
  formats?: string[];
  style?: StyleProp<ViewStyle>;
  onCameraInfo?(info: CameraInfo): void;
  onError?(message: string): void;
}

/** An image picked, pasted or dropped, as soon as it is opened (before it is read). */
export interface OpenedImage {
  /** Displayable URI (file:// on native, blob: on web). */
  uri: string;
  /** Size (px) that result positions refer to; 0 if unknown. */
  width: number;
  height: number;
}

/** An image picked, pasted or dropped, with every code in it. */
export interface DecodedImage extends OpenedImage {
  results: ScanResult[];
}
