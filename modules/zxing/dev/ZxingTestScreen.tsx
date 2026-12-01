// Dev-only test sheet for the native zxing module: decodes one generated image per readable
// format with decodeImage() and checks the format and text, then offers a live camera check
// through the VisionCamera frame output. Opened from the dev menu (ZxingDevSheet).
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';

import { monoFontFamily, spacing, typography, useTheme } from '@/ui/theme';

import { ZXING_FIXTURES } from '../fixtures/fixtures';
import { decodeImage, useZxingFrameOutput, zxingVersion } from '../index';
import { checkFixture, type Outcome } from './checkFixture';

function LiveCheck() {
  const { colors } = useTheme();
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const [last, setLast] = useState('Point the camera at a code.');
  const output = useZxingFrameOutput({
    onResults: (results, frame) =>
      setLast(
        `${results.length} in ${frame.width}x${frame.height}: ${results
          .map((r) => `${r.format} ${JSON.stringify(r.text)}`)
          .join(', ')}`
      ),
    onError: (message) => setLast(`Error: ${message}`),
  });

  useEffect(() => {
    if (!hasPermission) void requestPermission();
  }, [hasPermission, requestPermission]);

  if (device === undefined) {
    return <Text style={[typography.secondary, { color: colors.secondaryText }]}>No camera.</Text>;
  }
  return (
    <View>
      <Camera style={styles.camera} device={device} isActive={hasPermission} outputs={[output]} />
      <Text style={[styles.mono, { color: colors.text }]}>{last}</Text>
    </View>
  );
}

export default function ZxingTestScreen() {
  const { colors } = useTheme();
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [live, setLive] = useState(false);

  const run = useCallback(async () => {
    setOutcomes([]);
    const all: Outcome[] = [];
    for (const fixture of ZXING_FIXTURES) {
      all.push(await checkFixture(fixture, decodeImage));
      setOutcomes([...all]);
    }
    const failed = all.filter((o) => !o.pass);
    console.log(
      `[dev-zxing] zxing-cpp ${zxingVersion}: ${all.length - failed.length}/${all.length} passed` +
        failed.map((o) => `\n  FAIL ${o.id}: ${o.detail}`).join('')
    );
  }, []);

  useEffect(() => {
    if (__DEV__) void run();
  }, [run]);

  if (!__DEV__) return null;

  const passed = outcomes.filter((o) => o.pass).length;
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text style={[typography.detailTitle, { color: colors.text }]}>zxing-cpp {zxingVersion}</Text>
      <Text testID="dev-zxing-summary" style={[typography.body, { color: colors.text }]}>
        {passed}/{ZXING_FIXTURES.length} passed
        {outcomes.length < ZXING_FIXTURES.length ? ' (running)' : ''}
      </Text>
      <Pressable onPress={() => void run()}>
        <Text style={[typography.body, { color: colors.accentText }]}>Run again</Text>
      </Pressable>
      {outcomes.map((o) => (
        <View key={o.id} style={styles.row}>
          <Text
            style={[typography.rowTitle, { color: o.pass ? colors.success : colors.destructive }]}
          >
            {o.pass ? 'PASS' : 'FAIL'} {o.id}
          </Text>
          <Text style={[styles.mono, { color: colors.secondaryText }]}>{o.detail}</Text>
        </View>
      ))}
      <Pressable onPress={() => setLive((v) => !v)}>
        <Text style={[typography.body, { color: colors.accentText }]}>
          {live ? 'Stop camera' : 'Live camera check'}
        </Text>
      </Pressable>
      {live && <LiveCheck />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.screenMargin, gap: 8 },
  row: { gap: 2 },
  mono: { fontFamily: monoFontFamily, fontSize: 11 },
  camera: { width: '100%', aspectRatio: 3 / 4 },
});
