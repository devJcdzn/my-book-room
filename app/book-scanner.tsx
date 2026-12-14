import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { postStart } from '@/src/services/community';
import { TOUR } from '@/src/utils/onboarding';
import { selectTourBook, TourHint, tourTargetStyle, useTourStep } from '@/src/components/onboarding-tour';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { requireNativeView } from 'expo';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppTextInput, FieldError, useFormFieldStyles } from '@/src/components/app-text-input';
import { PrimaryButton } from '@/src/components/primary-button';
import { BookJacketSheet } from '@/src/components/book-jacket-sheet';
import { SpineInspection } from '@/src/components/spine-inspection';
import { LibrarySheet } from '@/src/components/library-sheet';
import { cropScanImage, faceLabels, nativeBookScanner, normalizeScanImage, readScanImage, type ScanDraft, type ScanImage, persistBookScan } from '@/src/services/book-scan';
import { rememberCatalogEdition } from '@/src/services/book-catalog';
import { searchScannerBookSources } from '@/src/services/book-search';
import { isValidIsbn, normalizeIsbn } from '@/src/services/open-library';
import { getPreferredCatalogLocale } from '@/src/utils/book-key';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { spineMeetsResolution, type BookFace } from '@/src/types/book-artwork';
import { scanIdentifiers } from '@/src/utils/book-scan-identifiers';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { bookCoverPalette, bookThickness } from '@/src/types/book-artwork';
import type { BookSearchResult } from '@/src/types/book';

const LiveBookCamera = nativeBookScanner?.supportsLiveCamera?.()
  ? requireNativeView<ViewProps & {
    face: BookFace;
    torch: boolean;
    captureRequest: number;
    onReady: () => void;
    onFailure: () => void;
    onPhoto: (event: { nativeEvent: { uri: string; corners?: number[] } }) => void;
  }>('BookScanner')
  : null;

const framing = [0.08, 0.08, 0.92, 0.08, 0.92, 0.92, 0.08, 0.92];
const clamp = (value: number) => Math.min(1, Math.max(0, value));

function validCorners(points: number[]) {
  return points.length === 8 && points.every(value => Number.isFinite(value) && value >= 0 && value <= 1)
    && [0, 2, 4, 6].every(index => {
      const next = (index + 2) % 8;
      const last = (index + 4) % 8;
      return (points[next] - points[index]) * (points[last + 1] - points[next + 1])
        - (points[next + 1] - points[index + 1]) * (points[last] - points[next]) > 0.00015;
    });
}

