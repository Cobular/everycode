// Dev-only test sheet for the web reader: decodes every fixture with zxing-wasm, then lets
// a human try a photo (file input, paste or drop) and the live webcam scanner, showing the
// raw ScanResult JSON. Opened from the "zxing" button (ZxingDevSheet.web). Throwaway: the
// real Scan screen comes in Phase 5.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ScanResult } from '@/core/scan-result';
import {
  pickAndDecodeImage,
  ScannerView,
  toSvgPoints,
  useImagePasteAndDrop,
  type CameraInfo,
  type Corners,
  type DecodedImage,
  type Size,
} from '@/scan';
import { monoFontFamily, spacing, typography, useTheme } from '@/ui/theme';

import { ZXING_FIXTURES } from '../fixtures/fixtures';
import { decodeImage, getZxingWebReader, zxingVersion } from '../index.web';
import { zxingWasmUrl } from '../src/web/client';
import { checkFixture, scanResultJson, type Outcome } from './checkFixture';

function Outline({ corners, label }: { corners: Corners; label: string }) {
  const [tl] = corners;
  return (
    <g>
      <polygon
        points={toSvgPoints(corners)}
        fill="rgba(47,91,234,0.15)"
        stroke="#2F5BEA"
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <text x={tl.x} y={tl.y - 6} fill="#2F5BEA" fontSize={14} fontWeight={600}>
        {label}
      </text>
    </g>
  );
}

function PhotoResult({ image }: { image: DecodedImage }) {
  const { width, height } = image;
  if (width === 0 || height === 0) return null;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxHeight: 360 }}>
      <image href={image.uri} width={width} height={height} />
      {image.results.map((r, i) => (
        <Outline key={i} corners={r.position} label={`${i + 1} ${r.format}`} />
      ))}
    </svg>
  );
}

function LiveCheck({ onResults }: { onResults: (r: ScanResult[]) => void }) {
  const { colors } = useTheme();
  const [inView, setInView] = useState<{ results: ScanResult[]; corners: Corners[] }>({
    results: [],
    corners: [],
  });
  const [status, setStatus] = useState('Starting the camera…');
  const [info, setInfo] = useState<CameraInfo | null>(null);
  const [torch, setTorch] = useState(false);
  return (
    <View style={styles.gap}>
      <View style={styles.camera}>
        <ScannerView
          style={StyleSheet.absoluteFill}
          torch={torch}
          onCameraInfo={(i) => {
            setInfo(i);
            setStatus('Point the camera at a code.');
          }}
          onError={setStatus}
          onResults={(results, frame: Size, corners) => {
            setInView({ results, corners });
            if (results.length > 0) {
              setStatus(`${results.length} in ${frame.width}×${frame.height}`);
              onResults(results);
            }
          }}
        />
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
          {inView.corners.map((c, i) => (
            <Outline key={i} corners={c} label={`${i + 1} ${inView.results[i]?.format ?? ''}`} />
          ))}
        </svg>
      </View>
      <Text style={[styles.mono, { color: colors.secondaryText }]}>
        {status}{' '}
        {info
          ? `· torch ${info.hasTorch ? 'yes' : 'no'} · zoom ${info.zoom ? `${info.zoom.min}–${info.zoom.max}` : 'fixed'}`
          : ''}
      </Text>
      {info?.hasTorch && (
        <Pressable onPress={() => setTorch((t) => !t)}>
          <Text style={[typography.body, { color: colors.accentText }]}>
            Torch {torch ? 'off' : 'on'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export default function ZxingTestScreen() {
  const { colors } = useTheme();
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [reader, setReader] = useState('loading');
  const [live, setLive] = useState(false);
  const [image, setImage] = useState<DecodedImage | null>(null);
  const [json, setJson] = useState('');
  const [error, setError] = useState('');

  const run = useCallback(async () => {
    setOutcomes([]);
    const all: Outcome[] = [];
    for (const fixture of ZXING_FIXTURES) {
      all.push(await checkFixture(fixture, decodeImage));
      setOutcomes([...all]);
    }
    const failed = all.filter((o) => !o.pass);
    console.log(
      `[dev-zxing] zxing-wasm ${zxingVersion}: ${all.length - failed.length}/${all.length} passed` +
        failed.map((o) => `\n  FAIL ${o.id}: ${o.detail}`).join('')
    );
  }, []);

  useEffect(() => {
    getZxingWebReader().then(
      (r) => setReader(`${r.inWorker ? 'Web Worker' : 'main thread'} · ${zxingWasmUrl()}`),
      (e: unknown) => setReader(`failed: ${String(e)}`)
    );
    void run();
  }, [run]);

  const show = (decoded: DecodedImage) => {
    setImage(decoded);
    setJson(scanResultJson(decoded.results));
    setError(decoded.results.length === 0 ? 'No codes found.' : '');
  };
  const { dragging } = useImagePasteAndDrop({ onDecoded: show, onError: setError });

  const passed = outcomes.filter((o) => o.pass).length;
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <Text style={[typography.detailTitle, { color: colors.text }]}>
        zxing-wasm {zxingVersion}
      </Text>
      <Text testID="dev-zxing-reader" style={[styles.mono, { color: colors.secondaryText }]}>
        {reader}
      </Text>
      <Text testID="dev-zxing-summary" style={[typography.body, { color: colors.text }]}>
        {passed}/{ZXING_FIXTURES.length} passed
        {outcomes.length < ZXING_FIXTURES.length ? ' (running)' : ''}
      </Text>
      {outcomes
        .filter((o) => !o.pass)
        .map((o) => (
          <Text key={o.id} style={[styles.mono, { color: colors.destructive }]}>
            FAIL {o.id}: {o.detail}
          </Text>
        ))}

      <Text style={[typography.body, { color: colors.text }]}>
        {dragging ? 'Drop the image to scan it.' : 'Paste or drop an image anywhere, or:'}
      </Text>
      <View style={styles.row}>
        <Pressable
          testID="dev-zxing-pick"
          onPress={() =>
            pickAndDecodeImage().then(
              (d) => d && show(d),
              (e: unknown) => setError(String(e))
            )
          }
        >
          <Text style={[typography.body, { color: colors.accentText }]}>Choose image</Text>
        </Pressable>
        <Pressable onPress={() => setLive((v) => !v)}>
          <Text style={[typography.body, { color: colors.accentText }]}>
            {live ? 'Stop camera' : 'Live camera'}
          </Text>
        </Pressable>
      </View>
      {live && <LiveCheck onResults={(r) => setJson(scanResultJson(r))} />}
      {!!error && <Text style={{ color: colors.destructive }}>{error}</Text>}
      {image && <PhotoResult image={image} />}
      {!!json && (
        <Text testID="dev-zxing-json" selectable style={[styles.mono, { color: colors.text }]}>
          {json}
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.screenMargin, gap: 8 },
  row: { flexDirection: 'row', gap: 16 },
  gap: { gap: 8 },
  mono: { fontFamily: monoFontFamily, fontSize: 11 },
  camera: { width: '100%', maxWidth: 640, aspectRatio: 4 / 3, backgroundColor: '#000' },
});
