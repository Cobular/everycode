// Scan (DESIGN.md, "Scan"): the camera full screen, outlines on every code, the top bar
// (torch, format filter, scan from a photo), Batch and zoom above the result card, and the
// card, the several-codes list or the batch tray. A photo, or an image pasted or dropped on web,
// takes the camera's place while it is open, with the same outlines on its codes. Every scan
// saves to the library unless Settings say otherwise. The camera is dark in both modes. On an
// unfolded phone and in the wide layout (where it is embedded beside the sidebar) the screen
// splits: the camera on one side, and its results on the other in place of the card.
import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  useLongPressGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DecodeOptions, ScanResult } from '@/core/scan-result';
import type { ScanSource } from '@/core/model';
import { onLeaving } from '@/share/arrivals';
import { notifyLibraryChanged, useCodeStore } from '@/data/StoreProvider';
import { acceptsResult, formatFilterLabel, readerFormats } from '@/settings/model';
import { SCAN_FORMATS_HREF } from '@/settings/navigation';
import { useSettings } from '@/settings/SettingsProvider';
import { GlassButton, GlassSurface } from '@/ui/GlassButton';
import { Icon } from '@/ui/Icon';
import { accent, font, glass, useTheme, withAlpha } from '@/ui/theme';
import { useIsSplit } from '@/wide/useIsSplit';

import { autoOpenTarget, type CardAction, cardActions } from './cardActions';
import { type Corners, containsPoint, expandCorners, type Rect, resultsToBox } from './geometry';
import { performCardAction } from './performAction';
import { decodeSharedImage, pickAndDecodeImage, releaseImage } from './pickImage';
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
import type {
  CameraInfo,
  CodeInView,
  DecodedImage,
  OpenedImage,
  Point,
  ScannerHandle,
} from './types';
import { useCameraPermission } from './useCameraPermission';
import { useImagePasteAndDrop } from './useImagePasteAndDrop';
import { useScanFeedback } from './useScanFeedback';
import { useTapToFocus } from './useTapToFocus';
import { useZoom } from './useZoom';
import { BatchToggle } from './ui/BatchToggle';
import { DockedCard } from './ui/DockedCard';
import { FocusMark } from './ui/FocusMark';
import { Outlines } from './ui/Outlines';
import {
  BatchResult,
  MultiResult,
  NoticeResult,
  ReadingResult,
  SingleResult,
} from './ui/PaneResults';
import { PermissionView } from './ui/PermissionView';
import { PhotoView } from './ui/PhotoView';
import { RecentCodes } from './ui/RecentCodes';
import {
  BatchTray,
  MultiCard,
  type MultiCardProps,
  NoticeCard,
  ReadingCard,
  SingleCard,
  type SingleCardProps,
} from './ui/ResultCard';
import { ResultSheet } from './ui/ResultSheet';
import { ResultsPane } from './ui/ResultsPane';
import { ZoomControl } from './ui/ZoomControl';
import { toOctaves } from './zoom';

/** Room for the floating tab bar under the card (DESIGN.md, "Glass"). */
const BOTTOM_CLEARANCE = Platform.select({
  ios: glass.tabBar.height + glass.tabBar.bottomOffset + 12,
  default: 12,
});

/** Space between a photo and the top bar, and between a photo and the card. */
const PHOTO_GAP = 12;

/** In place of the status bar's height, on a screen that is a sheet: the system's own margin. */
const SHEET_TOP = 8;

/** The camera's controls in the split view: their least distance from its top and bottom. */
const SPLIT_TOP = 14;
const SPLIT_BOTTOM = 20;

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
  /** Wide layout: shown beside the sidebar. */
  embedded?: {
    /** Opens a saved code in the library (Details, or a code in Recent). */
    onOpenCode(id: string): void;
  };
  /** Images shared into the app, read in the camera's place. One is as from a photo, several a batch. */
  shared?: {
    images: readonly OpenedImage[];
    /** The screen is itself a sheet, below the status bar (useInSheet). */
    inSheet?: boolean;
    onClose(): void;
  };
}

