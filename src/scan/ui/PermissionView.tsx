// Scan before the camera is allowed (DESIGN.md, "Camera permission"): one line saying codes
// are read on the device and nothing is uploaded, "Allow camera" and "Scan a photo instead";
// or, when the camera was denied, "Camera access is off" with "Open Settings".
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { font } from '@/ui/theme';

const DEVICE = Platform.OS === 'web' ? 'device' : 'phone';

export interface PermissionViewProps {
  denied: boolean;
  canOpenSettings: boolean;
  /** A camera problem that is not about permission ("No camera found."). */
  problem?: string | null;
  onAllow(): void;
  onOpenSettings(): void;
  onScanPhoto(): void;
}

export function PermissionView({
  denied,
  canOpenSettings,
  problem,
  onAllow,
  onOpenSettings,
  onScanPhoto,
}: PermissionViewProps) {
  const title = problem
    ? problem.replace(/\.$/, '')
    : denied
      ? 'Camera access is off'
      : 'Scan with your camera';
  const showAllow = !denied && !problem;
  const showSettings = denied && !problem && canOpenSettings;
  return (
    <View style={styles.screen}>
      <View style={styles.badge}>
        <Icon name="camera" size={44} color="#FFFFFF" weight={1.5} />
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {showAllow && (
        <Text style={styles.body}>{`Codes are read on your ${DEVICE}. Nothing is uploaded.`}</Text>
      )}
      <View style={styles.buttons}>
        {(showAllow || showSettings) && (
          <Button
            label={showAllow ? 'Allow camera' : 'Open Settings'}
            variant="filled"
            fill
            onCamera
            onPress={showAllow ? onAllow : onOpenSettings}
          />
        )}
        <Button label="Scan a photo instead" fill onCamera onPress={onScanPhoto} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#111214',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 18,
  },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...font('title1', 'bold'), color: '#FFFFFF', textAlign: 'center' },
  body: { ...font('body'), color: '#B9BCC6', textAlign: 'center' },
  buttons: { alignSelf: 'stretch', maxWidth: 420, gap: 12, marginTop: 10 },
});
