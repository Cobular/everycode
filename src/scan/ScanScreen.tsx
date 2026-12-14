// Scan (DESIGN.md, "Scan"): the camera full screen, outlines on every code, the top bar
// (torch, format filter, scan from a photo), Batch and zoom above the result card, and the
// card, the several-codes list or the batch tray. A photo, or an image pasted or dropped on web,
// takes the camera's place while it is open, with the same outlines on its codes. Every scan
// saves to the library unless Settings say otherwise. Dark in both modes. In the wide layout it
// is embedded in the detail pane.
import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  type GestureResponderEvent,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DecodeOptions, ScanResult } from '@/core/scan-result';
import type { ScanSource } from '@/core/model';
import { notifyLibraryChanged, useCodeStore } from '@/data/StoreProvider';
import { acceptsResult, formatFilterLabel, readerFormats } from '@/settings/model';
import { SCAN_FORMATS_HREF } from '@/settings/navigation';
import { useSettings } from '@/settings/SettingsProvider';
import { GlassButton, GlassSurface } from '@/ui/GlassButton';
import { Icon } from '@/ui/Icon';
import { accent, font, glass, withAlpha } from '@/ui/theme';

import { autoOpenTarget, type CardAction, cardActions } from './cardActions';
import { type Corners, containsPoint, expandCorners, type Rect, resultsToBox } from './geometry';
import { performCardAction } from './performAction';
import { pickAndDecodeImage, releaseImage } from './pickImage';
import { ScannerView } from './ScannerView';
import {
  createDescriber,
  createSession,
  dismissCard,
  finishBatch,
  isSelected,
  markSaved,
  outlineNumber,
  receive,
  type ScanSession,
  type SeenCode,
  selectCode,
  selectKey,
  setBatch,
  settle,
} from './session';
import type { CameraInfo, CodeInView, DecodedImage, OpenedImage } from './types';
import { useCameraPermission } from './useCameraPermission';
import { useImagePasteAndDrop } from './useImagePasteAndDrop';
import { useScanFeedback } from './useScanFeedback';
import { DockedCard } from './ui/DockedCard';
import { Outlines } from './ui/Outlines';
import { PermissionView } from './ui/PermissionView';
import { PhotoView } from './ui/PhotoView';
import { BatchTray, MultiCard, NoticeCard, ReadingCard, SingleCard } from './ui/ResultCard';
import { ResultSheet } from './ui/ResultSheet';

/** Room for the floating tab bar under the card (DESIGN.md, "Glass"). */
const BOTTOM_CLEARANCE = Platform.select({
  ios: glass.tabBar.height + glass.tabBar.bottomOffset + 12,
  default: 12,
});

/** Space between a photo and the top bar, and between a photo and the card. */
const PHOTO_GAP = 12;

const ZOOM_STEPS = [0.5, 1, 2] as const;
/** As far as a pinch zooms in, whatever the lens allows: past this a code is only blur. */
const MAX_PINCH_ZOOM = 10;

interface Outline {
  /** The code's id in the camera frame (two copies of one code differ). */
  id: string;
  /** The code's key (session.resultKey), for its number and selection. */
  key: string;
  corners: Corners;
  /** `<format> · <type>` for the chip. */
  label: string;
}

/** A photo, or a pasted or dropped image, shown in the camera's place while it is open. */
interface Photo extends OpenedImage {
  source: ScanSource;
  /** The codes read from it, in reading order; null while it is being read. */
  codes: SeenCode[] | null;
}

/** A photo's outlines in Scan's coordinates, once it has been read and laid out. */
function photoOutlines(photo: Photo, frame: Rect | null): Outline[] {
  const codes = photo.codes;
  if (!codes || !frame) return [];
  const corners = resultsToBox(
    codes.map((c) => c.result),
    photo,
    frame
  );
  // Ids by position: a photo can hold two copies of one code.
  return corners.map((at, i) => ({
    id: `photo-${i}`,
    key: codes[i]!.key,
    corners: at,
    label: codes[i]!.secondary,
  }));
}

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

export interface ScanScreenProps {
  /** Wide layout: shown in the detail pane next to the library list. */
  embedded?: {
    /** Opens a saved code in the detail pane (Details on the card). */
    onOpenCode(id: string): void;
  };
}

