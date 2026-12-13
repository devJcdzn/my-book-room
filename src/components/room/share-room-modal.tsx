import Ionicons from '@expo/vector-icons/Ionicons';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Clipboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ViewProps,
} from 'react-native';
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
import { ROOM_STORY_FRAME_COUNT, type SnapshotOptions } from '@/src/services/room-snapshot-service';
import { captureShareImage, computeReadingStats, formatReadingStatsSummary, shareToInstagramOrSystem } from '@/src/services/share-room';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, radii, typography } from '@/src/theme';
import { isSunsetAmbience, resolveAmbience, type SceneAmbience } from '@/src/types/ambience';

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

const THEME_OPTIONS: readonly { id: SceneAmbience; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'day', label: 'Claro', icon: 'sunny-outline' },
  { id: 'sunset', label: 'Ocaso', icon: 'partly-sunny-outline' },
  { id: 'night', label: 'Noturno', icon: 'moon-outline' },
];

function deleteVideo(uri: string) {
  const file = new File(uri);
  if (file.exists) file.delete();
}

export function ShareRoomModal({ visible, sceneReady = true, onClose, onCaptureSnapshot }: Props) {
  const { width, height } = useWindowDimensions();
  const books = useLibraryStore(state => state.books);
  const activeBookId = useLibraryStore(state => state.activeBookId);
  const name = useLibraryStore(state => state.profile.name);
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const roomTheme = isSunsetAmbience(ambienceMode) ? 'sunset' : resolveAmbience(ambienceMode);
  const night = roomTheme === 'night';

  const [selectedTheme, setSelectedTheme] = useState<SceneAmbience>();
  const theme = selectedTheme ?? roomTheme;
  const [format, setFormat] = useState<'story' | 'feed'>('story');
  const [medium, setMedium] = useState<'image' | 'video' | 'link'>('image');
  const [snapshots, setSnapshots] = useState<Partial<Record<SceneAmbience, string>>>({});
  const [loadedUris, setLoadedUris] = useState<Record<string, true>>({});
  const [snapshotError, setSnapshotError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [videoUri, setVideoUri] = useState<string>();
  const videoFile = useRef<string | undefined>(undefined);
  const [progress, setProgress] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const generation = useRef<AbortController | null>(null);
  const pendingShare = useRef<PendingShare | null>(null);
  const cardRef = useRef<View>(null);
  const chromeRef = useRef<View>(null);

  const isLinkMode = medium === 'link';
  const isVideo = !isLinkMode && format === 'story' && medium === 'video' && Boolean(encoder);
  const formatId: FormatId = isLinkMode ? 'link' : format === 'feed' ? 'feed' : isVideo ? 'story-video' : 'story-image';
  const availableFormats = useMemo(
    () => FORMAT_OPTIONS.filter(option => option.id !== 'story-video' || StoryPreview),
    [],
  );

  const exportHeight = format === 'story' ? 1920 : 1350;
  const sheetHeight = Math.round(height * 0.88);
  const maxPreviewHeight = Math.max(220, sheetHeight - 340);
  const cardWidth = Math.min(316, width - 48, maxPreviewHeight * 1080 / exportHeight);
  const cardHeight = cardWidth * exportHeight / 1080;

  const uri = snapshots[theme];
  const hasSnapshot = Boolean(uri);
  const ready = sceneReady && Boolean(uri && loadedUris[uri] && !snapshotError);

  const cardNight = theme === 'night';
  const cardSunset = theme === 'sunset';
  const background = cardNight ? darkTheme.bg : cardSunset ? colors.sunsetBackdrop : colors.cream;
  const cardSurface = cardNight ? darkTheme.surface : colors.paper;
  const cardText = cardNight ? darkTheme.text : colors.ink;
  const cardMuted = cardNight ? darkTheme.textMuted : cardSunset ? colors.inkSoft : colors.muted;
  const cardAccent = cardNight ? darkTheme.selectionText : cardSunset ? colors.ink : colors.sageDark;
  const cardBorder = cardNight ? darkTheme.borderSubtle : 'rgba(50, 37, 31, 0.08)';

  const text = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const selection = night ? darkTheme.selection : colors.sageSoft;
  const linkPalette = useMemo(() => defaultLinkPalette(night), [night]);

  const stats = computeReadingStats(books, name, activeBookId);
  const roomTitle = name.trim() ? `Quarto de ${name.trim()}` : 'Meu refúgio';

  useEffect(() => {
    if (!visible || !sceneReady || !onCaptureSnapshot || hasSnapshot) return;

    let active = true;
    void onCaptureSnapshot({ ambience: theme, fresh: true })
      .then(result => {
        if (!active) return;
        if (result) {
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
      subscription.remove();
      generation.current?.abort();
      if (videoFile.current) deleteVideo(videoFile.current);
    };
  }, []);

  const discardVideo = () => {
    if (videoFile.current) deleteVideo(videoFile.current);
    videoFile.current = undefined;
    setVideoUri(undefined);
    setError(false);
  };

  const close = () => {
    generation.current?.abort();
    discardVideo();
    setSnapshots({});
    setLoadedUris({});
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
    const item = pendingShare.current;
    pendingShare.current = null;
    if (!item) return;
    try {
      if (!await shareToInstagramOrSystem(item)) showAlert('Não foi possível compartilhar', 'Tente novamente em instantes.');
    } finally {
      if (item.mimeType === 'video/mp4') deleteVideo(item.imageUri);
      else releaseCapture(item.imageUri);
    }
  };

  const share = async () => {
    if (busy || !ready || !cardRef.current || (isVideo && !videoUri)) return;
    setBusy(true);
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
        message: formatReadingStatsSummary(stats),
        mimeType: isVideo ? 'video/mp4' : 'image/png',
      };
      if (isVideo) videoFile.current = undefined;
      close();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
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
      if (job.signal.aborted) deleteVideo(output);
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
      height={sheetHeight}
      title="Compartilhar Refúgio"
      onClose={close}
      onDismiss={() => void sharePending()}
      backgroundColor={night ? darkTheme.surface : colors.paper}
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
                setMedium('link');
                return;
              }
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
                        backgroundColor: selected
                          ? selection
                          : night
                            ? darkTheme.surfaceElevated
                            : colors.softFill,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={option.icon}
                      size={15}
                      color={selected ? accent : muted}
                      accessible={false}
                    />
                    <Text style={[styles.themePillText, { color: selected ? accent : muted }]}>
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
          {error ? (
            <Text accessibilityRole="alert" style={[styles.errorText, { color: night ? darkTheme.danger : colors.danger }]}>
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
                loading={busy}
                disabled={!ready}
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
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={handleCopySummary}
                  style={({ pressed }) => [styles.copyAction, pressed && styles.pressed]}
                >
                  <Ionicons
                    name={copied ? 'checkmark' : 'copy-outline'}
                    size={15}
                    color={copied ? accent : muted}
                    accessible={false}
                  />
                  <Text style={[styles.copyLabel, { color: copied ? accent : muted }]}>
                    {copied ? 'Resumo copiado' : 'Copiar resumo de leitura'}
                  </Text>
                </Pressable>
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
      <View style={styles.content}>
        <View style={[styles.preview, { width: cardWidth, height: cardHeight, borderRadius: Math.round(cardWidth * 0.088) }]}>
          <View
            ref={cardRef}
            collapsable={false}
            style={{
              width: cardWidth,
              height: cardHeight,
              backgroundColor: 'transparent',
            }}
          >
            <View
              style={[
                styles.card,
                {
                  width: cardWidth,
                  height: cardHeight,
                  backgroundColor: background,
                  borderRadius: Math.round(cardWidth * 0.088),
                  borderColor: cardBorder,
                },
              ]}
            >
            {uri ? (
              <Image
                key={uri}
                accessibilityLabel="Prévia da sala"
                contentFit="contain"
                transition={0}
                onLoad={() => setLoadedUris(prev => (prev[uri] ? prev : { ...prev, [uri]: true }))}
                onError={() => setSnapshotError(true)}
                source={{ uri }}
                style={styles.room}
              />
            ) : null}

            <View ref={chromeRef} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
              {format === 'story' ? (
                <>
                  {/* Story Top Editorial Header */}
                  <View style={[styles.storyHeader, { top: cardHeight * 0.055 }]}>
                    <Text
                      allowFontScaling={false}
                      style={[
                        styles.storyEyebrow,
                        { color: cardAccent, fontSize: cardWidth * 0.032 },
                      ]}
                    >
                      MEU REFÚGIO
                    </Text>
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      style={[
                        styles.storyTitle,
                        {
                          color: cardText,
                          fontSize: cardWidth * 0.076,
                          lineHeight: cardWidth * 0.092,
                        },
                      ]}
                    >
                      {roomTitle}
                    </Text>
                  </View>

                  {/* Story Bottom Stats Card + Wordmark */}
                  <View style={[styles.storyBottom, { bottom: cardHeight * 0.045, paddingHorizontal: cardWidth * 0.065 }]}>
                    <View
                      style={[
                        styles.storyStatsCard,
                        {
                          backgroundColor: cardSurface,
                          borderColor: cardBorder,
                          borderRadius: cardWidth * 0.055,
                          paddingVertical: cardWidth * 0.038,
                          paddingHorizontal: cardWidth * 0.042,
                          gap: cardWidth * 0.028,
                        },
                      ]}
                    >
                      <View style={styles.storyMetricsRow}>
                        <View style={styles.storyMetricItem}>
                          <Text
                            allowFontScaling={false}
                            numberOfLines={1}
                            style={[
                              styles.storyMetricValue,
                              { color: cardText, fontSize: cardWidth * 0.056, lineHeight: cardWidth * 0.066 },
                            ]}
                          >
                            {stats.totalPagesRead.toLocaleString('pt-BR')}
                          </Text>
                          <Text
                            allowFontScaling={false}
                            numberOfLines={1}
                            style={[styles.storyMetricLabel, { color: cardMuted, fontSize: cardWidth * 0.03 }]}
                          >
                            {stats.totalPagesRead === 1 ? 'página lida' : 'páginas lidas'}
                          </Text>
                        </View>

                        <View style={[styles.storyMetricDivider, { backgroundColor: cardBorder }]} />

                        <View style={styles.storyMetricItem}>
                          <Text
                            allowFontScaling={false}
                            numberOfLines={1}
                            style={[
                              styles.storyMetricValue,
                              { color: cardText, fontSize: cardWidth * 0.056, lineHeight: cardWidth * 0.066 },
                            ]}
                          >
                            {stats.completedCount}
                          </Text>
                          <Text
                            allowFontScaling={false}
                            numberOfLines={1}
                            style={[styles.storyMetricLabel, { color: cardMuted, fontSize: cardWidth * 0.03 }]}
                          >
                            {stats.completedCount === 1 ? 'concluído' : 'concluídos'}
                          </Text>
                        </View>

                        <View style={[styles.storyMetricDivider, { backgroundColor: cardBorder }]} />

                        <View style={styles.storyMetricItem}>
                          <Text
                            allowFontScaling={false}
                            numberOfLines={1}
                            style={[
                              styles.storyMetricValue,
                              { color: cardText, fontSize: cardWidth * 0.056, lineHeight: cardWidth * 0.066 },
                            ]}
                          >
                            {stats.totalBooks}
                          </Text>
                          <Text
                            allowFontScaling={false}
                            numberOfLines={1}
                            style={[styles.storyMetricLabel, { color: cardMuted, fontSize: cardWidth * 0.03 }]}
                          >
                            no acervo
                          </Text>
                        </View>
                      </View>

                      {stats.activeBook ? (
                        <View style={[styles.storyActiveBookRow, { borderTopColor: cardBorder, paddingTop: cardWidth * 0.025 }]}>
                          <Ionicons name="book-outline" size={cardWidth * 0.034} color={cardAccent} />
                          <Text
                            allowFontScaling={false}
                            numberOfLines={1}
                            style={[styles.storyActiveBookText, { color: cardMuted, fontSize: cardWidth * 0.031 }]}
                          >
                            Lendo: <Text style={{ color: cardText, fontWeight: '600' }}>{stats.activeBook.title}</Text>
                            {stats.activeBookProgress > 0 ? ` · ${stats.activeBookProgress}%` : ''}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <NooklyWatermark
                      color={cardText}
                      size={Math.max(12, Math.round(cardWidth * 0.048))}
                      opacity={0.86}
                    />
                  </View>
                </>
              ) : (
                <>
                  {/* Feed (4:5) Compact Top Bar */}
                  <View style={[styles.feedTopBar, { top: cardHeight * 0.04, paddingHorizontal: cardWidth * 0.065 }]}>
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      style={[
                        styles.feedTitle,
                        { color: cardText, fontSize: cardWidth * 0.056, lineHeight: cardWidth * 0.066 },
                      ]}
                    >
                      {roomTitle}
                    </Text>
                    <NooklyWatermark
                      color={cardText}
                      size={Math.max(12, Math.round(cardWidth * 0.045))}
                      opacity={0.86}
                    />
                  </View>

                  {/* Feed (4:5) Compact Bottom Stats Pill */}
                  <View
                    style={[
                      styles.feedStatsPill,
                      {
                        bottom: cardHeight * 0.042,
                        backgroundColor: cardSurface,
                        borderColor: cardBorder,
                        paddingHorizontal: cardWidth * 0.045,
                        paddingVertical: cardWidth * 0.024,
                      },
                    ]}
                  >
                    <Text allowFontScaling={false} numberOfLines={1} style={{ color: cardMuted, fontSize: cardWidth * 0.034 }}>
                      <Text style={{ color: cardText, fontWeight: '700' }}>{stats.totalPagesRead.toLocaleString('pt-BR')}</Text>
                      {stats.totalPagesRead === 1 ? ' página' : ' páginas'} ·{' '}
                      <Text style={{ color: cardText, fontWeight: '700' }}>{stats.completedCount}</Text>
                      {stats.completedCount === 1 ? ' concluído' : ' concluídos'} ·{' '}
                      <Text style={{ color: cardText, fontWeight: '700' }}>{stats.totalBooks}</Text>
                      {' no acervo'}
                    </Text>
                  </View>
                </>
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
                <Ionicons name="refresh-outline" size={22} color={cardAccent} />
                <Text style={[styles.retryLabel, { color: cardText }]}>Tentar carregar a sala</Text>
              </Pressable>
            ) : (
              <ActivityIndicator
                style={[StyleSheet.absoluteFill, styles.loading]}
                color={cardNight ? darkTheme.selectionText : colors.sageDark}
              />
            ))}
            </View>
          </View>

          {isVideo && videoUri && StoryPreview ? (
            <StoryPreview uri={videoUri} style={StyleSheet.absoluteFill} accessibilityLabel="Prévia animada da sala" />
          ) : null}
        </View>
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
  card: {
    justifyContent: 'center',
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  room: {
    width: '100%',
    aspectRatio: 1,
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
  storyHeader: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 2,
  },
  storyEyebrow: {
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  storyTitle: {
    fontFamily: typography.editorial,
    textAlign: 'center',
  },
  storyBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    gap: 10,
  },
  storyStatsCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  storyMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  storyMetricItem: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  storyMetricValue: {
    fontFamily: typography.editorial,
    fontVariant: ['tabular-nums'],
  },
  storyMetricLabel: {
    fontWeight: '500',
  },
  storyMetricDivider: {
    width: StyleSheet.hairlineWidth,
    height: '72%',
  },
  storyActiveBookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  storyActiveBookText: {
    flexShrink: 1,
  },
  feedTopBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  feedTitle: {
    flex: 1,
    fontFamily: typography.editorial,
  },
  feedStatsPill: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '90%',
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  footer: {
    paddingTop: 10,
    gap: 6,
  },
  errorText: {
    textAlign: 'center',
    fontSize: 13,
  },
  progress: {
    textAlign: 'center',
    fontSize: 13,
  },
  copyAction: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  copyLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