export function ScanScreen({ embedded, shared }: ScanScreenProps = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { settings } = useSettings();
  const store = useCodeStore();
  const permission = useCameraPermission();
  const tick = useScanFeedback();
  const appActive = useAppActive();

  // False from the start when the app opens on what was shared into it, with Scan underneath.
  const inFront = useIsFocused();
  const [focused, setFocused] = useState(inFront);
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
    createSession(shared ? shared.images.length > 1 : settings.startInBatchMode)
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
  const [cameraInfo, setCameraInfo] = useState<CameraInfo | null>(null);
  const zoom = useZoom(cameraInfo?.zoom ?? null);
  const scanner = useRef<ScannerHandle>(null);
  const focus = useTapToFocus(scanner);
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  // The first shared image is there from the start, before there is a library to save it to.
  const [photo, setPhotoState] = useState<Photo | null>(() => {
    const first = shared?.images[0];
    return first ? { ...first, source: 'share', codes: null } : null;
  });
  const photoRef = useRef(photo);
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

  // An unfolded phone and the wide layout have room for the results beside the camera.
  const unfolded = useIsSplit() && !shared?.inSheet;
  const split = !!embedded || unfolded;
  // Otherwise iOS and Android show the result in a sheet, and web draws a card.
  // iOS: the result rises in a native sheet, which leaves the camera usable behind it.
  const inSheet = Platform.OS === 'ios' && !split;
  // Android: Material's sheet is modal and would cover the camera and its controls, so the
  // result is a card docked above the tab bar instead, with everything around it still in reach.
  const docked = Platform.OS === 'android' && !split;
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

  // Shared images are read on a screen like this one, over the Scan tab.
  useEffect(() => (focused ? onLeaving(leave) : undefined));

  const openCode = (id: string) => {
    if (embedded) embedded.onOpenCode(id);
    else leave(() => router.push({ pathname: '/code/[id]', params: { id } }));
  };
  const openDetails = async (code: SeenCode, source: ScanSource) => {
    const id = await ensureSaved(code, source);
    if (id) openCode(id);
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

  /** Close: shared images go once the sheet has, as the screen it is on does too. */
  const close = () => (shared ? leave(shared.onClose) : closePhoto());

  /** An image read without being opened (one of several pasted at once): its codes, as before. */
  const readImage = (image: DecodedImage, source: ScanSource) => {
    closePhoto();
    const codes = image.results.filter((r) => acceptsResult(settings, r)).map(describe);
    if (codes.length) handleCodes(codes, source);
    else showNotice('No code found', false);
  };

  /** Back to the camera, or to what the images were shared over. A batch keeps its tray. */
  const closePhoto = () => {
    if (shared) return shared.onClose();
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

  // Shared images: each is shown and read in turn, once there is a library to save to.
  const [read, setRead] = useState({ images: 0, empty: 0 });
  const readShared = async (image: OpenedImage, stopped: () => boolean) => {
    openPhoto(image, 'share');
    const results = await decodeSharedImage(image, decodeOptions).catch(() => []);
    if (stopped()) return;
    readPhoto({ ...image, results });
    const empty = photoRef.current?.codes?.length === 0;
    setRead((r) => ({ images: r.images + 1, empty: r.empty + (empty ? 1 : 0) }));
  };
  const readSharedRef = useRef(readShared);
  useEffect(() => {
    readSharedRef.current = readShared;
  });
  const sharedImages = store && shared?.images;
  useEffect(() => {
    if (!sharedImages) return;
    let stopped = false;
    void (async () => {
      for (const image of sharedImages) {
        if (!stopped) await readSharedRef.current(image, () => stopped);
      }
    })();
    return () => {
      stopped = true;
    };
  }, [sharedImages]);
  const sharedCount = shared?.images.length ?? 0;
  const readingShared = read.images < sharedCount;

  const { dragging } = useImagePasteAndDrop({
    onOpened: (image) => openPhoto(image, 'paste'),
    onDecoded: (image, opened) => (opened ? readPhoto(image) : readImage(image, 'paste')),
    onError: (_message, image) => photoFailed(image ?? null),
    options: decodeOptions,
    // In the wide layout the shell takes several images at once, saving every code.
    accepts: embedded ? (count) => count === 1 : undefined,
    enabled: focused && !shared,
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
        shared ? 'share' : 'camera'
      );
    }
    if (!shared) apply(finishBatch(sessionRef.current));
    // Done ends the batch, and with it a photo that fed it.
    closePhoto();
  };

  /** Tap on the frame: a code that is waiting to be picked, or else a place to focus. */
  const tapFrame = (at: Point) => {
    const card = sessionRef.current.card;
    const hit = shownOutlines.find((o) => containsPoint(expandCorners(o.corners, 16), at));
    if (hit && (card?.kind === 'multi' || (card && tuckedRef.current))) {
      if (card.kind === 'multi') apply(selectKey(sessionRef.current, hit.key));
      tuck(false);
    } else if (!photoRef.current) void focus.focusAt(at);
  };

  /** Long press on the frame: puts the card away, or closes the photo with its card. */
  const putAway = () => {
    if (shared || photoRef.current) close();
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

  const granted = permission.status === 'granted' && !cameraProblem && !shared;
  const cameraActive = focused && appActive && granted && !picking && !photo;
  // Fingers on the frame. Pinch zooms from wherever zoom is now, following the fingers on the UI
  // thread; a tap picks a code or focuses; a long press puts the card away. A second finger ends
  // the tap and the long press.
  const { moveBy } = zoom;
  const pinch = usePinchGesture({
    enabled: zoom.range !== null && photo === null,
    onUpdate: (e) => {
      if (e.scaleChange > 0) moveBy(toOctaves(e.scaleChange));
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: 12,
    onActivate: (e) => tapFrame({ x: e.x, y: e.y }),
  });
  const longPress = useLongPressGesture({ runOnJS: true, onActivate: putAway });
  const frameGestures = useSimultaneousGestures(longPress, useCompetingGestures(pinch, tap));

  const outlineItems = shownOutlines.map((o) => ({
    ...o,
    number: outlineNumber(session, o.key),
    selected: isSelected(session, o.key),
  }));

  const card = session.card;
  // Android's status bar spans both halves of an unfolded phone in one colour, so the camera starts
  // below it. An iPhone Duo's is over the results.
  const belowStatusBar = Platform.OS === 'android' && unfolded ? insets.top : 0;
  const topBarTop = Math.max(
    (shared?.inSheet ? SHEET_TOP : insets.top - belowStatusBar) + 8,
    split ? SPLIT_TOP : 0
  );
  // The side safe areas the camera reaches: the sidebar or the results side can be in the way.
  const left = embedded ? 0 : insets.left;
  const right = split ? 0 : insets.right;
  let bottom: ReactNode = null;
  // In place of the card: a short notice, or "No code found" for as long as its photo is open.
  const noticeText =
    notice && !notice.inCard
      ? notice.text
      : photo?.codes?.length === 0 && !(sharedCount > 1 && (readingShared || session.tray.length))
        ? 'No code found'
        : null;
  let inlineNotice: ReactNode = null;
  if (noticeText) {
    inlineNotice = split ? <NoticeResult text={noticeText} /> : <NoticeCard text={noticeText} />;
  }
  if (inlineNotice && !inSheet) {
    bottom = inlineNotice;
  } else if (photo?.codes === null || readingShared) {
    bottom = split ? <ReadingResult /> : <ReadingCard />;
  } else if (session.batch) {
    if (session.tray.length > 0) {
      const onDone = () => (shared ? leave(() => void finish()) : void finish());
      bottom = split ? (
        <BatchResult entries={session.tray} onDone={onDone} />
      ) : (
        <BatchTray entries={session.tray} onDone={onDone} />
      );
    }
  } else if (card?.kind === 'single') {
    const code = card.code;
    const single: SingleCardProps = {
      code,
      label: labels[code.key] ?? null,
      actions: cardActions(code.parsed, code.result.text),
      // A code waiting to be saved shows as saved: it will be, unless others join it.
      saved:
        !!savedIds[code.key] || (settings.saveEveryScan && session.pending?.code.key === code.key),
      notice: notice?.inCard ? notice.text : null,
      onAction: (a) => void onCardAction(code, a),
      onDetails: () => void openDetails(code, card.source),
      onSave: () => void saveCodes([code], card.source),
      onRename: (name) => void rename(code, card.source, name),
    };
    bottom = split ? (
      <SingleResult key={code.key} {...single} full={!unfolded} />
    ) : (
      <SingleCard key={code.key} {...single} />
    );
  } else if (card?.kind === 'multi') {
    const multi: MultiCardProps = {
      codes: card.codes,
      selected: card.selected,
      savedAll: card.codes.every((c) => savedIds[c.key]),
      onSelect: (i) => apply(selectCode(sessionRef.current, i)),
      onOpen: () => {
        const code = card.codes[card.selected];
        if (code) void openDetails(code, card.source);
      },
      onSaveAll: () =>
        void saveCodes(
          card.codes.filter((c) => !savedRef.current[c.key]),
          card.source
        ),
    };
    bottom = split ? <MultiResult {...multi} /> : <MultiCard {...multi} />;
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
    } else if (split) {
      // The phone was unfolded: the result is beside the camera now.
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

  // Split view: Recent, without the codes shown above it. A batch lists its own codes, and images
  // shared into the app are all their screen is for.
  const onCard = card?.kind === 'single' ? [card.code] : (card?.codes ?? []);
  const recent =
    !split || shared || (session.batch && session.tray.length > 0) ? null : (
      <RecentCodes
        shown={onCard.map((c) => c.identity)}
        alone={bottom === null}
        onOpen={openCode}
      />
    );

  const camera = (
    <View style={[styles.camera, { marginTop: belowStatusBar }]}>
      {granted ? (
        <ScannerView
          ref={scanner}
          style={StyleSheet.absoluteFill}
          active={cameraActive}
          torch={torch}
          zoom={zoom.value}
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
        !photo &&
        !shared && (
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
          top={topBarTop + glass.topBarButton + PHOTO_GAP}
          bottom={bottomHeight + PHOTO_GAP}
          left={left}
          right={right}
          onFrame={setPhotoFrame}
        />
      )}
      {(granted || photo) && (
        <>
          <GestureDetector gesture={frameGestures}>
            <View accessible={false} collapsable={false} style={StyleSheet.absoluteFill} />
          </GestureDetector>
          <Outlines items={outlineItems} />
          {cameraActive && focus.mark && <FocusMark key={focus.mark.id} point={focus.mark} />}
        </>
      )}

      {(granted || photo || shared) && (
        <View
          style={[styles.topBar, { top: topBarTop, left: 16 + left, right: 16 + right }]}
          pointerEvents="box-none"
        >
          {photo || shared ? (
            <GlassButton accessibilityLabel="Close photo" onPress={close}>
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
          {sharedCount > 1 ? (
            <GlassSurface style={styles.capsule}>
              <Text style={styles.capsuleText}>
                {readingShared
                  ? `${read.images + 1} of ${sharedCount}`
                  : read.empty && session.tray.length
                    ? `No code in ${read.empty} of ${sharedCount}`
                    : `${sharedCount} images`}
              </Text>
            </GlassSurface>
          ) : session.card?.kind === 'multi' && !session.batch ? (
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
          {shared ? (
            <View style={styles.noButton} />
          ) : (
            <GlassButton
              accessibilityLabel="Scan from a photo"
              disabled={picking}
              onPress={() => void scanPhoto()}
            >
              <Icon name="photo" size={18} color="#FFFFFF" />
            </GlassButton>
          )}
        </View>
      )}

      {/* Rides on top of the keyboard while a label is typed, as the result sheet does, so the
          controls stay above the sheet. In the split view the label is typed beside the camera. */}
      <KeyboardStickyView
        enabled={!split}
        style={[
          StyleSheet.absoluteFill,
          styles.bottomArea,
          { paddingLeft: left, paddingRight: right },
        ]}
        pointerEvents="box-none"
      >
        <View
          style={[
            styles.bottom,
            split ? styles.splitBottom : null,
            {
              paddingBottom:
                controlsLift ||
                (split
                  ? Math.max(insets.bottom, SPLIT_BOTTOM)
                  : shared
                    ? insets.bottom + 12
                    : BOTTOM_CLEARANCE),
            },
          ]}
          pointerEvents="box-none"
          onLayout={(e) => setBottomHeight(e.nativeEvent.layout.height)}
        >
          {granted && !photo && (
            <View style={styles.controls} pointerEvents="box-none">
              <BatchToggle on={session.batch} onPress={toggleBatch} />
              <ZoomControl zoom={zoom} />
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
          {split ? null : inSheet ? (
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
    </View>
  );

  return (
    <View style={[styles.screen, belowStatusBar > 0 && { backgroundColor: colors.background }]}>
      {camera}
      {split && (
        <ResultsPane half={unfolded} recent={recent}>
          {bottom}
        </ResultsPane>
      )}

      {/* Stays, closed, while a phone is unfolded, so the sheet on screen closes by itself. */}
      {Platform.OS === 'ios' && !embedded && (
        <ResultSheet
          open={sheetOpen}
          onDismiss={onSheetClosed}
          onHeight={setSheetHeight}
          solid={photo !== null}
        >
          {inSheet ? bottom : null}
        </ResultSheet>
      )}

      {/* In the wide layout the shell highlights drops over the whole window. */}
      {dragging && !embedded && <View pointerEvents="none" style={styles.dropTarget} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row', backgroundColor: '#000000' },
  // Clips the camera's preview and the outlines to its side of the split view.
  camera: { flex: 1, minWidth: 0, overflow: 'hidden', backgroundColor: '#000000' },
  topBar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noButton: { width: glass.topBarButton },
  capsule: { height: glass.topBarButton, paddingHorizontal: 14 },
  capsuleText: { ...font('subheadline', 'emphasized'), color: '#FFFFFF' },
  bottomArea: { justifyContent: 'flex-end' },
  pulledDown: { alignSelf: 'center', maxWidth: '80%' },
  pulledDownText: { flexShrink: 1 },
  bottom: { paddingHorizontal: 10, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  // The controls go to the camera's own edges.
  splitBottom: { maxWidth: '100%' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  dropTarget: {
    ...StyleSheet.absoluteFill,
    borderWidth: 4,
    borderColor: accent,
    borderRadius: 24,
    margin: 8,
    backgroundColor: withAlpha(accent, 0.12),
  },
});
