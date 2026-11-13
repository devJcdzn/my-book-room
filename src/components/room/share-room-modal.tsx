import Ionicons from '@expo/vector-icons/Ionicons';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Clipboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type ViewProps } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { ROOM_STORY_FRAME_COUNT, type SnapshotOptions } from '@/src/services/room-snapshot-service';
import { computeReadingStats, formatReadingStatsSummary, shareToInstagramOrSystem } from '@/src/services/share-room';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, nooklyWordmark, radii } from '@/src/theme';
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

const formats = [
  { id: 'story-image', label: 'Stories em imagem', icon: 'phone-portrait-outline' },
  { id: 'story-video', label: 'Stories em vídeo', icon: 'videocam-outline' },
  { id: 'feed', label: 'Feed', icon: 'grid-outline' },
] as const;
const themes = [
  { id: 'day', label: 'Claro', icon: 'sunny-outline' },
  { id: 'sunset', label: 'Ocaso', icon: 'partly-sunny-outline' },
  { id: 'night', label: 'Noturno', icon: 'moon-outline' },
] as const;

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
  const [medium, setMedium] = useState<'image' | 'video'>('image');
  const [snapshot, setSnapshot] = useState<{ theme: SceneAmbience; uri: string }>();
  const [loadedUri, setLoadedUri] = useState<string>();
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
  const isVideo = format === 'story' && medium === 'video' && Boolean(encoder);
  const formatId = format === 'feed' ? 'feed' : isVideo ? 'story-video' : 'story-image';
  const exportHeight = format === 'story' ? 1920 : 1350;
  const cardWidth = Math.min(324, width - 44, height * 0.58 * 1080 / exportHeight);
  const uri = snapshot?.theme === theme ? snapshot.uri : undefined;
  const ready = sceneReady && Boolean(uri && loadedUri === uri && !snapshotError);
  const cardNight = theme === 'night';
  const background = cardNight ? darkTheme.bg : theme === 'sunset' ? colors.sunsetBackdrop : colors.softFill;
  const text = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const stats = computeReadingStats(books, name, activeBookId);

  useEffect(() => {
    if (!visible || !sceneReady || !onCaptureSnapshot) return;
    let active = true;
    void onCaptureSnapshot({ ambience: theme, fresh: true })
      .then(result => {
        if (!active) return;
        if (result) setSnapshot({ theme, uri: result });
        else setSnapshotError(true);
      })
      .catch(() => { if (active) setSnapshotError(true); });
    return () => { active = false; };
  }, [visible, sceneReady, theme, onCaptureSnapshot, retry]);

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
    setSnapshot(undefined);
    setSelectedTheme(undefined);
    setSnapshotError(false);
    setRetry(0);
    setFormat('story');
    setMedium('image');
    setCopied(false);
    onClose();
  };

  const sharePending = async () => {
    const item = pendingShare.current;
    pendingShare.current = null;
    if (!item) return;
    try {
      await shareToInstagramOrSystem(item);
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
      const imageUri = isVideo ? videoUri! : await captureRef(cardRef, {
        format: 'png', result: 'tmpfile', width: 1080, height: exportHeight,
      });
      pendingShare.current = { imageUri, message: formatReadingStatsSummary(stats), mimeType: isVideo ? 'video/mp4' : 'image/png' };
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
      chrome = await captureRef(chromeRef, { format: 'png', result: 'tmpfile' });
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
  const switchGroup = (
    label: string,
    options: readonly { id: string; label: string; icon: keyof typeof Ionicons.glyphMap }[],
    value: string,
    onSelect: (id: string) => void,
  ) => (
    <View accessibilityRole="tablist" accessibilityLabel={label}
      style={[styles.switchGroup, {
        backgroundColor: night ? darkTheme.surfaceElevated : colors.softFill,
      }]}>
      {options.map(option => {
        const selected = option.id === value;
        return (
          <Pressable key={option.id} accessibilityRole="tab" accessibilityLabel={option.label} hitSlop={3}
            accessibilityState={{ selected, disabled: generating || busy }} disabled={generating || busy}
            onPress={() => {
              if (!selected) {
                discardVideo();
                onSelect(option.id);
              }
            }}
            style={({ pressed }) => [
              styles.segment,
              selected && { backgroundColor: night ? darkTheme.selection : colors.sageSoft },
              pressed && styles.pressed,
            ]}>
            <Ionicons name={option.icon} size={17}
              color={selected ? (night ? darkTheme.selectionText : colors.sageDark) : muted} />
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <LibrarySheet visible={visible} height={height * 0.86} title="Compartilhar Refúgio"
      onClose={close} onDismiss={() => void sharePending()}
      backgroundColor={night ? darkTheme.surface : colors.paper} textColor={text} mutedColor={muted}
      header={
        <View style={styles.controlRow}>
          {switchGroup('Formato', formats.filter(option => option.id !== 'story-video' || StoryPreview), formatId, id => {
            setFormat(id === 'feed' ? 'feed' : 'story');
            setMedium(id === 'story-video' ? 'video' : 'image');
          })}
          {switchGroup('Iluminação', themes, theme, id => {
            setSnapshotError(false);
            setSelectedTheme(id as SceneAmbience);
          })}
        </View>
      }
      footer={
        <View style={styles.footer}>
          {error && <Text accessibilityRole="alert" style={{ color: night ? darkTheme.danger : colors.danger }}>
            {isVideo ? 'Não foi possível gerar o vídeo.' : 'Não foi possível preparar o compartilhamento.'}
          </Text>}
          {generating ? (
            <>
              <Text accessibilityRole="progressbar" accessibilityValue={{ now: Math.round(progress * 100), min: 0, max: 100 }}
                style={[styles.progress, { color: muted }]}>Preparando vídeo · {Math.round(progress * 100)}%</Text>
              <PrimaryButton label="Cancelar geração" tone="secondary" isNight={night} onPress={() => generation.current?.abort()} />
            </>
          ) : (
            <>
              <PrimaryButton label={error ? 'Tentar novamente' : isVideo ? videoUri ? 'Compartilhar vídeo' : 'Gerar vídeo' : 'Salvar card'}
                isNight={night} loading={busy} disabled={!ready} onPress={() => void action()} />
              {isVideo && error ? (
                <PrimaryButton label="Usar imagem" tone="secondary" isNight={night} onPress={() => { discardVideo(); setMedium('image'); }} />
              ) : !isVideo ? (
                <PrimaryButton label="Compartilhar no Instagram" tone="secondary" isNight={night}
                  disabled={busy || !ready} onPress={() => void share()} />
              ) : null}
            </>
          )}
        </View>
      }>
      <View style={styles.content}>
        <View style={[styles.preview, { width: cardWidth }]}>
          <View ref={cardRef} collapsable={false} style={[styles.card, {
            width: cardWidth, height: cardWidth * exportHeight / 1080, backgroundColor: background,
          }]}>
            {uri && <Image key={uri} accessibilityLabel="Prévia da sala" contentFit="contain" transition={0}
              onLoad={() => setLoadedUri(uri)} onError={() => setSnapshotError(true)}
              source={{ uri }} style={styles.room} />}
            <View ref={chromeRef} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={[styles.stats, { backgroundColor: cardNight ? darkTheme.surfaceElevated : colors.paper }]}>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: cardNight ? darkTheme.text : colors.ink, fontSize: cardWidth * 0.042 }}>
                  <Text style={styles.number}>{stats.totalPagesRead.toLocaleString('pt-BR')}</Text>
                  {stats.totalPagesRead === 1 ? ' página' : ' páginas'} · <Text style={styles.number}>{stats.completedCount}</Text>
                  {stats.completedCount === 1 ? ' livro' : ' livros'}
                </Text>
              </View>
              <View style={styles.signature}>
                <Text allowFontScaling={false} numberOfLines={1} style={{ flex: 1, color: cardNight ? darkTheme.text : colors.ink, fontSize: cardWidth * 0.042 }}>
                  {name.trim() ? `Quarto de ${name.trim()}` : 'Meu quarto'}
                </Text>
                <Text allowFontScaling={false} style={{ color: cardNight ? darkTheme.text : colors.ink, fontSize: cardWidth * 0.048, fontWeight: nooklyWordmark.fontWeight, letterSpacing: cardWidth * 0.048 * nooklyWordmark.tracking }}>nookly</Text>
              </View>
            </View>
            {!ready && (snapshotError ? (
              <Pressable accessibilityRole="button" onPress={() => { setSnapshotError(false); setLoadedUri(undefined); setSnapshot(undefined); setRetry(value => value + 1); }}
                style={[StyleSheet.absoluteFill, styles.loading]}>
                <Text style={{ color: cardNight ? darkTheme.text : colors.ink }}>Tentar carregar a sala</Text>
              </Pressable>
            ) : <ActivityIndicator style={[StyleSheet.absoluteFill, styles.loading]} color={cardNight ? darkTheme.selectionText : colors.sageDark} />)}
          </View>
          {isVideo && videoUri && StoryPreview && (
            <StoryPreview uri={videoUri} style={StyleSheet.absoluteFill} accessibilityLabel="Prévia animada da sala" />
          )}
        </View>
        <Pressable accessibilityRole="button" disabled={generating || busy}
          onPress={() => {
            Clipboard.setString(formatReadingStatsSummary(stats));
            setCopied(true);
          }} style={styles.copy}>
          <Text style={{ color: muted }}>{copied ? 'Resumo copiado' : 'Copiar resumo de leitura'}</Text>
        </Pressable>
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14 },
  footer: { paddingTop: 8, gap: 8 },
  copy: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  progress: { textAlign: 'center' },
  preview: { alignSelf: 'center', borderRadius: radii.large, overflow: 'hidden' },
  card: { justifyContent: 'center' },
  room: { width: '100%', aspectRatio: 1 },
  loading: { alignItems: 'center', justifyContent: 'center' },
  stats: { position: 'absolute', top: '8%', alignSelf: 'center', maxWidth: '86%', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 18 },
  number: { fontWeight: '600' },
  controlRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingTop: 12, paddingBottom: 20 },
  switchGroup: { flexDirection: 'row', padding: 3, borderRadius: 999 },
  segment: { width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  signature: { position: 'absolute', left: '7%', right: '7%', bottom: '6%', flexDirection: 'row', alignItems: 'center', gap: 8 },
});