export function ScanScreen({ embedded }: ScanScreenProps = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { settings } = useSettings();
  const store = useCodeStore();
  const permission = useCameraPermission();
  const tick = useScanFeedback();
  const appActive = useAppActive();

  const [focused, setFocused] = useState(true);
  // Closing the sheet for navigation: the next screen opens once the sheet has gone, since
  // nothing can be pushed or presented under it. A photo keeps its card meanwhile, so the
  // sheet comes back with it once Scan is in front again (onSheetClosed).
  const [leaving, setLeaving] = useState(false);
  // The result sheet was swiped down: it stays down, as a pill that brings it back, until asked
  // for again. Codes read meanwhile wait behind the pill instead of raising the sheet.
  const [tucked, setTucked] = useState(false);
  const tuckedRef = useRef(false);
  const tuck = (down: boolean) => {
    tuckedRef.current = down;
    setTucked(down);
  };
  const sheetShownRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setLeaving(false);
      };
    }, [])
  );

  const [session, setSession] = useState<ScanSession>(() =>
    createSession(settings.startInBatchMode)
  );
  const sessionRef = useRef(session);
  const apply = (next: ScanSession) => {
    sessionRef.current = next;
    setSession(next);
  };

  const describer = useRef<ReturnType<typeof createDescriber> | null>(null);
  const describe = (result: ScanResult): SeenCode => {
    describer.current ??= createDescriber();
    return describer.current(result);
  };

  const [outlines, setOutlines] = useState<Outline[]>([]);
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [cameraInfo, setCameraInfo] = useState<CameraInfo | null>(null);
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const [photo, setPhotoState] = useState<Photo | null>(null);
  const photoRef = useRef<Photo | null>(null);
  const setPhoto = (next: Photo | null) => {
    const previous = photoRef.current;
    if (previous && previous.uri !== next?.uri) releaseImage(previous.uri);
    photoRef.current = next;
    setPhotoState(next);
  };
  useEffect(
    () => () => {
      if (photoRef.current) releaseImage(photoRef.current.uri);
    },
    []
  );
  // Where the photo is fitted, and the height of the card area under it.
  const [photoFrame, setPhotoFrame] = useState<Rect | null>(null);
  const [bottomHeight, setBottomHeight] = useState(0);

  // iOS and Android show the result in a native sheet; web and the wide layout draw a card.
  // iOS: the result rises in a native sheet, which leaves the camera usable behind it.
  const inSheet = Platform.OS === 'ios' && !embedded;
  // Android: Material's sheet is modal and would cover the camera and its controls, so the
  // result is a card docked above the tab bar instead, with everything around it still in reach.
  const docked = Platform.OS === 'android' && !embedded;
  const [sheetHeight, setSheetHeight] = useState(0);
  const afterSheet = useRef<(() => void) | null>(null);

  // Library ids of codes saved from this screen, and labels added on the card.
  const [savedIds, setSavedIds] = useState<Record<string, string>>({});
  const savedRef = useRef<Record<string, string>>({});
  const [labels, setLabels] = useState<Record<string, string>>({});

  // A short message in the card's footer ("Copied") or in place of the card ("No code found").
  const [notice, setNotice] = useState<{ text: string; inCard: boolean } | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNotice = (text: string, inCard = true) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice({ text, inCard });
    noticeTimer.current = setTimeout(() => setNotice(null), 2200);
  };
  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    []
  );

  const formats = readerFormats(settings);
  const decodeOptions: DecodeOptions | undefined = formats ? { formats } : undefined;

  // Saving ------------------------------------------------------------------------------------

  const saveCodes = async (codes: readonly SeenCode[], source: ScanSource): Promise<string[]> => {
    if (!store || codes.length === 0) return [];
    // Saved now: not again once it would have settled.
    const marked = markSaved(
      sessionRef.current,
      codes.map((c) => c.key)
    );
    if (marked !== sessionRef.current) apply(marked);
    const ids: string[] = [];
    try {
      for (const code of codes) {
        const outcome = await store.insertScan(
          { result: code.result, source },
          { merge: settings.mergeRepeatScans }
        );
        savedRef.current = { ...savedRef.current, [code.key]: outcome.code.id };
        ids.push(outcome.code.id);
      }
    } catch {
      showNotice('Not saved');
    }
    setSavedIds(savedRef.current);
    if (ids.length) notifyLibraryChanged();
    return ids;
  };

  /** The library id for a code, saving it first if needed (Details, Open, Add label). */
  const ensureSaved = async (code: SeenCode, source: ScanSource): Promise<string | null> => {
    const known = savedRef.current[code.key];
    if (known) return known;
    const [id] = await saveCodes([code], source);
    return id ?? null;
  };

  /** Runs `go` now, or once the result sheet has closed. */
  const leave = (go: () => void) => {
    const current = sessionRef.current;
    // A photo always has something in the sheet: its card, a spinner or "No code found".
    const showing =
      photoRef.current !== null ||
      (current.batch ? current.tray.length > 0 : current.card !== null);
    // A sheet that was pulled down is not up: there is nothing to wait for.
    if (inSheet && focused && !leaving && showing && sheetShownRef.current) {
      afterSheet.current = go;
      setLeaving(true);
    } else go();
  };

  const openDetails = async (code: SeenCode, source: ScanSource) => {
    const id = await ensureSaved(code, source);
    if (!id) return;
    if (embedded) embedded.onOpenCode(id);
    else leave(() => router.push({ pathname: '/code/[id]', params: { id } }));
  };

  // Reading -----------------------------------------------------------------------------------

  /** Saves what the session says to, and opens a link scanned on its own if Settings say so. */
  const commit = (save: readonly SeenCode[], source: ScanSource) => {
    if (save.length && settings.saveEveryScan) void saveCodes(save, source);
    const { batch, card } = sessionRef.current;
    // Only while it is still the code on the card: not once the camera has moved on.
    const onCard = card?.kind === 'single' && card.code.key === save[0]?.key;
    if (settings.openLinksStraightAway && !batch && save.length === 1 && onCard) {
      const target = autoOpenTarget(save[0]!.parsed);
      if (target) void Linking.openURL(target).catch(() => {});
    }
  };

  const handleCodes = (codes: SeenCode[], source: ScanSource) => {
    const before = sessionRef.current;
    const r = receive(before, codes, source);
    const changed =
      r.session.card !== before.card ||
      r.session.tray !== before.tray ||
      r.session.pending !== before.pending ||
      r.session.visible.join() !== before.visible.join();
    if (changed) apply(r.session);
    if (r.fresh.length) tick();
    commit(r.save, source);
  };

  // A code read on its own is saved once SETTLE_MS have passed, even if no frame comes after.
  const settleRef = useRef((_at: number) => {});
  useEffect(() => {
    settleRef.current = (at) => {
      if (sessionRef.current.pending?.at !== at) return;
      const r = settle(sessionRef.current, Infinity);
      apply(r.session);
      commit(r.save, 'camera');
    };
  });
  const settleAt = session.pending?.at;
  useEffect(() => {
    if (settleAt === undefined) return;
    const timer = setTimeout(() => settleRef.current(settleAt), Math.max(0, settleAt - Date.now()));
    return () => clearTimeout(timer);
  }, [settleAt]);

  const onCodes = (inView: CodeInView[]) => {
    // The camera is off while a photo is open; a frame already on its way is dropped.
    if (photoRef.current) return;
    const kept = inView.filter((c) => acceptsResult(settings, c.result));
    const codes = kept.map((c) => describe(c.result));
    const next = kept.map((c, i) => ({
      id: c.id,
      key: codes[i]!.key,
      corners: c.corners,
      label: codes[i]!.secondary,
    }));
    setOutlines((prev) => (next.length === 0 && prev.length === 0 ? prev : next));
    handleCodes(codes, 'camera');
  };

  // Photos ------------------------------------------------------------------------------------

  /** Shows a photo in the camera's place as soon as it is opened, before it is read. */
  const openPhoto = (image: OpenedImage, source: ScanSource) => {
    setOutlines([]);
    tuck(false);
    // The photo's own card replaces the camera's; a batch keeps its tray.
    if (!sessionRef.current.batch && sessionRef.current.card) {
      apply(dismissCard(sessionRef.current));
    }
    setPhoto({ ...image, source, codes: null });
  };

  /** Outlines the codes read from the open photo and shows them as the camera would. */
  const readPhoto = (image: DecodedImage) => {
    const current = photoRef.current;
    // Closed, or replaced by another photo, while it was being read.
    if (current?.uri !== image.uri) return;
    const codes = image.results.filter((r) => acceptsResult(settings, r)).map(describe);
    setPhoto({
      ...current,
      width: image.width || current.width,
      height: image.height || current.height,
      codes,
    });
    if (codes.length) handleCodes(codes, current.source);
  };

  /** Reading failed: the photo stays up with "No code found". */
  const photoFailed = (image: OpenedImage | null) => {
    if (!image) {
      showNotice('No code found', false);
      return;
    }
    const current = photoRef.current;
    if (current?.uri === image.uri && current.codes === null) setPhoto({ ...current, codes: [] });
  };

  /** An image read without being opened (one of several pasted at once): its codes, as before. */
  const readImage = (image: DecodedImage, source: ScanSource) => {
    closePhoto();
    const codes = image.results.filter((r) => acceptsResult(settings, r)).map(describe);
    if (codes.length) handleCodes(codes, source);
    else showNotice('No code found', false);
  };

  /** Back to the camera. A batch keeps its tray. */
  const closePhoto = () => {
    if (!photoRef.current) return;
    if (!sessionRef.current.batch) apply(dismissCard(sessionRef.current));
    setPhoto(null);
    setPhotoFrame(null);
  };

  const scanPhoto = async () => {
    if (picking) return;
    setPicking(true);
    let opened: OpenedImage | null = null;
    try {
      const image = await pickAndDecodeImage(decodeOptions, (i) => {
        opened = i;
        openPhoto(i, 'photo');
      });
      if (image) readPhoto(image);
    } catch {
      photoFailed(opened);
    } finally {
      setPicking(false);
    }
  };

  const { dragging } = useImagePasteAndDrop({
    onOpened: (image) => openPhoto(image, 'paste'),
    onDecoded: (image, opened) => (opened ? readPhoto(image) : readImage(image, 'paste')),
    onError: (_message, image) => photoFailed(image ?? null),
    options: decodeOptions,
    // In the wide layout the shell takes several images at once, saving every code.
    accepts: embedded ? (count) => count === 1 : undefined,
    enabled: focused,
  });

  // The outlines on screen: on the open photo's codes, or on the camera's.
  const shownOutlines = photo ? photoOutlines(photo, photoFrame) : outlines;

  // Controls ----------------------------------------------------------------------------------

  const toggleBatch = () => {
    // A code still waiting to be saved is saved first.
    const r = settle(sessionRef.current, Infinity);
    apply(setBatch(r.session, !r.session.batch));
    if (r.save.length && settings.saveEveryScan) void saveCodes(r.save, 'camera');
  };

  const finish = async () => {
    const tray = sessionRef.current.tray;
    if (!settings.saveEveryScan) {
      await saveCodes(
        tray.map((e) => e.code).filter((c) => !savedRef.current[c.key]),
        'camera'
      );
    }
    apply(finishBatch(sessionRef.current));
    // Done ends the batch, and with it a photo that fed it.
    closePhoto();
  };

  const tapFrame = (e: GestureResponderEvent) => {
    if (sessionRef.current.card?.kind !== 'multi') return;
    // On web a press is a click, whose MouseEvent has offsetX/Y instead of locationX/Y.
    const at = e.nativeEvent as { locationX?: number; locationY?: number } & {
      offsetX?: number;
      offsetY?: number;
    };
    const p = { x: at.locationX ?? at.offsetX ?? -1, y: at.locationY ?? at.offsetY ?? -1 };
    const hit = shownOutlines.find((o) => containsPoint(expandCorners(o.corners, 16), p));
    if (hit) {
      apply(selectKey(sessionRef.current, hit.key));
      tuck(false);
    }
  };

  /** Long press on the frame: puts the card away, or closes the photo with its card. */
  const putAway = () => {
    if (photoRef.current) closePhoto();
    else apply(dismissCard(sessionRef.current));
  };

  const onCardAction = async (code: SeenCode, action: CardAction) => {
    const outcome = await performCardAction(action, code.result.text);
    if (outcome.kind === 'details')
      await openDetails(code, sessionRef.current.card?.source ?? 'camera');
    else if (outcome.notice) showNotice(outcome.notice);
  };

  const rename = async (code: SeenCode, source: ScanSource, name: string) => {
    const id = await ensureSaved(code, source);
    if (!id || !store) return;
    await store.rename(id, name || null);
    setLabels((prev) => ({ ...prev, [code.key]: name }));
    notifyLibraryChanged();
  };

  // Render ------------------------------------------------------------------------------------

  const granted = permission.status === 'granted' && !cameraProblem;
  const cameraActive = focused && appActive && granted && !picking && !photo;
  // Pinch the frame to zoom, as in the system camera: from the zoom the pinch began at, within
  // what the lens can do.
  const [pinchFrom, setPinchFrom] = useState(1);
  const zoomRange = cameraInfo?.zoom ?? null;
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .enabled(zoomRange !== null && photo === null)
    .onStart(() => {
      setPinchFrom(zoom);
    })
    .onUpdate((e) => {
      if (!zoomRange) return;
      const next = Math.min(
        Math.min(zoomRange.max, MAX_PINCH_ZOOM),
        Math.max(zoomRange.min, pinchFrom * e.scale)
      );
      setZoom(Math.round(next * 100) / 100);
    });
  const zoomSteps = ZOOM_STEPS.filter(
    (z) => cameraInfo?.zoom && z >= cameraInfo.zoom.min - 0.01 && z <= cameraInfo.zoom.max + 0.01
  );

  const outlineItems = shownOutlines.map((o) => ({
    ...o,
    number: outlineNumber(session, o.key),
    selected: isSelected(session, o.key),
  }));

  const card = session.card;
  let bottom: ReactNode = null;
  // In place of the card: a short notice, or "No code found" for as long as its photo is open.
  const noticeText =
    notice && !notice.inCard ? notice.text : photo?.codes?.length === 0 ? 'No code found' : null;
  let inlineNotice: ReactNode = noticeText ? <NoticeCard text={noticeText} /> : null;
  if (inlineNotice && !inSheet) {
    bottom = inlineNotice;
  } else if (photo?.codes === null) {
    bottom = <ReadingCard />;
  } else if (session.batch) {
    if (session.tray.length > 0)
      bottom = <BatchTray entries={session.tray} onDone={() => void finish()} />;
  } else if (card?.kind === 'single') {
    const code = card.code;
    const actions = cardActions(code.parsed, code.result.text);
    bottom = (
      <SingleCard
        key={code.key}
        code={code}
        label={labels[code.key] ?? null}
        actions={actions}
        // A code waiting to be saved shows as saved: it will be, unless others join it.
        saved={
          !!savedIds[code.key] || (settings.saveEveryScan && session.pending?.code.key === code.key)
        }
        notice={notice?.inCard ? notice.text : null}
        onAction={(a) => void onCardAction(code, a)}
        onDetails={() => void openDetails(code, card.source)}
        onSave={() => void saveCodes([code], card.source)}
        onRename={(name) => void rename(code, card.source, name)}
      />
    );
  } else if (card?.kind === 'multi') {
    bottom = (
      <MultiCard
        codes={card.codes}
        selected={card.selected}
        savedAll={card.codes.every((c) => savedIds[c.key])}
        onSelect={(i) => apply(selectCode(sessionRef.current, i))}
        onOpen={() => {
          const code = card.codes[card.selected];
          if (code) void openDetails(code, card.source);
        }}
        onSaveAll={() =>
          void saveCodes(
            card.codes.filter((c) => !savedRef.current[c.key]),
            card.source
          )
        }
      />
    );
  }
  // A photo keeps the sheet up (a spinner, then its card, list or tray, or the notice), so the
  // sheet never closes and reopens while the photo is open.
  if (bottom === null && photo && inSheet && inlineNotice) {
    bottom = inlineNotice;
    inlineNotice = null;
  }

  // The sheet shows while there is a result and this screen is in front.
  // Only the camera's own card or list can be tucked away: a photo's card closes the photo, and
  // a batch's tray ends the batch.
  const tuckable = !photo && !session.batch && card !== null;
  const waiting = tucked && tuckable && (inSheet || docked);
  const sheetOpen = inSheet && bottom !== null && focused && !leaving && !waiting;
  useEffect(() => {
    sheetShownRef.current = sheetOpen;
  });
  const onSheetClosed = () => {
    setSheetHeight(0);
    const go = afterSheet.current;
    afterSheet.current = null;
    if (go) {
      // A photo keeps its card for when Scan is in front again; `leaving` lasts until then.
      if (!photoRef.current) {
        setLeaving(false);
        apply(dismissCard(sessionRef.current));
      }
      go();
    } else if (sessionRef.current.batch) {
      void finish();
    } else if (photoRef.current) {
      // Swiping a photo's card away closes the photo.
      closePhoto();
    } else if (sheetShownRef.current) {
      // Swiped down by hand: keep the result, behind the pill.
      tuck(true);
    } else if (!tuckedRef.current) {
      apply(dismissCard(sessionRef.current));
    }
  };
  const controlsLift = sheetOpen && sheetHeight > 0 ? sheetHeight + insets.bottom + 12 : 0;

  return (
    <View style={styles.screen}>
      {granted ? (
        <ScannerView
          style={StyleSheet.absoluteFill}
          active={cameraActive}
          torch={torch}
          zoom={zoom}
          formats={formats}
          onCodes={onCodes}
          onCameraInfo={(info) => {
            setCameraInfo(info);
            setCameraProblem(null);
          }}
          onError={(message) => {
            if (!cameraInfo && /camera/i.test(message)) setCameraProblem(message);
          }}
        />
      ) : (
        !photo && (
          <PermissionView
            denied={permission.status === 'denied'}
            canOpenSettings={permission.canOpenSettings}
            problem={cameraProblem}
            onAllow={() => void permission.request()}
            onOpenSettings={() => void permission.openSettings()}
            onScanPhoto={() => void scanPhoto()}
          />
        )
      )}
      {photo && (
        <PhotoView
          uri={photo.uri}
          top={insets.top + 8 + glass.topBarButton + PHOTO_GAP}
          bottom={bottomHeight + PHOTO_GAP}
          onFrame={setPhotoFrame}
        />
      )}
      {(granted || photo) && (
        <>
          <GestureDetector gesture={pinch}>
            <Pressable
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={tapFrame}
              onLongPress={putAway}
            />
          </GestureDetector>
          <Outlines items={outlineItems} />
        </>
      )}

      {(granted || photo) && (
        <View style={[styles.topBar, { top: insets.top + 8 }]} pointerEvents="box-none">
          {photo ? (
            <GlassButton accessibilityLabel="Close photo" onPress={closePhoto}>
              <Icon name="xmark" size={18} color="#FFFFFF" weight={2.2} />
            </GlassButton>
          ) : (
            <GlassButton
              accessibilityLabel="Torch"
              selected={torch}
              disabled={!cameraInfo?.hasTorch}
              onPress={() => setTorch((t) => !t)}
            >
              <Icon
                name={torch ? 'torch-on' : 'torch'}
                size={18}
                color={torch ? '#FFD60A' : '#FFFFFF'}
              />
            </GlassButton>
          )}
          {session.card?.kind === 'multi' && !session.batch ? (
            <GlassSurface style={styles.capsule}>
              <Text style={styles.capsuleText}>{`${session.card.codes.length} codes in view`}</Text>
            </GlassSurface>
          ) : (
            <GlassButton
              capsule
              accessibilityLabel="Formats to look for"
              onPress={() => leave(() => router.push(SCAN_FORMATS_HREF))}
            >
              <Text style={styles.capsuleText}>{formatFilterLabel(settings)}</Text>
              <Icon name="chevron-down" size={14} color="#FFFFFF" weight={2.2} />
            </GlassButton>
          )}
          <GlassButton
            accessibilityLabel="Scan from a photo"
            disabled={picking}
            onPress={() => void scanPhoto()}
          >
            <Icon name="photo" size={18} color="#FFFFFF" />
          </GlassButton>
        </View>
      )}

      {/* Rides on top of the keyboard while a label is typed, as the result sheet does, so the
          controls stay above the sheet and the wide layout's card stays above the keyboard. */}
      <KeyboardStickyView
        style={[StyleSheet.absoluteFill, styles.bottomArea]}
        pointerEvents="box-none"
      >
        <View
          style={[
            styles.bottom,
            { paddingBottom: controlsLift || (embedded ? 16 : BOTTOM_CLEARANCE) },
          ]}
          pointerEvents="box-none"
          onLayout={(e) => setBottomHeight(e.nativeEvent.layout.height)}
        >
          {granted && !photo && (
            <View style={styles.controls} pointerEvents="box-none">
              <GlassButton
                capsule
                accessibilityLabel="Batch"
                selected={session.batch}
                onPress={toggleBatch}
              >
                <Icon name="stack" size={18} color="#FFFFFF" />
                <Text style={styles.capsuleText}>Batch</Text>
                <View
                  style={[
                    styles.miniTrack,
                    { backgroundColor: session.batch ? '#34C759' : 'rgba(255,255,255,0.28)' },
                  ]}
                >
                  <View style={[styles.miniKnob, { left: session.batch ? 14 : 2 }]} />
                </View>
              </GlassButton>
              {zoomSteps.length > 1 && (
                <GlassSurface style={styles.zoom}>
                  {zoomSteps.map((z) => {
                    const on = Math.abs(zoom - z) < 0.01;
                    const text = z === 0.5 ? '.5' : String(z);
                    return (
                      <Pressable
                        key={z}
                        accessibilityRole="button"
                        accessibilityLabel={`Zoom ${z}×`}
                        accessibilityState={{ selected: on }}
                        onPress={() => setZoom(z)}
                        style={[styles.zoomStep, on && styles.zoomOn]}
                      >
                        <Text style={[styles.zoomText, on && styles.zoomTextOn]}>
                          {on ? `${text}×` : text}
                        </Text>
                      </Pressable>
                    );
                  })}
                </GlassSurface>
              )}
            </View>
          )}
          {waiting && card ? (
            <GlassButton
              capsule
              accessibilityLabel="Show result"
              onPress={() => tuck(false)}
              style={styles.pulledDown}
            >
              <Icon name="chevron-up" size={14} color="#FFFFFF" weight={2.2} />
              <Text numberOfLines={1} style={[styles.capsuleText, styles.pulledDownText]}>
                {card.kind === 'single'
                  ? labels[card.code.key] || card.code.name
                  : `${card.codes.length} codes`}
              </Text>
            </GlassButton>
          ) : null}
          {inSheet ? (
            inlineNotice
          ) : docked ? (
            bottom !== null && !waiting ? (
              <DockedCard canPullDown={tuckable} onPullDown={() => tuck(true)}>
                {bottom}
              </DockedCard>
            ) : null
          ) : (
            bottom
          )}
        </View>
      </KeyboardStickyView>

      {inSheet && (
        <ResultSheet open={sheetOpen} onDismiss={onSheetClosed} onHeight={setSheetHeight}>
          {bottom}
        </ResultSheet>
      )}

      {/* In the wide layout the shell highlights drops over the whole window. */}
      {dragging && !embedded && <View pointerEvents="none" style={styles.dropTarget} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  capsule: { height: glass.topBarButton, paddingHorizontal: 14 },
  capsuleText: { ...font('subheadline', 'emphasized'), color: '#FFFFFF' },
  bottomArea: { justifyContent: 'flex-end' },
  pulledDown: { alignSelf: 'center', maxWidth: '80%' },
  pulledDownText: { flexShrink: 1 },
  bottom: { paddingHorizontal: 10, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  miniTrack: { width: 30, height: 18, borderRadius: 9 },
  miniKnob: {
    position: 'absolute',
    top: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
  },
  zoom: { height: glass.topBarButton, paddingHorizontal: 4, gap: 2 },
  zoomStep: {
    minWidth: 30,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomOn: { backgroundColor: 'rgba(255,255,255,0.22)' },
  zoomText: { ...font('caption1', 'emphasized'), color: '#FFFFFF' },
  zoomTextOn: { color: '#FFD60A' },
  dropTarget: {
    ...StyleSheet.absoluteFill,
    borderWidth: 4,
    borderColor: accent,
    borderRadius: 24,
    margin: 8,
    backgroundColor: withAlpha(accent, 0.12),
  },
});
