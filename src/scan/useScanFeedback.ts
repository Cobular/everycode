// The tick on each new code (DESIGN.md, "Scan"): a haptic tick, and a short sound when the
// user turned "Sound on scan" on. Off by default; never plays through the silent switch.
import { type AudioPlayer, createAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useSettings } from '@/settings/SettingsProvider';

const SCAN_SOUND = require('../../assets/sounds/scan.wav') as number;

export function useScanFeedback(): () => void {
  const { settings } = useSettings();
  const { hapticTick, soundOnScan } = settings;
  const player = useRef<AudioPlayer | null>(null);

  useEffect(() => {
    if (!soundOnScan) return;
    let created: AudioPlayer | null = null;
    try {
      created = createAudioPlayer(SCAN_SOUND);
      created.volume = 0.6;
      player.current = created;
    } catch {
      player.current = null;
    }
    return () => {
      player.current = null;
      created?.remove();
    };
  }, [soundOnScan]);

  return () => {
    // Web has no haptics (expo-haptics would fall back to navigator.vibrate).
    if (hapticTick && Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    const p = player.current;
    if (soundOnScan && p) {
      try {
        void p.seekTo(0).then(() => p.play());
      } catch {
        // Audio is best effort.
      }
    }
  };
}
