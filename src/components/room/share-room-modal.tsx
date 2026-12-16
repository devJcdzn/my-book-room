import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useCommunity } from '@/src/services/community';
import { supabase } from '@/src/services/supabase';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Clipboard,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  type ViewProps,
} from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { showAlert } from '@/src/components/app-dialog';
import { LibrarySheet } from '@/src/components/library-sheet';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { PrimaryButton } from '@/src/components/primary-button';
import {
  ShareRoomLinkBody,
  ShareRoomLinkFooter,
  defaultLinkPalette,
  useSharedRoomLinkController,
} from '@/src/components/room/share-room-link-panel';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { HUB_3D_LINK_SHARE_ENABLED, ROOM_VIDEO_SHARE_ENABLED } from '@/src/config/features';
import { useAuth } from '@/src/providers/auth-provider';
import { ROOM_STORY_FRAME_COUNT, type SnapshotOptions } from '@/src/services/room-snapshot-service';
import { captureShareImage, computeReadingStats, formatReadingStatsSummary, shareToInstagramOrSystem } from '@/src/services/share-room';
import { isLibraryStorageScope, mainLibraryBooks, useLibraryStore } from '@/src/store/library-store';
import { gardenInk, gardenPalettes } from './garden-palette';
import { radii, typography } from '@/src/theme';
import { resolveSceneAmbience, type SceneAmbience } from '@/src/types/ambience';
import { buildAppCommunityShareMessage } from '@/src/utils/deep-links';

const encoder = Platform.OS === 'ios' ? requireOptionalNativeModule<{
  begin(chrome: string): Promise<void>;
  append(room: string, background: number): Promise<void>;
  finish(): Promise<string>;
  cancel(): Promise<void>;
}>('RoomStory') : null;

const StoryPreview = encoder ? requireNativeView<ViewProps & { uri: string }>('RoomStory') : null;

type Props = {
  visible: boolean;
  sceneReady?: boolean;
  onClose: () => void;
  onCaptureSnapshot?: (options?: SnapshotOptions) => Promise<string | null>;
};

type PendingShare = {
  imageUri: string;
  message: string;
  mimeType: 'image/png' | 'video/mp4';
};

type FormatId = 'story-image' | 'story-video' | 'feed' | 'link';

const FORMAT_OPTIONS: readonly { id: FormatId; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'story-image', label: 'Story', icon: 'phone-portrait-outline' },
  { id: 'story-video', label: 'Vídeo', icon: 'videocam-outline' },
  { id: 'feed', label: 'Feed', icon: 'grid-outline' },
  { id: 'link', label: 'Link 3D', icon: 'link-outline' },
];

const switchTiming = { duration: 190, easing: Easing.out(Easing.cubic) };

const THEME_OPTIONS: readonly { id: SceneAmbience; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'day', label: 'Claro', icon: 'sunny-outline' },
  { id: 'sunset', label: 'Ocaso', icon: 'partly-sunny-outline' },
  { id: 'night', label: 'Noturno', icon: 'moon-outline' },
];

function deleteTemporaryFile(uri: string) {
  const file = new File(uri);
  if (file.exists) file.delete();
}

