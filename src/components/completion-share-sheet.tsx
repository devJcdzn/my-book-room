import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { RatingStars } from '@/src/components/book-rating';
import { LibrarySheet } from '@/src/components/library-sheet';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import type { Book, BookCompletion } from '@/src/types/book';
import { displayReadingDate } from '@/src/utils/reading-days';

const cardWidth = 320;
const cardHeight = cardWidth * 16 / 9;

export function CompletionShareSheet({ book, completion, isNight, onClose }: {
  book: Book;
  completion: Pick<BookCompletion, 'rating' | 'notes'> & { date?: string };
  isNight: boolean;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const sheetHeight = Math.round(height * 0.88);
  const scale = Math.min(1, (width - 46) / cardWidth, Math.max(180, sheetHeight - 232) / cardHeight);
  const card = useRef<View>(null);
  const exporting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const coverUri = useBookCoverUri(book);
  const [coverState, setCoverState] = useState<{ uri: string; failed: boolean }>();
  const [tone, setTone] = useState<'light' | 'dark'>(isNight ? 'dark' : 'light');
  const dark = tone === 'dark';
  const text = dark ? darkTheme.text : colors.ink;
  const muted = dark ? darkTheme.textMuted : colors.muted;
  const accent = dark ? darkTheme.selectionText : colors.sageDark;
  const sheetText = isNight ? darkTheme.text : colors.ink;
  const actionText = isNight ? darkTheme.actionText : colors.paper;
  const coverReady = !coverUri || coverState?.uri === coverUri;

  const share = async () => {
    if (!card.current || !coverReady || exporting.current) return;
    exporting.current = true;
    setBusy(true);
    setError('');
    let uri: string | undefined;
    try {
      if (!await Sharing.isAvailableAsync()) {
        setError('O compartilhamento de imagens está indisponível neste aparelho.');
        return;
      }
      uri = await captureRef(card, { format: 'png', result: 'tmpfile', width: 1080, height: 1920 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Compartilhar conclusão' });
    } catch {
      setError('Não foi possível compartilhar a imagem. Tente novamente.');
    } finally {
      if (uri) releaseCapture(uri);
      exporting.current = false;
      setBusy(false);
    }
  };

  return (
    <LibrarySheet visible height={sheetHeight} title="Compartilhar" onClose={onClose}
      backgroundColor={isNight ? darkTheme.surface : colors.paper} textColor={sheetText}
      mutedColor={isNight ? darkTheme.textMuted : colors.muted}
      footer={(
        <View style={styles.shareFooter}>
          {error ? <Text accessibilityRole="alert" style={{ color: isNight ? darkTheme.danger : colors.danger }}>{error}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy || !coverReady }} disabled={busy || !coverReady}
            onPress={() => void share()} style={({ pressed }) => [
              controls.button, styles.action, { backgroundColor: isNight ? darkTheme.primary : colors.ink },
              (busy || !coverReady) && controls.buttonDisabled, pressed && controls.buttonPressed,
            ]}>
            {busy ? <ActivityIndicator color={actionText} /> : <Ionicons name="share-outline" size={19} color={actionText} />}
            <Text style={[controls.buttonText, { color: actionText }]}>{!coverReady ? 'Carregando capa…' : 'Compartilhar'}</Text>
          </Pressable>
        </View>
      )}>
      <View style={styles.content}>
        <SegmentedTabs items={[{ id: 'light', label: 'Claro', icon: 'sunny-outline' }, { id: 'dark', label: 'Escuro', icon: 'moon-outline' }]}
          isNight={isNight} selected={tone} onSelect={setTone} />
        <View style={[styles.preview, { height: cardHeight * scale }]}>
          <View style={[styles.scaledCard, { transform: [{ scale }] }]}>
            <View ref={card} collapsable={false} style={[styles.card, { width: cardWidth, backgroundColor: dark ? darkTheme.bg : colors.cream }]}>
              <Text allowFontScaling={false} style={[styles.eyeline, { color: accent }]}>Leitura concluída</Text>
              <View style={styles.artwork}>
                <View style={[styles.halo, { backgroundColor: dark ? darkTheme.selection : colors.sageSoft }]} />
                <View style={[styles.frame, { backgroundColor: dark ? darkTheme.surfaceElevated : colors.paper }]}>
                  <View style={[styles.cover, { backgroundColor: book.coverColor }]}>
                    {coverUri && !(coverState?.uri === coverUri && coverState.failed) ? (
                      <Image key={coverUri} source={coverUri} contentFit="cover" transition={0} style={StyleSheet.absoluteFill}
                        onDisplay={() => setCoverState({ uri: coverUri, failed: false })} onError={() => setCoverState({ uri: coverUri, failed: true })} />
                    ) : <Text allowFontScaling={false} numberOfLines={4} style={styles.fallback}>{book.title}</Text>}
                  </View>
                </View>
              </View>
              <Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit style={[styles.title, { color: text }]}>{book.title}</Text>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: muted, fontSize: 13 }}>{book.author}</Text>
              <View style={styles.metadata}>
                {completion.rating ? <RatingStars rating={completion.rating} color={accent} /> : null}
                <Text allowFontScaling={false} style={{ color: muted, fontSize: 12 }}>{completion.date ? displayReadingDate(completion.date) : null}</Text>
              </View>
              {completion.notes?.trim() ? (
                <View style={[styles.review, { backgroundColor: dark ? darkTheme.surface : colors.paper }]}>
                  <Text allowFontScaling={false} numberOfLines={5} style={[styles.reviewText, { color: text }]}>{completion.notes.trim()}</Text>
                </View>
              ) : null}
              <NooklyWatermark
                color={text}
                mutedColor={muted}
                size={16}
                showDomain
                style={[styles.footer, { borderTopColor: dark ? darkTheme.border : colors.line }]}
              />
            </View>
          </View>
        </View>
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14 },
  preview: { overflow: 'hidden' },
  scaledCard: { position: 'absolute', left: '50%', marginLeft: -cardWidth / 2, transformOrigin: 'center top' },
  shareFooter: { paddingTop: 8, gap: 6 },
  card: { aspectRatio: 9 / 16, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12, alignItems: 'center', gap: 5 },
  eyeline: { fontFamily: typography.editorial, fontSize: 20 },
  artwork: { flex: 1, width: '100%', minHeight: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  halo: { position: 'absolute', width: 160, height: 160, borderRadius: 80 },
  frame: { height: '92%', aspectRatio: 0.71, padding: 5, borderRadius: radii.small },
  cover: { flex: 1, borderRadius: 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fallback: { color: colors.white, fontFamily: typography.editorial, textAlign: 'center', padding: 6 },
  title: { fontFamily: typography.editorial, fontSize: 23, lineHeight: 26, textAlign: 'center' },
  metadata: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3 },
  review: { width: '100%', borderRadius: radii.medium, paddingHorizontal: 11, paddingVertical: 8 },
  reviewText: { fontSize: 13, lineHeight: 17 },
  footer: { width: '100%', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6, marginTop: 2 },
  action: { flexDirection: 'row', gap: 8 },
});
