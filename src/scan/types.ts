import type { StyleProp, ViewStyle } from 'react-native';

import type { ScanResult } from '@/core/scan-result';

import type { Corners, Size } from './geometry';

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
  /** Zoom range in ScannerView `zoom` units (1 = the main lens); null if fixed. */
  zoom: { min: number; max: number } | null;
}

export interface ScannerViewProps {
  /**
   * Every frame that contained codes, with all of them. Called once with [] when codes
   * leave the frame. `frame` is the size (px) that positions refer to; `inView` holds each
   * result's corners mapped into this view's own coordinates, ready for outlines.
   */
  onResults(results: ScanResult[], frame: Size, inView: Corners[]): void;
  /** Stop reading codes; the preview keeps running. */
  paused?: boolean;
  /** Turn the camera off entirely (e.g. when the Scan tab is not focused). Default true. */
  active?: boolean;
  torch?: boolean;
  /** 1 = the main lens; 0.5 the ultra-wide where there is one; 2 = 2×. Clamped. */
  zoom?: number;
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