export function ShareRoomModal({ visible, sceneReady = true, onClose, onCaptureSnapshot }: Props) {
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const { user, username } = useAuth();
  const books = useLibraryStore(state => state.books);
  const activeBookId = useLibraryStore(state => state.activeBookId);
  const name = useLibraryStore(state => state.profile.name);
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const roomTheme = resolveSceneAmbience(ambienceMode);
  const { darkTheme: surface, isNight: night } = useAppTheme();

  const [showSummary, setShowSummary] = useState(true);
  const [selectedTheme, setSelectedTheme] = useState<SceneAmbience>();
  const theme = selectedTheme ?? roomTheme;
  const [format, setFormat] = useState<'story' | 'feed'>('story');
  const [medium, setMedium] = useState<'image' | 'video' | 'link'>('image');
  const portraitFiles = useRef(new Set<string>());
  const [snapshots, setSnapshots] = useState<Partial<Record<SceneAmbience, string>>>({});
  const [loadedUris, setLoadedUris] = useState<Record<string, true>>({});
  const [snapshotError, setSnapshotError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [videoUri, setVideoUri] = useState<string>();
  const videoFile = useRef<string | undefined>(undefined);
  const [progress, setProgress] = useState<number>();
  const [sharingLink, setSharingLink] = useState(false);
  const linkRequest = useRef<symbol | null>(null);
  const [exporting, setExporting] = useState(false);
  const busy = exporting || sharingLink;
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const generation = useRef<AbortController | null>(null);
  const pendingShare = useRef<PendingShare | null>(null);
  const pendingLinkShare = useRef<{ message: string; title: string } | null>(null);
  const cardRef = useRef<View>(null);
  const chromeRef = useRef<View>(null);

  const isLinkMode = HUB_3D_LINK_SHARE_ENABLED && medium === 'link';
  const isVideo = ROOM_VIDEO_SHARE_ENABLED && !isLinkMode && format === 'story' && medium === 'video' && Boolean(encoder);
  const formatId: FormatId = isLinkMode ? 'link' : format === 'feed' ? 'feed' : isVideo ? 'story-video' : 'story-image';
  const availableFormats = useMemo(
    () =>
      FORMAT_OPTIONS.filter(option => {
        if (option.id === 'story-video') return ROOM_VIDEO_SHARE_ENABLED && Boolean(StoryPreview);
        if (option.id === 'link') return HUB_3D_LINK_SHARE_ENABLED;
        return true;
      }),
    [],
  );

  const exportHeight = format === 'story' ? 1920 : 1350;
  const cardWidth = Math.min(space.width, space.height * 1080 / exportHeight);
  const cardHeight = cardWidth * exportHeight / 1080;

  const uri = snapshots[theme];
  const hasSnapshot = Boolean(uri);
  const ready = cardWidth > 0 && sceneReady && Boolean(uri && loadedUris[uri] && !snapshotError);

  const palette = gardenPalettes[theme];
  const background = palette.surface;
  const feed = format === 'feed';
  const unit = cardWidth / 100;

  const text = surface.text;
  const muted = surface.textMuted;
  const accent = surface.selectionText;

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(showSummary ? accent : surface.surfaceElevated, switchTiming),
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    backgroundColor: withTiming(showSummary ? surface.surface : muted, switchTiming),
    transform: [{ translateX: withTiming(showSummary ? 20 : 0, switchTiming) }],
  }));

  const linkPalette = useMemo(() => defaultLinkPalette(night, surface), [night, surface]);

  const stats = useMemo(() => computeReadingStats(books, name, activeBookId), [books, name, activeBookId]);
  const metrics = [
    [stats.totalPagesRead.toLocaleString('pt-BR'), stats.totalPagesRead === 1 ? 'página lida' : 'páginas lidas'],
    [stats.completedCount, stats.completedCount === 1 ? 'concluído' : 'concluídos'],
    [stats.totalBooks, 'no acervo'],
  ];
  const roomTitle = name.trim() ? `Quarto de ${name.trim()}` : 'Meu refúgio';

  useEffect(() => {
    if (!visible) return;
    const files = portraitFiles.current;
    return () => {
      files.forEach(deleteTemporaryFile);
      files.clear();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !sceneReady || !onCaptureSnapshot || hasSnapshot) return;

    let active = true;
    void onCaptureSnapshot({ ambience: theme, portrait: true })
      .then(result => {
        if (!active) {
          if (result) deleteTemporaryFile(result);
          return;
        }
        if (result) {
          portraitFiles.current.add(result);
          setSnapshots(prev => ({ ...prev, [theme]: result }));
          setSnapshotError(false);
        } else {
          setSnapshotError(true);
        }
      })
      .catch(() => {
        if (active) setSnapshotError(true);
      });
    return () => { active = false; };
  }, [visible, sceneReady, theme, onCaptureSnapshot, retry, hasSnapshot]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') generation.current?.abort();
    });
    return () => {
      linkRequest.current = null;
      subscription.remove();
      generation.current?.abort();
      if (videoFile.current) deleteTemporaryFile(videoFile.current);
    };
  }, []);

  const discardVideo = () => {
    if (videoFile.current) deleteTemporaryFile(videoFile.current);
    videoFile.current = undefined;
    setVideoUri(undefined);
    setError(false);
  };

  const close = () => {
    linkRequest.current = null;
    setSharingLink(false);
    generation.current?.abort();
    discardVideo();
    setSnapshots({});
    setLoadedUris({});
    setShowSummary(true);
    setSelectedTheme(undefined);
    setSnapshotError(false);
    setRetry(0);
    setFormat('story');
    setMedium('image');
    setCopied(false);
    onClose();
  };

  const linkController = useSharedRoomLinkController(visible && isLinkMode, close);

  const sharePending = async () => {
    const pendingLink = pendingLinkShare.current;
    pendingLinkShare.current = null;
    if (pendingLink) {
      try {
        await Share.share(
          { message: pendingLink.message, title: pendingLink.title },
          { subject: pendingLink.title },
        );
      } catch {
        // Cancelado ou indisponível no dispositivo.
      }
      return;
    }
    const item = pendingShare.current;
    pendingShare.current = null;
    if (!item) return;
    try {
      if (!await shareToInstagramOrSystem(item)) showAlert('Não foi possível compartilhar', 'Tente novamente em instantes.');
    } finally {
      if (item.mimeType === 'video/mp4') deleteTemporaryFile(item.imageUri);
      else releaseCapture(item.imageUri);
    }
  };

  const saveLinkPreview = async (account: string) => {
    const { profile, ready } = useCommunity.getState();
    if (!ready || !supabase || !profile?.visible || profile.id !== account ||
        !isLibraryStorageScope(`user:${account}`) || !sceneReady || !onCaptureSnapshot) return;
    // The local scene can display books omitted from the public collection.
    const library = profile.library_visible ? profile.library_selection : 'hidden';
    if (mainLibraryBooks(books).some(book => library === 'hidden' || (library === 'favorites' && !book.isFavorite))) return;
    const snapshot = await onCaptureSnapshot({ widget: true, ambience: theme });
    if (!snapshot) return;
    let jpeg: string | undefined;
    try {
      const image = await ImageManipulator.manipulate(snapshot).renderAsync();
      jpeg = (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.88 })).uri;
      if (useCommunity.getState().profile?.period !== profile.period) return;
      await supabase.storage.from('room-previews').upload(`${account}/${profile.period}.jpg`, await new File(jpeg).arrayBuffer(), {
        contentType: 'image/jpeg', upsert: true, cacheControl: '0', metadata: { ambience: theme, library },
      });
    } finally {
      deleteTemporaryFile(snapshot);
      if (jpeg) deleteTemporaryFile(jpeg);
    }
  };

  const handleShareRoomLink = async () => {
    if (busy || generating) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    if (!user) {
      showAlert('Conecte sua conta', 'Entre na sua conta para gerar um link do seu cantinho.', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Entrar',
          onPress: () => {
            close();
            router.push('/account');
          },
        },
      ]);
      return;
    }
    const sharePayload = username ? buildAppCommunityShareMessage(username, 'room') : undefined;
    if (!sharePayload) {
      showAlert('Escolha seu @', 'Defina um @ no perfil para compartilhar o link do seu cantinho.', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Definir @',
          onPress: () => {
            close();
            router.push('/edit-profile');
          },
        },
      ]);
      return;
    }
    const request = Symbol();
    linkRequest.current = request;
    setSharingLink(true);
    // A slow upload must not block sharing the existing link.
    await Promise.race([
      saveLinkPreview(user.id).catch(() => undefined),
      new Promise(resolve => setTimeout(resolve, 5000)),
    ]);
    if (request !== linkRequest.current) return;
    setSharingLink(false);
    const account = useCommunity.getState().account;
    if (account && account !== user.id) return;
    if (Platform.OS === 'ios') {
      pendingLinkShare.current = { message: sharePayload.message, title: sharePayload.title };
      close();
      return;
    }
    void Share.share(
      { message: sharePayload.message, title: sharePayload.title },
      { subject: sharePayload.title },
    ).catch(() => undefined);
  };

  const share = async () => {
    if (busy || !ready || !cardRef.current || (isVideo && !videoUri)) return;
    setExporting(true);
    setError(false);
    try {
      const imageUri = isVideo
        ? videoUri!
        : await captureShareImage(() => captureRef(cardRef, {
            format: 'png',
            result: 'tmpfile',
            width: 1080,
            height: exportHeight,
          }));
      pendingShare.current = {
        imageUri,
        message: showSummary ? formatReadingStatsSummary(stats) : 'Meu refúgio no Nookly',
        mimeType: isVideo ? 'video/mp4' : 'image/png',
      };
      if (isVideo) videoFile.current = undefined;
      close();
    } catch {
      setError(true);
    } finally {
      setExporting(false);
    }
  };

  const generate = async () => {
    if (!encoder || !onCaptureSnapshot || !chromeRef.current || !ready || generation.current) return;
    const job = new AbortController();
    generation.current = job;
    setProgress(0);
    setError(false);
    let chrome: string | undefined;
    let started = false;
    const start = Date.now();
    try {
      chrome = await captureShareImage(() => captureRef(chromeRef, { format: 'png', result: 'tmpfile' }));
      if (job.signal.aborted) return;
      await encoder.begin(chrome);
      started = true;
      const rgb = Number.parseInt(background.slice(1), 16);
      let frames = 0;
      await onCaptureSnapshot({
        ambience: theme,
        portrait: true,
        animation: {
          signal: job.signal,
          appendFrame: async (frameUri, frame) => {
            if (job.signal.aborted) return;
            await encoder.append(frameUri, rgb);
            frames++;
            if (!job.signal.aborted && (frame % 4 === 3)) setProgress((frame + 1) / ROOM_STORY_FRAME_COUNT);
          },
        },
      });
      if (job.signal.aborted) return;
      if (frames !== ROOM_STORY_FRAME_COUNT) throw new Error('Cena indisponível.');
      const output = await encoder.finish();
      started = false;
      if (job.signal.aborted) deleteTemporaryFile(output);
      else {
        videoFile.current = output;
        setVideoUri(output);
        if (__DEV__) console.info(`Story do Refúgio gerado em ${Date.now() - start} ms`);
      }
    } catch {
      if (!job.signal.aborted) setError(true);
    } finally {
      if (started) await encoder.cancel().catch(() => undefined);
      if (chrome) releaseCapture(chrome);
      generation.current = null;
      setProgress(undefined);
    }
  };

  const generating = progress !== undefined;
  const action = isVideo && !videoUri ? generate : share;

  const handleCopySummary = () => {
    Clipboard.setString(formatReadingStatsSummary(stats));
    if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
  };

  return (
    <LibrarySheet
      visible={visible}
      fullHeight
      hasForm={isLinkMode}
      title="Compartilhar Refúgio"
      onClose={close}
      onDismiss={() => void sharePending()}
      backgroundColor={surface.surface}
      textColor={text}
      mutedColor={muted}
      header={
        <View style={styles.controlsHeader}>
          <SegmentedTabs
            items={availableFormats}
            selected={formatId}
            isNight={night}
            onSelect={id => {
              if (generating || busy) return;
              discardVideo();
              if (id === 'link') {
                if (!HUB_3D_LINK_SHARE_ENABLED) return;
                setMedium('link');
                return;
              }
              if (id === 'story-video' && !ROOM_VIDEO_SHARE_ENABLED) return;
              setFormat(id === 'feed' ? 'feed' : 'story');
              setMedium(id === 'story-video' ? 'video' : 'image');
            }}
          />
          {!isLinkMode ? (
            <View accessibilityRole="tablist" accessibilityLabel="Iluminação do quarto" style={styles.themeRow}>
              {THEME_OPTIONS.map(option => {
                const selected = option.id === theme;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="tab"
                    accessibilityLabel={`Iluminação ${option.label}`}
                    accessibilityState={{ selected, disabled: generating || busy }}
                    disabled={generating || busy}
                    onPress={() => {
                      if (selected) return;
                      if (Platform.OS === 'ios') void Haptics.selectionAsync();
                      discardVideo();
                      setSnapshotError(false);
                      setSelectedTheme(option.id);
                    }}
                    style={({ pressed }) => [
                      styles.themePill,
                      {
                        backgroundColor: selected ? accent : surface.surfaceElevated,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={option.icon}
                      size={15}
                      color={selected ? surface.surface : muted}
                      accessible={false}
                    />
                    <Text style={[styles.themePillText, { color: selected ? surface.surface : muted }]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      }
      footer={
        isLinkMode ? (
          <View style={styles.footer}>
            <ShareRoomLinkFooter controller={linkController} palette={linkPalette} />
          </View>
        ) : (
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Mostrar resumo de leitura no card"
            accessibilityState={{ checked: showSummary, disabled: generating || busy }}
            disabled={generating || busy}
            onPress={() => {
              discardVideo();
              setShowSummary(value => !value);
            }}
            style={({ pressed }) => [styles.summaryToggle, pressed && styles.pressed]}
          >
            <Text style={{ color: text, fontWeight: '500', flexShrink: 1 }}>Resumo de leitura</Text>
            <Animated.View style={[styles.track, trackStyle]}>
              <Animated.View style={[styles.thumb, thumbStyle]} />
            </Animated.View>
          </Pressable>
          {error ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: surface.danger }]}>
              {isVideo ? 'Não foi possível gerar o vídeo.' : 'Não foi possível preparar o compartilhamento.'}
            </Text>
          ) : null}
          {generating ? (
            <>
              <Text
                accessibilityRole="progressbar"
                accessibilityValue={{ now: Math.round(progress * 100), min: 0, max: 100 }}
                style={[styles.progress, { color: muted }]}
              >
                Preparando vídeo · {Math.round(progress * 100)}%
              </Text>
              <PrimaryButton
                label="Cancelar geração"
                tone="secondary"
                isNight={night}
                onPress={() => generation.current?.abort()}
              />
            </>
          ) : (
            <>
              <PrimaryButton
                label={
                  error
                    ? 'Tentar novamente'
                    : isVideo
                      ? videoUri
                        ? 'Compartilhar vídeo'
                        : 'Gerar vídeo'
                      : 'Compartilhar card'
                }
                isNight={night}
                loading={exporting}
                disabled={!ready || sharingLink}
                onPress={() => void action()}
              />
              {isVideo && error ? (
                <PrimaryButton
                  label="Usar imagem"
                  tone="secondary"
                  isNight={night}
                  onPress={() => { discardVideo(); setMedium('image'); }}
                />
              ) : (
                <View style={styles.secondaryFooterRow}>
                  <PrimaryButton
                    tone="secondary"
                    icon="link-outline"
                    label="Enviar link"
                    accessibilityLabel="Compartilhar link do cantinho"
                    isNight={night}
                    backgroundColor={surface.surfaceElevated}
                    textColor={text}
                    style={styles.secondaryFooterAction}
                    disabled={busy}
                    loading={sharingLink}
                    onPress={handleShareRoomLink}
                  />
                  <PrimaryButton
                    tone="secondary"
                    icon={copied ? 'checkmark' : 'copy-outline'}
                    label={copied ? 'Copiado' : 'Copiar resumo'}
                    accessibilityLabel={copied ? 'Resumo copiado' : 'Copiar resumo de leitura'}
                    isNight={night}
                    backgroundColor={surface.surfaceElevated}
                    textColor={copied ? accent : text}
                    style={styles.secondaryFooterAction}
                    disabled={busy}
                    onPress={handleCopySummary}
                  />
                </View>
              )}
            </>
          )}
        </View>
        )
      }
    >
      {isLinkMode ? (
        <View style={styles.linkContent}>
          <ShareRoomLinkBody controller={linkController} palette={linkPalette} />
        </View>
      ) : (
      <View style={styles.content} onLayout={({ nativeEvent }) => setSpace(nativeEvent.layout)}>
        {cardWidth > 0 && <View style={[styles.preview, { width: cardWidth, height: cardHeight, borderRadius: Math.round(cardWidth * 0.088) }]}>
          <View ref={cardRef} collapsable={false} style={[StyleSheet.absoluteFill, { backgroundColor: background }]}>
            {uri ? (
              <Image
                key={uri}
                accessibilityLabel="Prévia da sala"
                contentFit="cover"
                transition={0}
                onLoad={() => setLoadedUris(prev => (prev[uri] ? prev : { ...prev, [uri]: true }))}
                onError={() => setSnapshotError(true)}
                source={{ uri }}
                style={{
                  position: 'absolute', width: cardWidth, height: cardWidth * 16 / 9,
                  top: (cardHeight - cardWidth * 16 / 9) * (feed && showSummary ? 0.64 : 0.5),
                }}
              />
            ) : null}

            <View ref={chromeRef} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={[styles.signature, {
                top: unit * (feed ? 4 : 18),
                backgroundColor: background + 'ED',
                paddingHorizontal: unit * 4,
                paddingVertical: unit * 1.4,
                gap: unit * 3,
              }]}>
                {showSummary && (
                  <Text allowFontScaling={false} numberOfLines={1} style={[styles.title, { fontSize: unit * (feed ? 4.7 : 5.6) }]}>
                    {roomTitle}
                  </Text>
                )}
                <NooklyWatermark color={palette.accent} size={unit * 4.6} opacity={1} />
              </View>
              {showSummary && (
                <View style={[styles.summary, {
                  bottom: unit * (feed ? 3 : 18),
                  borderRadius: unit * 5,
                  backgroundColor: background + 'F5',
                  borderColor: palette.line,
                  paddingVertical: unit * (feed ? 2 : 3.6),
                }]}>
                  <View style={styles.metrics}>
                    {metrics.map(([value, label], index) => (
                      <View key={label} style={[styles.metric, index > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: palette.line }]}>
                        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit
                          style={{ fontFamily: typography.editorial, color: palette.accent, fontSize: unit * (feed ? 5.3 : 6.5) }}>
                          {value}
                        </Text>
                        <Text allowFontScaling={false} numberOfLines={1} style={{ color: gardenInk.text, fontSize: unit * 3.1 }}>
                          {label}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {stats.activeBook && (
                    <View style={[styles.reading, {
                      borderColor: palette.line, marginTop: unit * (feed ? 1.5 : 3),
                      paddingTop: unit * (feed ? 1.5 : 3), gap: unit * 2,
                    }]}>
                      <Ionicons name="book-outline" size={unit * 4} color={palette.accent} />
                      <Text allowFontScaling={false} numberOfLines={1} style={{ flex: 1, color: gardenInk.text, fontSize: unit * 3.5 }}>
                        {stats.activeBook.title}
                      </Text>
                      <Text allowFontScaling={false} style={{ color: palette.accent, fontSize: unit * 3.5, fontWeight: '600' }}>
                        {stats.activeBookProgress}%
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {!ready && (snapshotError ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSnapshotError(false);
                  setSnapshots(prev => {
                    const next = { ...prev };
                    delete next[theme];
                    return next;
                  });
                  setRetry(value => value + 1);
                }}
                style={[StyleSheet.absoluteFill, styles.loading]}
              >
                <Ionicons name="refresh-outline" size={22} color={palette.accent} />
                <Text style={[styles.retryLabel, { color: gardenInk.text }]}>Tentar carregar a sala</Text>
              </Pressable>
            ) : (
              <ActivityIndicator
                style={[StyleSheet.absoluteFill, styles.loading]}
                color={palette.accent}
              />
            ))}
          </View>

          {isVideo && videoUri && StoryPreview ? (
            <StoryPreview uri={videoUri} style={StyleSheet.absoluteFill} accessibilityLabel="Prévia animada da sala" />
          ) : null}
        </View>}
      </View>
      )}
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  controlsHeader: {
    gap: 12,
    paddingTop: 4,
    paddingBottom: 14,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themePill: {
    flex: 1,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.full,
  },
  themePillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkContent: {
    flex: 1,
    width: '100%',
  },
  preview: {
    alignSelf: 'center',
    borderRadius: radii.large,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  retryLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  signature: {
    position: 'absolute', alignSelf: 'center', maxWidth: '90%',
    flexDirection: 'row', alignItems: 'center', borderRadius: radii.full,
  },
  title: { flexShrink: 1, color: gardenInk.text, fontFamily: typography.editorial },
  summary: {
    position: 'absolute', left: '5%', right: '5%',
    borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: '3%',
  },
  metrics: { flexDirection: 'row' },
  metric: { flex: 1, alignItems: 'center' },
  reading: {
    flexDirection: 'row', alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: '3%',
  },
  summaryToggle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48,
  },
  track: { width: 48, height: 28, padding: 3, borderRadius: radii.full },
  thumb: { width: 22, height: 22, borderRadius: radii.full },
  footer: {
    paddingTop: 6,
    gap: 8,
  },
  errorText: {
    textAlign: 'center',
    fontSize: 13,
  },
  progress: {
    textAlign: 'center',
    fontSize: 13,
  },
  secondaryFooterRow: { flexDirection: 'row', gap: 10 },
  secondaryFooterAction: { flex: 1, paddingHorizontal: 4 },
  pressed: {
    opacity: 0.75,
  },
});
