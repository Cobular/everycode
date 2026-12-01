// Scan before the camera is allowed (DESIGN.md, "Camera permission"): one line saying codes
// are read on the device and nothing is uploaded, "Allow camera" and "Scan a photo instead";
// or, when the camera was denied, "Camera access is off" with "Open Settings".
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { radii, scanTheme } from '@/ui/theme';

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
  const { colors } = scanTheme;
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
      {(showAllow || showSettings) && (
        <Pressable
          accessibilityRole="button"
          onPress={showAllow ? onAllow : onOpenSettings}
          style={({ pressed }) => [
            styles.primary,
            { backgroundColor: colors.accent, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={styles.primaryText}>{showAllow ? 'Allow camera' : 'Open Settings'}</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={onScanPhoto}
        style={({ pressed }) => [styles.secondary, { opacity: pressed ? 0.75 : 1 }]}
      >
        <Icon name="photo" size={19} color="#FFFFFF" />
        <Text style={styles.secondaryText}>Scan a photo instead</Text>
      </Pressable>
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
  title: { fontSize: 26, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 23, color: '#B9BCC6', textAlign: 'center' },
  primary: {
    marginTop: 10,
    width: '100%',
    maxWidth: 420,
    height: 52,
    borderRadius: radii.capsule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontSize: 17, fontWeight: '600', color: '#FFFFFF' },
  secondary: {
    width: '100%',
    maxWidth: 420,
    height: 48,
    borderRadius: radii.capsule,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryText: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
});
