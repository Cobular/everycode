// Camera permission on iOS and Android, through VisionCamera. Web: useCameraPermission.web.ts.
import { useCallback } from 'react';
import { Linking } from 'react-native';
import { useCameraPermission as useVisionCameraPermission } from 'react-native-vision-camera';

import type { CameraPermission, CameraPermissionStatus } from './types';

export function fromVisionCameraStatus(status: string): CameraPermissionStatus {
  switch (status) {
    case 'authorized':
      return 'granted';
    case 'not-determined':
      return 'undetermined';
    default:
      // 'denied' and 'restricted' (parental controls, MDM): only Settings can change them.
      return 'denied';
  }
}

export function useCameraPermission(): CameraPermission {
  const { status, requestPermission } = useVisionCameraPermission();

  const request = useCallback(async (): Promise<CameraPermissionStatus> => {
    const granted = await requestPermission();
    return granted ? 'granted' : 'denied';
  }, [requestPermission]);

  const openSettings = useCallback(async () => {
    try {
      await Linking.openSettings();
      return true;
    } catch {
      return false;
    }
  }, []);

  return {
    status: fromVisionCameraStatus(status),
    request,
    openSettings,
    canOpenSettings: true,
  };
}