export default function BookScanner() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
  const formFieldStyles = useFormFieldStyles();
  const styles = useStyles();
  const { shelfId, status, bookId, face, query, from } = useLocalSearchParams<{ shelfId?: string; status?: string; bookId?: string; face?: string; query?: string; from?: string }>();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [viewport, setViewport] = useState({ width: 0, height: 0, frameHeight: 0, centerY: 0 });
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const scanning = useRef(false);
  const operation = useRef(false);
  const drag = useRef<{ index: number; x: number; y: number; startX: number; startY: number }>(undefined);
  const [originals, setOriginals] = useState<Partial<Record<BookFace, { image: ScanImage; points: number[]; rectangular?: boolean }>>>({});
  const target = useLibraryStore(state => state.books.find(book => book.id === bookId));
  const [draft, setDraft] = useState<ScanDraft>({
    faces: {}, publisher: target?.publisher, isbn: target?.isbn, asin: target?.asin, title: target?.title ?? query, author: target?.author,
  });
  const existingCover = useBookCoverUri(target);
  const existingSpine = useBookCoverUri(target, 'spine');
  const existingBack = useBookCoverUri(target, 'back');
  const existingEdge = useBookCoverUri(target, 'edge');
  const [pages, setPages] = useState(target?.totalPages ? String(target.totalPages) : '');
  const [coverColor, setCoverColor] = useState(target?.coverColor ?? bookCoverPalette[0].color);
  const [coverChoice, setCoverChoice] = useState<'photo' | 'catalog' | 'color'>('photo');
  const [pendingCover, setPendingCover] = useState({ choice: coverChoice, color: coverColor });
  const [faceSizes, setFaceSizes] = useState<Partial<Record<BookFace, { uri: string; aspect: number }>>>({});
  const [slotWidths, setSlotWidths] = useState<Partial<Record<BookFace, number>>>({});
  const [showIdentifiers, setShowIdentifiers] = useState(false);
  const tourStep = useTourStep();
  const [sheet, setSheet] = useState<BookFace | 'details' | 'appearance' | 'results' | undefined>(face === 'spine' ? 'spine' : query ? 'details' : undefined);
  const [mode, setMode] = useState<BookFace | 'barcode'>();
  const [crop, setCrop] = useState<{ face: BookFace; image: ScanImage }>();
  const [jacket, setJacket] = useState<ScanImage>();
  const [galleryPhoto, setGalleryPhoto] = useState(false);
  const [zoom, setZoom] = useState(1);
  const pinch = useRef<{ distance: number; zoom: number } | undefined>(undefined);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panStart = useRef<{ x: number; y: number; pageX: number; pageY: number } | undefined>(undefined);
  const resetZoom = () => { setZoom(1); setPan({ x: 0, y: 0 }); };
  const [preview, setPreview] = useState<ScanImage>();
  const [points, setPoints] = useState(framing);
  const [captureRequest, setCaptureRequest] = useState(0);
  const [liveUnavailable, setLiveUnavailable] = useState(false);
  const [takingPhoto, setTakingPhoto] = useState(false);
  const [automatic, setAutomatic] = useState(true);
  const [torch, setTorch] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const border = night ? darkTheme.border : colors.line;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const paper = night ? darkTheme.surface : colors.paper;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const fieldStyle = [formFieldStyles.field, night && formFieldStyles.night];

  const run = async (action: () => Promise<void>) => {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setMessage('');
    try { await action(); }
    catch { setMessage('Não foi possível concluir esta etapa. Tente novamente ou continue manualmente.'); }
    finally { operation.current = false; setBusy(false); }
  };

  const pendingGallery = useRef<(() => void) | undefined>(undefined);
  const openPendingGallery = useCallback(() => {
    const open = pendingGallery.current;
    pendingGallery.current = undefined;
    open?.();
  }, []);

  const importJacket = () => void run(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (result.canceled) return;
    const image = await readScanImage(result.assets[0].uri);
    if (image.width <= image.height || image.width < 3) {
      setMessage('Escolha uma imagem horizontal com contracapa, lombada e capa, sem abas.');
      return;
    }
    setJacket(image);
  });

  const startCamera = (face: BookFace | 'barcode') => void run(async () => {
    const granted = permission?.granted || (await requestPermission()).granted;
    if (!granted) { setMessage('Câmera indisponível. Importe uma foto ou digite os dados do livro.'); return; }
    scanning.current = false;
    setGalleryPhoto(false);
    resetZoom();
    setPreview(undefined);
    setCrop(undefined);
    setCaptureRequest(0);
    setTorch(false);
    setCameraReady(false);
    setMode(face);
  });

  const saveCrop = async (face: BookFace, source: ScanImage, corners: number[], image: ScanImage) => {
    const lines = !nativeBookScanner || face === 'edge' || face === 'back' ? [] : await nativeBookScanner.recognize(image.uri).catch(() => []);
    const identifiers = scanIdentifiers(lines);
    const readable = lines.filter(line => /\p{L}{3}/u.test(line) && !/\b(?:ISBN|ASIN)\b/i.test(line));
    const title = readable[0];
    const author = readable.slice(1).reverse().find(line => /^[\p{L}.'’-]+(?: [\p{L}.'’-]+){1,3}$/u.test(line));
    setDraft(value => ({
      ...value, faces: { ...value.faces, [face]: image },
      isbn: identifiers.isbn ?? value.isbn, asin: identifiers.asin ?? value.asin, title: value.title || title, author: value.author || author,
    }));
    if (face === 'cover') setCoverChoice('photo');
    setPreview(undefined);
    setOriginals(current => ({ ...current, [face]: { image: source, points: corners, rectangular: galleryPhoto } }));
    setCrop(undefined);
    setMode(undefined);
  };

  const renderCrop = async (image: ScanImage, corners: number[]) => {
    if (!nativeBookScanner) throw new Error('Scanner unavailable');
    return readScanImage(await nativeBookScanner.rectify(image.uri, corners));
  };

  const beginCrop = async (face: BookFace, image: ScanImage, guide?: number[], liveCorners?: number[]) => {
    const isCoverFace = face === 'cover' || face === 'back';
    const ratio = isCoverFace ? 0.68 : face === 'spine' ? 0.16 : 0.24;
    const halfWidth = Math.min(0.42, 0.42 * image.height / image.width * ratio);
    const fallback = guide ?? [0.5 - halfWidth, 0.08, 0.5 + halfWidth, 0.08, 0.5 + halfWidth, 0.92, 0.5 - halfWidth, 0.92];
    const plausible = (candidate?: number[] | null): candidate is number[] => {
      if (!candidate || !validCorners(candidate)) return false;
      const length = (a: number, b: number) => Math.hypot(
        (candidate[a] - candidate[b]) * image.width,
        (candidate[a + 1] - candidate[b + 1]) * image.height,
      );
      const aspect = (length(0, 2) + length(6, 4)) / (length(0, 6) + length(2, 4));
      const min = isCoverFace ? 0.35 : 0.025;
      const max = isCoverFace ? 1.4 : face === 'spine' ? 0.32 : 0.48;
      return aspect >= min && aspect <= max && candidate.every((value, index) => {
        const low = index % 2 ? fallback[1] : fallback[0];
        const high = index % 2 ? fallback[5] : fallback[2];
        const margin = (high - low) * 0.24;
        return value > 0.005 && value < 0.995 && value >= low - margin && value <= high + margin;
      });
    };
    const stableLive = automatic && plausible(liveCorners) ? liveCorners : undefined;
    const detected = automatic && (!stableLive || isCoverFace)
      ? await nativeBookScanner?.inspect(image.uri).catch(() => null)
      : null;
    const corners = plausible(detected) ? detected : stableLive ?? fallback;
    setPoints(corners);
    setCrop({ face, image });
    setMode(undefined);
    if (corners !== fallback) setPreview(await renderCrop(image, corners));
  };

  const acceptCrop = () => void run(async () => {
    if (!crop || !validCorners(points)) return;
    if (preview) await saveCrop(crop.face, crop.image, galleryPhoto && preview === crop.image ? [0, 0, 1, 0, 1, 1, 0, 1] : points, preview);
    else setPreview(await (galleryPhoto ? cropScanImage(crop.image, points) : renderCrop(crop.image, points)));
  });

  const updateBookData = (key: 'title' | 'author' | 'publisher' | 'isbn' | 'asin', value: string) => {
    setDraft(current => ({ ...current, [key]: value }));
    setResults([]);
    setMessage('');
  };

  const lookup = () => void run(async () => {
    setResults([]);
    const isbn = [draft.isbn, draft.asin].find(code => code && isValidIsbn(code));
    const text = [draft.title, draft.author].filter(Boolean).join(' ').trim();
    if (!isbn && !text) { setSheet('details'); setMessage('Informe o ISBN ou um título para buscar.'); return; }
    setSheet('results');
    const matches = await searchScannerBookSources({
      isbn,
      title: draft.title,
      author: draft.author,
      locale: getPreferredCatalogLocale(),
    });
    setResults(matches.slice(0, 6));
    if (!matches.length) setMessage('Nenhuma edição encontrada. Você pode preencher os dados manualmente.');
  });

  const saveBook = () => void run(async () => {
    const title = draft.title?.trim();
    const totalPages = Number(pages);
    const isbn = draft.isbn?.trim();
    const asin = draft.asin?.trim();
    const keepUnknownPages = !pages.trim() && !target?.totalPages;
    if ((bookId && !target) || !title || (!keepUnknownPages && (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 99999))
      || (isbn && !isValidIsbn(isbn)) || (asin && !/^[a-z0-9]{10}$/i.test(asin))) {
      setSheet('details');
      setMessage('Confira o título, o total de páginas e os identificadores preenchidos.');
      return;
    }
    const store = useLibraryStore.getState();
    const edition = draft.catalog;
    const existing = target ?? store.books.find(book =>
      Boolean(isbn && book.isbn && normalizeIsbn(book.isbn) === normalizeIsbn(isbn))
      || Boolean(asin && book.asin === asin.toUpperCase())
      || Boolean(edition?.editionKey && edition.editionKey === book.openLibraryEditionKey));
    const scope = useLibraryStore.persist.getOptions().name;
    const artwork = await persistBookScan(draft, coverChoice !== 'photo', existing?.artwork);
    if (scope !== useLibraryStore.persist.getOptions().name) return;
    const linkedIsbn = edition?.isbn && isValidIsbn(edition.isbn) ? normalizeIsbn(edition.isbn) : undefined;
    const catalog = edition ? { catalogIsbn: linkedIsbn, openLibraryWorkKey: edition.workKey,
      openLibraryEditionKey: edition.editionKey } : existing?.openLibraryWorkKey || existing?.openLibraryEditionKey
      ? { catalogIsbn: existing.catalogIsbn ?? existing.isbn, openLibraryWorkKey: existing.openLibraryWorkKey,
        openLibraryEditionKey: existing.openLibraryEditionKey }
      : undefined;
    const coverUrl = coverChoice === 'color' ? null : edition?.coverUrl;
    const details = { title, publisher: draft.publisher?.trim() || undefined, author: draft.author?.trim() || 'Autor desconhecido', coverColor,
      isbn: isbn ? normalizeIsbn(isbn) : undefined, asin };
    const bookIdsBefore = new Set(store.books.map(book => book.id));
    if (existing) {
      store.updateBookArtwork(existing.id, { artwork: artwork ?? null, coverUrl, details, catalog });
      if (!keepUnknownPages) store.updateTotalPages(existing.id, totalPages);
    } else {
      store.addCustomBook({ ...details, totalPages, artwork, coverUrl: coverUrl ?? undefined,
        ...catalog },
      shelfId, status === 'want-to-read' ? 'want-to-read' : 'reading');
    }
    if (edition) void rememberCatalogEdition(edition).catch(() => undefined);
    const addedBook = useLibraryStore.getState().books.find(item => !bookIdsBefore.has(item.id));
    if (addedBook && selectTourBook(addedBook.id)) return;
    if (addedBook?.status === 'reading') void postStart(addedBook);
    if (from === 'onboarding') {
      if (!selectTourBook(existing?.id)) router.dismissTo('/(tabs)/books');
    } else {
      router.back();
    }
  });

  const selectEdition = (catalog: BookSearchResult) => {
    setDraft(value => ({ ...value, catalog, title: catalog.title, publisher: catalog.publisher,
      author: catalog.author === 'Autor desconhecido' ? value.author : catalog.author,
      isbn: catalog.isbn ?? value.isbn }));
    if (catalog.totalPages && !target) setPages(String(catalog.totalPages));
    setMessage('');
    setSheet('details');
  };

  const scannedCover = draft.faces.cover?.uri ?? (target?.artwork?.faces.cover ? existingCover : undefined);
  const catalogCover = draft.catalog?.coverUrl ?? target?.coverUrl;
  const coverFor = (choice: typeof coverChoice) => choice === 'color' ? undefined
    : choice === 'catalog' ? catalogCover : scannedCover ?? catalogCover;
  const selectedCover = coverFor(coverChoice);
  const savedFaces = { cover: scannedCover, spine: existingSpine, back: existingBack, edge: existingEdge };

  const baseCropWidth = crop ? Math.max(1, Math.min(viewport.width - 20, (viewport.height - 20) * crop.image.width / crop.image.height)) : 1;
  const cropWidth = baseCropWidth * zoom;
  const cropHeight = crop ? cropWidth * crop.image.height / crop.image.width : 1;
  const guideRatio = (mode === 'cover' || mode === 'back') ? 0.68 : mode === 'spine' ? 0.16 : 0.24;
  const guideHeight = mode === 'barcode' ? 104 : mode === 'spine' ? viewport.height * 0.92 : Math.min(width * 0.72 / guideRatio, viewport.height * 0.85, 460);
  const guideWidth = mode === 'barcode' ? width * 0.78 : guideHeight * guideRatio;
  const processPhoto = async (face: BookFace, uri: string, liveCorners?: number[]) => {
    const frame = await normalizeScanImage(uri);
    const scale = Math.max(width / frame.width, viewport.frameHeight / frame.height);
    const insetX = (1 - Math.min(0.96, guideWidth / (frame.width * scale))) / 2;
    const centerY = viewport.centerY;
    const top = clamp(0.5 + (centerY - viewport.frameHeight / 2 - guideHeight / 2) / (frame.height * scale));
    const bottom = clamp(0.5 + (centerY - viewport.frameHeight / 2 + guideHeight / 2) / (frame.height * scale));
    const fallback = [insetX, top, 1 - insetX, top, 1 - insetX, bottom, insetX, bottom];
    await beginCrop(face, frame, validCorners(fallback) ? fallback : framing, liveCorners);
  };

  const useLiveCamera = automatic && LiveBookCamera && !liveUnavailable;

  const closeCapture = () => {
    if (busy || takingPhoto) return;
    setPreview(undefined);
    setCrop(undefined);
    setGalleryPhoto(false);
    resetZoom();
    setMode(undefined);
    setMessage('');
  };

  return (
    <View style={{ flex: 1, backgroundColor: mode || crop ? '#151513' : night ? darkTheme.bg : colors.cream }}>
      {(mode || crop) && <StatusBar style="light" />}
      <Stack.Screen options={{ headerShown: false, gestureEnabled: !mode && !crop && !busy }} />
      {(mode || crop) ? (
        <View style={[styles.capture, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12) }]} onLayout={event => {
          const frameHeight = event.nativeEvent.layout.height;
          setViewport(previous => ({ ...previous, frameHeight }));
        }}>
          {mode && mode !== 'barcode' && useLiveCamera && LiveBookCamera ? <LiveBookCamera
            style={StyleSheet.absoluteFill} face={mode} torch={torch} captureRequest={captureRequest}
            onReady={() => setCameraReady(true)} onFailure={() => {
              setTakingPhoto(false);
              if (!cameraReady) { setLiveUnavailable(true); return; }
              setMessage('Não foi possível fotografar. Tente novamente ou use a galeria.');
            }}
            onPhoto={({ nativeEvent }) => {
              setTakingPhoto(false);
              void run(() => processPhoto(mode, nativeEvent.uri, nativeEvent.corners));
            }} /> : mode && <CameraView ref={camera} facing="back" enableTorch={torch} style={StyleSheet.absoluteFill}
            onCameraReady={() => setCameraReady(true)} onMountError={() => setMessage('A câmera não abriu. Volte e escolha uma foto da galeria.')}
            barcodeScannerSettings={mode === 'barcode' ? { barcodeTypes: ['ean13', 'upc_a', 'code128', 'qr'] } : undefined}
            onBarcodeScanned={mode === 'barcode' ? event => {
              if (scanning.current) return;
              const identifiers = scanIdentifiers([event.data]);
              if (!identifiers.isbn && !identifiers.asin) { setMessage('Código sem ISBN reconhecido.'); return; }
              scanning.current = true;
              setDraft(value => ({ ...value, isbn: identifiers.isbn ?? value.isbn, asin: identifiers.asin ?? value.asin }));
              closeCapture();
            } : undefined} />}
          <View style={styles.captureHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar" disabled={busy || takingPhoto} onPress={closeCapture} style={styles.cameraButton}>
              <Ionicons name="close" size={24} color="white" />
            </Pressable>
            <Text style={styles.captureTitle}>{crop ? preview ? (galleryPhoto && preview === crop.image ? 'Foto da galeria' : 'Prévia do recorte') : 'Ajustar recorte' : mode === 'barcode' ? 'Código de barras' : mode ? faceLabels[mode] : ''}</Text>
            {crop && !preview ? <Pressable accessibilityRole="button" accessibilityLabel="Girar foto" disabled={busy} style={styles.cameraButton}
              onPress={() => void run(async () => {
                const image = await normalizeScanImage(crop.image.uri, 90);
                setCrop({ ...crop, image });
                setPoints([6, 0, 2, 4].flatMap(index => [1 - points[index + 1], points[index]]));
              })}><Ionicons name="refresh" size={22} color="white" /></Pressable> : mode ? <Pressable accessibilityRole="button" accessibilityLabel="Lanterna" accessibilityState={{ selected: torch }}
              style={styles.cameraButton} onPress={() => setTorch(value => !value)}>
              <Ionicons name={torch ? 'flash' : 'flash-outline'} size={22} color="white" />
            </Pressable> : <View style={styles.cameraButtonPlaceholder} />}
          </View>
          <View style={styles.captureStage} onLayout={({ nativeEvent: { layout } }) => setViewport(previous => ({ ...previous, width: layout.width, height: layout.height, centerY: layout.y + layout.height / 2 }))}>
            {preview ? <Image source={preview.uri} contentFit="contain" style={StyleSheet.absoluteFill} /> : crop ? (
              <View style={{ width: cropWidth, height: cropHeight, transform: [{ translateX: pan.x }, { translateY: pan.y }] }}
                onStartShouldSetResponder={() => !busy}
                onResponderGrant={({ nativeEvent: { pageX, pageY, locationX, locationY } }) => {
                  const distance = (i: number) => Math.hypot(points[i] * cropWidth - locationX, points[i + 1] * cropHeight - locationY);
                  const index = [0, 2, 4, 6].reduce((best, i) => distance(i) < distance(best) ? i : best);
                  if (distance(index) > 28) {
                    panStart.current = { ...pan, pageX, pageY };
                    return;
                  }
                  drag.current = { index, x: points[index], y: points[index + 1], startX: pageX, startY: pageY };
                }}
                onResponderMove={({ nativeEvent: { pageX, pageY, touches } }) => {
                  if (touches.length >= 2) {
                    const [first, second] = touches;
                    const distance = Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
                    if (!pinch.current && distance > 0) pinch.current = { distance, zoom };
                    if (pinch.current) {
                      const nextZoom = Math.max(1, Math.min(6, pinch.current.zoom * distance / pinch.current.distance));
                      setZoom(nextZoom);
                      if (nextZoom === 1) setPan({ x: 0, y: 0 });
                    }
                    drag.current = undefined;
                    panStart.current = undefined;
                    return;
                  }
                  if (pinch.current) return;
                  const anchor = drag.current;
                  if (!anchor) {
                    const start = panStart.current;
                    if (start) {
                      const maxX = Math.max(0, (cropWidth - viewport.width) / 2);
                      const maxY = Math.max(0, (cropHeight - viewport.height) / 2);
                      setPan({ x: Math.max(-maxX, Math.min(maxX, start.x + pageX - start.pageX)),
                        y: Math.max(-maxY, Math.min(maxY, start.y + pageY - start.pageY)) });
                    }
                    return;
                  }
                  const next = [...points];
                  next[anchor.index] = clamp(anchor.x + (pageX - anchor.startX) / cropWidth);
                  next[anchor.index + 1] = clamp(anchor.y + (pageY - anchor.startY) / cropHeight);
                  if (galleryPhoto) {
                    const index = anchor.index;
                    const x = next[index];
                    const y = next[index + 1];
                    next[index === 0 ? 6 : index === 6 ? 0 : index === 2 ? 4 : 2] = x;
                    next[(index ^ 2) + 1] = y;
                  }
                  if (validCorners(next)) setPoints(next);
                }}
                onResponderRelease={() => { drag.current = undefined; panStart.current = undefined; pinch.current = undefined; }}
                onResponderTerminate={() => { drag.current = undefined; panStart.current = undefined; pinch.current = undefined; }}>
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <Image source={crop.image.uri} contentFit="fill" style={StyleSheet.absoluteFill} />
                  {[0, 2, 4, 6].map(index => {
                    const next = (index + 2) % 8;
                    const x = points[index] * cropWidth;
                    const y = points[index + 1] * cropHeight;
                    const dx = points[next] * cropWidth - x;
                    const dy = points[next + 1] * cropHeight - y;
                    const length = Math.hypot(dx, dy);
                    return <View key={index} style={[styles.cropLine, { width: length, left: x + (dx - length) / 2, top: y + dy / 2,
                      transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }]} />;
                  })}
                  {[0, 2, 4, 6].map(index => <View key={index} style={[styles.point, { left: points[index] * cropWidth - 8, top: points[index + 1] * cropHeight - 8 }]} />)}
                </View>
              </View>
            ) : <View pointerEvents="none" style={{ width: guideWidth, height: guideHeight }}>
              <View style={styles.dashedGuide} />
            </View>}
          </View>
          <View style={styles.captureFooter}>
            <Text accessibilityLiveRegion="polite" style={styles.cameraText}>{message || ((busy || takingPhoto) ? 'Processando foto…' : crop
              ? preview ? 'Confira a imagem antes de usar.' : 'Use a pinça para ampliar e arraste os cantos.' : mode === 'barcode' ? 'Enquadre o código de barras.' : 'Mantenha o celular paralelo à face do livro.')}</Text>
            {mode && mode !== 'barcode' && <View style={styles.row}>
              {[true, false].map(auto => <Pressable key={String(auto)} accessibilityRole="button"
                accessibilityState={{ selected: automatic === auto }} disabled={busy || takingPhoto}
                onPress={() => {
                  if (automatic === auto) return;
                  setCameraReady(false);
                  setCaptureRequest(0);
                  setAutomatic(auto);
                }} style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 22,
                  backgroundColor: automatic === auto ? '#525f48' : '#33332f' }}>
                <Text style={{ color: 'white' }}>{auto ? 'Auto' : 'Manual'}</Text>
              </Pressable>)}
            </View>}
            {crop?.face === 'spine' && preview && !spineMeetsResolution(preview.width, preview.height) && (
              <Text style={styles.cameraText}>Pouca resolução para a prateleira. Aproxime o livro e refaça para deixar o texto mais legível.</Text>
            )}
            {crop && !preview && <View style={styles.row}>
              {[1, 2, 3].map(value => <Pressable key={value} accessibilityRole="button"
                accessibilityLabel={`Zoom ${value} vezes`} accessibilityState={{ selected: zoom === value }}
                style={[styles.cameraButton, zoom === value && { backgroundColor: '#525f48' }]}
                onPress={() => { setZoom(value); setPan({ x: 0, y: 0 }); }}>
                <Text style={{ color: 'white' }}>{value}×</Text>
              </Pressable>)}
            </View>}
            {crop ? <View style={styles.row}>
              {preview && !galleryPhoto && <Pressable accessibilityRole="button" style={[styles.cameraButton, { width: 72 }]} accessibilityLabel="Refazer foto" disabled={busy}
                onPress={() => { void startCamera(crop.face); }}><Text style={{ color: 'white' }}>Refazer</Text></Pressable>}
              {preview && <Pressable accessibilityRole="button" style={[styles.cameraButton, { width: 72 }]} accessibilityLabel="Ajustar recorte" disabled={busy}
                onPress={() => { resetZoom(); setPreview(undefined); }}><Text style={{ color: 'white' }}>Ajustar</Text></Pressable>}
              <PrimaryButton isNight label={preview ? (galleryPhoto && preview === crop.image ? 'Usar original' : 'Usar foto') : 'Ver prévia'} disabled={busy} onPress={acceptCrop} />
            </View> : mode && mode !== 'barcode' &&
              <Pressable accessibilityRole="button" accessibilityLabel="Fotografar" accessibilityState={{ disabled: busy || !cameraReady, busy }}
                disabled={busy || takingPhoto || !cameraReady || !viewport.frameHeight || !guideHeight} style={[styles.shutter, !cameraReady && { opacity: 0.45 }]} onPress={() => {
                  if (useLiveCamera) {
                    setTakingPhoto(true);
                    setCaptureRequest(value => value + 1);
                    return;
                  }
                  void run(async () => {
                    const photo = await camera.current?.takePictureAsync({ quality: 1 });
                    if (!photo) throw new Error('No camera image');
                    await processPhoto(mode, photo.uri);
                  });
                }}>{busy || takingPhoto ? <ActivityIndicator color="white" /> : <View style={styles.shutterFill} />}</Pressable>}
          </View>
        </View>
      ) : (
        <>
          <View style={[styles.editorHeader, { paddingTop: insets.top + 8 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar scanner" disabled={busy} onPress={() => router.back()}
              style={({ pressed }) => [styles.headerButton, { backgroundColor: paper, borderColor: border, opacity: pressed ? 0.65 : 1 }]}>
              <Ionicons name="close" size={22} color={ink} />
            </Pressable>
            <Text accessibilityRole="header" style={[styles.editorTitle, { color: ink }]}>{target ? 'Editar livro' : 'Adicionar livro'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Salvar livro" disabled={busy} onPress={saveBook}
              style={({ pressed }) => [styles.headerButton, { backgroundColor: ink, borderColor: ink, opacity: busy || pressed ? 0.65 : 1 }]}>
              <Ionicons name="checkmark" size={22} color={paper} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) }]} keyboardShouldPersistTaps="handled">
            <Text style={{ color: muted, textAlign: 'center' }}>
              Escanear é opcional. Use suas fotos, a capa do catálogo ou uma capa colorida.
            </Text>
            {from === 'onboarding' && tourStep === TOUR.library && <TourHint night={night}
              title="Escaneie ou cadastre" text="Fotografe a capa para deixar o livro 3D igual ao seu, ou preencha os dados manualmente."
              action="Fotografar capa" onAction={busy ? undefined : () => startCamera('cover')}
              skipLabel="Sem câmera" onSkipStep={busy ? undefined : () => setSheet('details')} />}
            <View style={styles.bookSlots}>
              {(['spine', 'cover', 'back', 'edge'] as const).map(face => {
                const image = draft.faces[face]?.uri ?? {
                  cover: selectedCover, spine: existingSpine, back: existingBack, edge: existingEdge,
                }[face];
                const size = faceSizes[face];
                const available = slotWidths[face];
                const aspect = image && size?.uri === image ? size?.aspect : undefined;
                const frame = aspect && available ? {
                  width: Math.min(available, 190 * aspect),
                  height: Math.min(190, available / aspect),
                  alignSelf: 'center' as const,
                } : undefined;
                return (
                  <Pressable key={face} onLayout={event => {
                    const slotWidth = event.nativeEvent.layout.width;
                    setSlotWidths(current => current[face] === slotWidth ? current : { ...current, [face]: slotWidth });
                  }} accessibilityRole="button" accessibilityLabel={`${image ? 'Editar' : 'Adicionar'}: ${faceLabels[face]}`}
                    disabled={busy} onPress={() => setSheet(face)}
                    style={({ pressed }) => [styles.slot, (face === 'cover' || face === 'back') && styles.coverSlot, { opacity: pressed ? 0.7 : 1 }]}>
                    <View style={styles.slotStage}><View style={[styles.slotFrame, (face === 'spine' || face === 'edge') && styles.slimFrame, {
                      borderColor: image ? border : accent, borderStyle: image ? 'solid' : 'dashed', backgroundColor: paper,
                    }, frame, face === 'cover' && tourStep === TOUR.library && !image && tourTargetStyle(night)]}>
                      {image ? <Image source={image} contentFit="contain" style={StyleSheet.absoluteFill}
                        onLoad={({ source }) => {
                          if (source.width > 0 && source.height > 0) {
                            setFaceSizes(current => ({ ...current, [face]: { uri: image, aspect: source.width / source.height } }));
                          }
                        }} /> : <Ionicons name="add" size={24} color={accent} />}
                    </View></View>
                    <Text style={[styles.slotLabel, { color: muted }]}>{face === 'edge' ? 'Corte' : faceLabels[face]}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={[styles.actionGroup, { backgroundColor: paper, borderColor: border }]}>
              <Pressable accessibilityRole="button" disabled={busy} style={styles.actionRow} onPress={importJacket}>
                <Ionicons name="book-outline" size={23} color={accent} />
                <Text style={[styles.actionLabel, { color: ink }]}>Importar capa aberta</Text>
                <Ionicons name="chevron-forward" size={17} color={muted} />
              </Pressable>
              <View style={[styles.divider, { backgroundColor: border }]} />
              <Pressable accessibilityRole="button" disabled={busy} style={styles.actionRow} onPress={() => startCamera('barcode')}>
                <Ionicons name="barcode-outline" size={23} color={accent} />
                <Text style={[styles.actionLabel, { color: ink }]}>{draft.isbn ? `ISBN ${draft.isbn}` : 'Ler código de barras'}</Text>
                <Ionicons name="chevron-forward" size={17} color={muted} />
              </Pressable>
              <View style={[styles.divider, { backgroundColor: border }]} />
              <Pressable accessibilityRole="button" disabled={busy} style={styles.actionRow} onPress={lookup}>
                <Ionicons name="search-outline" size={23} color={accent} />
                <Text style={[styles.actionLabel, { color: ink }]}>Buscar no catálogo</Text>
                {busy ? <ActivityIndicator color={accent} /> : <Ionicons name="chevron-forward" size={17} color={muted} />}
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Editar dados do livro" disabled={busy}
              onPress={() => { setMessage(''); setSheet('details'); }} style={[styles.infoCard, { backgroundColor: paper, borderColor: border }]}>
              <View style={styles.infoText}>
                <Text style={[styles.infoTitle, { color: ink }]}>{draft.title || 'Dados do livro'}</Text>
                <Text style={{ color: muted }}>{draft.author || (draft.title ? 'Adicionar autor' : 'Título, autor e identificadores')}</Text>
              </View>
              <Ionicons name="create-outline" size={23} color={accent} />
            </Pressable>
          {!sheet && message ? <Text accessibilityRole="alert" style={{ color: muted }}>{message}</Text> : null}
          </ScrollView>
          {jacket && <BookJacketSheet image={jacket} night={night} onClose={() => setJacket(undefined)}
            thickness={target?.artwork?.thickness ?? draft.catalog?.thickness ?? bookThickness(Number(pages))}
            onApply={faces => {
              setDraft(current => ({ ...current, faces: { ...current.faces, ...faces } }));
              setOriginals(current => ({ edge: current.edge }));
              setCoverChoice('photo');
              setJacket(undefined);
            }} />}
          <LibrarySheet visible={Boolean(sheet)} onDismiss={openPendingGallery} title={sheet === 'results' ? 'Resultados do catálogo' : sheet === 'appearance' ? 'Personalizar capa' : sheet && sheet !== 'details' ? faceLabels[sheet] : 'Dados do livro'}
            onClose={() => setSheet(sheet === 'appearance' ? 'details' : undefined)} backgroundColor={paper} textColor={ink} mutedColor={muted}
            height={Math.round(height * (sheet === 'details' || sheet === 'results' ? 0.8 : sheet === 'appearance' ? 0.74 : sheet && (draft.faces[sheet] || savedFaces[sheet]) ? 0.76 : 0.58))} hasForm={sheet === 'details'}>
            {sheet === 'results' ? (
              <View style={styles.detailsForm}>
                {busy ? <ActivityIndicator color={accent} /> : null}
          {results.map((result, index) => (
            <Pressable key={`${result.editionKey ?? result.workKey}:${index}`} accessibilityRole="button" style={[styles.face, styles.row, { backgroundColor: paper }]}
              onPress={() => selectEdition(result)}>
              {result.coverUrl && <Image source={result.coverUrl} style={styles.thumbnail} />}
              <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.label, { color: ink }]}>{result.title}</Text>
              <Text style={{ color: muted }}>{[result.author, result.totalPages && `${result.totalPages} páginas`].filter(Boolean).join(' · ')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={muted} />
            </Pressable>
          ))}

                <FieldError isNight={night} message={message} />
              </View>
            ) : sheet === 'appearance' ? (
              <View style={styles.detailsForm}>
                <View style={[styles.detailsCover, { backgroundColor: pendingCover.color, alignSelf: 'center' }]}>
                  {coverFor(pendingCover.choice) && <Image source={coverFor(pendingCover.choice)} contentFit="contain" style={StyleSheet.absoluteFill} />}
                </View>
                <View style={[styles.actionGroup, { borderColor: border }]}>
                  {([
                    { choice: 'photo', icon: 'scan-outline', label: 'Escanear ou importar capa' },
                    ...(catalogCover ? [{ choice: 'catalog', icon: 'book-outline', label: 'Usar capa do catálogo' } as const] : []),
                    { choice: 'color', icon: 'color-palette-outline', label: 'Usar capa personalizada' },
                  ] as const).map(({ choice, icon, label }) => (
                    <Pressable key={choice} accessibilityRole="button" accessibilityState={{ selected: pendingCover.choice === choice }}
                      style={({ pressed }) => [styles.actionRow, pressed && controls.buttonPressed]}
                      onPress={() => {
                        if (choice === 'photo' && !scannedCover) { setSheet(undefined); return; }
                        setPendingCover(current => ({ ...current, choice }));
                      }}>
                      <Ionicons name={icon} size={21} color={accent} />
                      <Text style={[styles.actionLabel, { color: ink }]}>{label}</Text>
                      {pendingCover.choice === choice && (choice !== 'photo' || scannedCover) && <Ionicons name="checkmark" size={19} color={accent} />}
                    </Pressable>
                  ))}
                </View>
                {pendingCover.choice === 'color' && <View style={[styles.row, { flexWrap: 'wrap' }]}>
                  {bookCoverPalette.map(({ color, label }) => <Pressable key={color} accessibilityRole="button" accessibilityLabel={label}
                    accessibilityState={{ selected: pendingCover.color === color }}
                    onPress={() => setPendingCover({ choice: 'color', color })}
                    style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
                    {pendingCover.color === color && <Ionicons name="checkmark" color="white" size={22} />}
                  </Pressable>)}
                </View>}
                <PrimaryButton isNight={night} label="Concluir" onPress={() => {
                  setCoverColor(pendingCover.color);
                  setCoverChoice(pendingCover.choice);
                  setSheet('details');
                }} />
              </View>
            ) : sheet === 'details' ? (
              <View style={styles.detailsForm}>
                <View style={[styles.detailsPreview, { backgroundColor: night ? darkTheme.surfaceElevated : colors.softFill }]}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Personalizar capa" onPress={() => { setPendingCover({ choice: coverChoice, color: coverColor }); setSheet('appearance'); }} style={[styles.detailsCover, { backgroundColor: coverColor }]}>
                    {selectedCover
                      ? <Image source={selectedCover} contentFit="cover" style={StyleSheet.absoluteFill} />
                      : <Ionicons name="book-outline" size={24} color="white" />}
                  </Pressable>
                  <View style={styles.infoText}>
                    <Text numberOfLines={2} style={[styles.infoTitle, { color: ink }]}>{draft.title?.trim() || 'Seu exemplar'}</Text>
                    <Text numberOfLines={1} style={{ color: muted }}>{draft.author?.trim() || 'Dados do cadastro'}</Text>
                  </View>
                </View>
                {([
                  { key: 'title', label: 'Título', placeholder: 'Título do livro' },
                  { key: 'author', label: 'Autor(a)', placeholder: 'Nome do autor ou autora' },
                  { key: 'publisher', label: 'Editora', placeholder: 'Opcional' },
                ] as const).map(({ key, label, placeholder }) => (
                  <View key={key} style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: muted }]}>{label}</Text>
                    <AppTextInput style={fieldStyle} accessibilityLabel={label} placeholder={placeholder}
                      keyboardAppearance={night ? 'dark' : 'light'} autoCapitalize="words"
                      value={draft[key] ?? ''} onChangeText={value => updateBookData(key, value)} />
                  </View>
                ))}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: muted }]}>Total de páginas</Text>
                  <AppTextInput style={fieldStyle} accessibilityLabel="Total de páginas" keyboardType="number-pad"
                    value={pages} onChangeText={setPages} placeholder="Ex.: 240" />
                </View>
                <View style={[styles.identifiers, { borderColor: border }]}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: showIdentifiers }}
                    onPress={() => setShowIdentifiers(value => !value)}
                    style={({ pressed }) => [styles.actionRow, pressed && controls.buttonPressed]}>
                    <Ionicons name="barcode-outline" size={22} color={accent} />
                    <View style={styles.identifierHeaderText}>
                      <Text style={[styles.actionLabel, styles.identifierHeaderLabel, { color: ink }]}>ISBN e ASIN</Text>
                      {!showIdentifiers && (draft.isbn || draft.asin) && <Text style={[styles.identifierSummary, { color: muted }]}>{[draft.isbn, draft.asin].filter(Boolean).join(' · ')}</Text>}
                    </View>
                    <Ionicons name={showIdentifiers ? 'chevron-up' : 'chevron-down'} size={17} color={muted} />
                  </Pressable>
                  {showIdentifiers && <View style={styles.identifierFields}>
                    {(['isbn', 'asin'] as const).map(key => (
                      <View key={key} style={styles.fieldGroup}>
                        <Text style={[styles.fieldLabel, { color: muted }]}>{key.toUpperCase()}</Text>
                        <AppTextInput style={fieldStyle} accessibilityLabel={key.toUpperCase()} placeholder={key === 'isbn' ? 'ISBN da edição' : 'ASIN da edição'}
                          autoCapitalize="characters" autoCorrect={false} keyboardAppearance={night ? 'dark' : 'light'}
                          value={draft[key] ?? ''} onChangeText={value => updateBookData(key, value)} />
                      </View>
                    ))}
                  </View>}
                </View>
                <FieldError isNight={night} message={message} />
                <PrimaryButton isNight={night} label="Concluir" disabled={busy} onPress={() => { setSheet(undefined); setMessage(''); }} />
              </View>
            ) : sheet && (
              <View style={styles.sheetBody}>
                {sheet === 'spine' && (draft.faces.spine?.uri ?? savedFaces.spine) ? (
                  <SpineInspection uri={(draft.faces.spine?.uri ?? savedFaces.spine)!} />
                ) : (draft.faces[sheet]?.uri ?? savedFaces[sheet]) && <View style={{ height: 130, alignItems: 'center' }}>
                  <Image source={draft.faces[sheet]?.uri ?? savedFaces[sheet]} contentFit="contain"
                    style={{ width: 108, height: 130 }} />
                </View>}
                <View style={[styles.sheetActions, { borderColor: border, backgroundColor: night ? darkTheme.surfaceElevated : colors.softFill }]}>
                  {([
                    { icon: 'camera-outline', title: draft.faces[sheet] ? 'Refazer foto' : 'Fotografar' },
                    { icon: 'images-outline', title: 'Escolher da galeria' },
                    ...(draft.faces[sheet] || savedFaces[sheet] ? [{ icon: 'crop-outline', title: 'Ajustar' }] as const : []),
                    ...(draft.faces[sheet] ? [
                      { icon: 'trash-outline', title: 'Remover foto' },
                    ] as const : []),
                  ] as const).map(({ icon, title }, index) => {
                    const destructive = icon === 'trash-outline';
                    const tint = destructive ? night ? darkTheme.danger : colors.danger : accent;
                    return (
                      <View key={icon}>
                        {index > 0 && <View style={[styles.sheetDivider, { backgroundColor: border }]} />}
                        <Pressable accessibilityRole="button" onPress={() => {
                          setSheet(undefined);
                          if (icon === 'camera-outline') startCamera(sheet);
                          if (icon === 'images-outline') {
                            pendingGallery.current = () => void run(async () => {
                              const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
                              const asset = result.canceled ? undefined : result.assets[0];
                              if (!asset) return;
                              const image = await readScanImage(asset.uri);
                              resetZoom();
                              setGalleryPhoto(true);
                              setPoints([0, 0, 1, 0, 1, 1, 0, 1]);
                              setCrop({ face: sheet, image });
                              setPreview(image);
                            });
                          }
                          if (icon === 'crop-outline') void run(async () => {
                            const original = originals[sheet];
                            const uri = draft.faces[sheet]?.uri ?? savedFaces[sheet];
                            if (!original && !uri) return;
                            const image = original?.image ?? await normalizeScanImage(uri!);
                            resetZoom();
                            setGalleryPhoto(original?.rectangular ?? !original);
                            setPoints(original?.points ?? [0, 0, 1, 0, 1, 1, 0, 1]);
                            setPreview(undefined);
                            setCrop({ face: sheet, image });
                          });
                          if (destructive) {
                            setDraft(value => ({ ...value, faces: { ...value.faces, [sheet]: undefined } }));
                            setOriginals(current => ({ ...current, [sheet]: undefined }));
                          }
                        }}
                          style={({ pressed }) => [styles.actionRow, styles.sheetAction, pressed && controls.buttonPressed]}>
                          <View style={[styles.sheetIcon, { backgroundColor: destructive ? paper : night ? darkTheme.selection : colors.sageSoft }]}>
                            <Ionicons name={icon} size={21} color={tint} />
                          </View>
                          <Text style={[styles.actionLabel, { color: destructive ? tint : ink }]}>{title}</Text>
                          {!destructive && <Ionicons name="chevron-forward" size={18} color={muted} />}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
          </LibrarySheet>
        </>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 16 },
  editorHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 8 },
  editorTitle: { flex: 1, textAlign: 'center', fontFamily: typography.editorial, fontSize: 25 },
  headerButton: { ...controls.iconButton, borderWidth: StyleSheet.hairlineWidth },
  bookSlots: { flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 360, gap: 4, marginVertical: 12 },
  slot: { flex: 1.5, minWidth: 44, gap: 8 },
  coverSlot: { flex: 3 },
  slotStage: { height: 190, justifyContent: 'center' },
  slotFrame: { height: 190, borderWidth: 1, borderRadius: 12, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  slimFrame: { width: '90%', alignSelf: 'center', borderRadius: 8 },
  slotLabel: { textAlign: 'center', fontSize: 12 },
  actionGroup: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.medium, borderCurve: 'continuous' },
  actionRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, gap: 12 },
  actionLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 49 },
  infoCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.medium, borderCurve: 'continuous' },
  infoText: { flex: 1, gap: 5 },
  infoTitle: { fontFamily: typography.editorial, fontSize: 21 },
  sheetBody: { gap: 8, paddingTop: 10 },
  sheetActions: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.large, borderCurve: 'continuous', overflow: 'hidden' },
  sheetAction: { minHeight: 60, paddingHorizontal: 12 },
  sheetIcon: { ...controls.iconButton, width: 40, height: 40, borderRadius: 20 },
  sheetDivider: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  detailsForm: { gap: 16, paddingTop: 10 },
  detailsPreview: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radii.medium, borderCurve: 'continuous', padding: 12 },
  detailsCover: { width: 48, height: 66, borderRadius: 7, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fieldGroup: { gap: 7 },
  fieldLabel: { fontSize: 14, fontWeight: '500' },
  identifiers: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.medium, borderCurve: 'continuous' },
  identifierHeaderText: { flex: 1, alignItems: 'center', gap: 5 },
  identifierHeaderLabel: { flex: 0, textAlign: 'center' },
  identifierSummary: { textAlign: 'center' },
  identifierFields: { padding: 12, paddingTop: 0, gap: 12 },
  face: { padding: 12, gap: 8, borderRadius: radii.medium },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  label: { fontSize: 16, fontWeight: '600' },
  thumbnail: { width: 34, height: 47, borderRadius: 5 },
  capture: { flex: 1 },
  captureHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 8, backgroundColor: 'transparent' },
  captureTitle: { flexShrink: 1, color: 'white', backgroundColor: '#151513B8', borderRadius: 20, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 8, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  cameraButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF20' },
  cameraButtonPlaceholder: { width: 44 },
  captureStage: { overflow: 'hidden', flex: 1, alignItems: 'center', justifyContent: 'center' },
  captureFooter: { alignItems: 'center', paddingHorizontal: 22, paddingVertical: 12, gap: 12, backgroundColor: 'transparent' },
  cameraText: { color: 'white', textAlign: 'center', fontSize: 14, backgroundColor: '#151513B8', borderRadius: 16, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 6 },
  shutter: { width: 68, height: 68, borderWidth: 3, borderColor: 'white', borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  shutterFill: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'white' },
  dashedGuide: { flex: 1, borderWidth: 2, borderColor: 'white', borderRadius: 10, borderStyle: 'dashed' },
  cropLine: { position: 'absolute', height: 2, backgroundColor: colors.white },
  point: { position: 'absolute', width: 16, height: 16, borderRadius: 8, borderColor: colors.white, borderWidth: 2, backgroundColor: colors.sageDark },
}));
