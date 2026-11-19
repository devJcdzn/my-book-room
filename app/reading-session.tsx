import { ScreenHeader } from '@/src/components/screen-header';
import { TourHint, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import { AppDialog, showAlert } from '@/src/components/app-dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { resolveAmbience } from '@/src/types/ambience';
import { useLibraryStore } from '@/src/store/library-store';
import type { ReadingSession } from '@/src/types/book';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import { readingTimeLabel, readingSessionDate, formatReadingDuration, getReadingControlsPalette } from '@/src/utils/reading-session';

type ShareImageMode = 'classic' | 'card';

export default function ReadingSessionSummaryScreen() {
  const pathname = usePathname();
  const { sessionId, returnTo, openShare } = useLocalSearchParams<{ sessionId?: string; returnTo?: string; openShare?: string }>();
  const fromJournal = returnTo === 'book-journal';
  const fromActivity = returnTo === 'activity' || returnTo === 'diary';
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const sessions = useLibraryStore((state) => state.readingSessions);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const shareImageRef = useRef<View>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [shareOptionsOverride, setShareOptionsOverride] = useState<boolean | undefined>();
  const isShareOptionsVisible = shareOptionsOverride ?? openShare === '1';
  const [shareImageMode, setShareImageMode] = useState<ShareImageMode>('classic');
  const [cardTone, setCardTone] = useState<'light' | 'dark'>('light');
  const isNight = resolveAmbience(ambienceMode) === 'night';
  const session = sessions.find((item) => item.id === sessionId);
  const progressPercent = session?.totalPages ? Math.min(100, Math.round(session.endingPage / session.totalPages * 100)) : 0;
  const palette = getReadingControlsPalette(isNight);
  const sheetPalette = palette;
  const sharePalette = getReadingControlsPalette(cardTone === 'dark');
  const shareSessionImage = async () => {
    if (!session || isExporting || !shareImageRef.current) return;

    setIsExporting(true);
    try {
      const imageUri = await captureRef(shareImageRef, { format: 'png', quality: 1, result: 'tmpfile' });
      const Sharing = await import('expo-sharing');
      if (!(await Sharing.isAvailableAsync())) {
        showAlert('Compartilhamento indisponível', 'Não foi possível abrir o menu de compartilhamento neste dispositivo.');
        return;
      }
      await Sharing.shareAsync(imageUri, { mimeType: 'image/png', dialogTitle: 'Compartilhar sessão', UTI: 'public.png' });
    } catch {
      showAlert('Não foi possível gerar a imagem', 'Tente novamente em instantes.');
    } finally {
      setIsExporting(false);
    }
  };

  const tourStep = useTourStep();
  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader title={fromActivity || fromJournal ? 'Sessão de leitura' : 'Sessão salva'} isNight={isNight}
        onBack={() => {
          if ((fromActivity || fromJournal) && router.canGoBack()) router.back();
          else router.replace(fromActivity ? '/(tabs)/activity' : '/');
        }} />

      {session ? (
        <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <BookCover color={session.coverColor} coverUrl={session.coverUrl} style={styles.cover} />
            <View style={styles.heroCopy}>
              <Text numberOfLines={3} style={[styles.bookTitle, { color: palette.text }]}>{session.bookTitle}</Text>
              <Text style={[styles.bookAuthor, { color: palette.muted }]}>{session.bookAuthor}</Text>
              <Text style={[styles.sessionDate, { color: palette.muted }]}>
                {new Date(readingSessionDate(session)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}
              </Text>
            </View>
          </View>

          <Text accessibilityRole="header" style={[styles.sessionName, { color: palette.text }]}>{session.name}</Text>

          <View style={[styles.statsCard, { backgroundColor: palette.surface }]}>
            <Metric label={readingTimeLabel(session)} value={formatReadingDuration(session.durationSeconds)} palette={palette} />
            <View style={[styles.metricDivider, { backgroundColor: palette.border }]} />
            <Metric label={session.pagesRead === 1 ? 'Página lida' : 'Páginas lidas'} value={String(session.pagesRead)} palette={palette} />
          </View>

          <View style={[styles.progressCard, { backgroundColor: palette.surface }]}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Progresso no livro</Text>
            <View style={styles.progressRow}>
              <View style={styles.progressPoint}>
                <Text style={[styles.pageNumber, { color: palette.text }]}>{session.startingPage}</Text>
                <Text style={[styles.pageLabel, { color: palette.muted }]}>página inicial</Text>
              </View>
              <Ionicons color={palette.accent} name="arrow-forward" size={19} />
              <View style={[styles.progressPoint, styles.progressEnd]}>
                <Text style={[styles.pageNumber, { color: palette.text }]}>{session.endingPage}</Text>
                <Text style={[styles.pageLabel, { color: palette.muted }]}>página final</Text>
              </View>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: palette.border }]}>
              <View style={[styles.progressFill, { backgroundColor: palette.accent, width: `${progressPercent}%` }]} />
            </View>
            <Text style={[styles.totalLabel, { color: palette.muted }]}>{progressPercent}% do livro</Text>
          </View>

          {session.description ? (
            <View style={[styles.descriptionCard, { backgroundColor: palette.surface }]}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Sobre esta leitura</Text>
              <Text style={[styles.description, { color: palette.muted }]}>{session.description}</Text>
            </View>
          ) : null}

          {tourStep === TOUR.goal && <TourHint night={isNight}
            text="Sua leitura foi registrada. Agora você pode definir quantos livros quer concluir este ano."
            action="Definir meta anual" onAction={() => router.replace('/onboarding')}
            onSkipStep={() => { useLibraryStore.getState().completeOnboarding(); router.replace('/(tabs)'); }} />}
          <View style={styles.shareActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setShareOptionsOverride(true)}
              style={({ pressed }) => [styles.shareButton, { backgroundColor: palette.action }, pressed && styles.pressed]}
            >
              <Ionicons color={palette.actionText} name="share-outline" size={19} />
              <Text style={[styles.shareButtonText, { color: palette.actionText }]}>Compartilhar sessão</Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/')}
            style={({ pressed }) => [styles.homeButton, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && styles.pressed]}
          >
            <Ionicons color={palette.accent} name="home-outline" size={19} />
            <Text style={[styles.homeButtonText, { color: palette.text }]}>Voltar para o quarto</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <View style={styles.emptyState}>
          <Text style={[styles.emptyTitle, { color: palette.text }]}>Esta sessão não está disponível.</Text>
          <Pressable onPress={() => router.replace('/')} style={[styles.homeButton, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Ionicons color={palette.accent} name="home-outline" size={19} />
            <Text style={[styles.homeButtonText, { color: palette.text }]}>Voltar para o quarto</Text>
          </Pressable>
        </View>
      )}

      {session ? (
        <View
          ref={shareImageRef}
          collapsable={false}
          pointerEvents="none"
          style={[styles.exportCanvas, shareImageMode === 'classic' && styles.verticalExport]}
        >
          <SessionShareCard session={session} palette={sharePalette} progressPercent={progressPercent} mode={shareImageMode} />
        </View>
      ) : null}

      <AppDialog enabled={pathname === '/reading-session' && (!session || !isShareOptionsVisible)} />
      <LibrarySheet
        backgroundColor={sheetPalette.surface}
        height={Math.round(height * 0.88)}
        mutedColor={sheetPalette.muted}
        onClose={() => setShareOptionsOverride(false)}
        textColor={sheetPalette.text}
        title="Compartilhar"
        visible={Boolean(session) && isShareOptionsVisible}
        header={(
          <View style={styles.shareControls}>
            <Text style={[styles.shareOptionsTitle, { color: sheetPalette.text }]}>Formato</Text>
            <View style={styles.shareChoices}>
              {([
                ['classic', 'Clássico', 'reader-outline'],
                ['card', 'Card único', 'albums-outline'],
              ] as const).map(([id, label, icon]) => {
                const selected = shareImageMode === id;
                const color = selected ? sheetPalette.accent : sheetPalette.text;
                return (
                  <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected }}
                    onPress={() => setShareImageMode(id)}
                    style={({ pressed }) => [styles.formatChoice, {
                      backgroundColor: selected ? sheetPalette.selection : sheetPalette.surfaceAlt,
                      borderColor: selected ? sheetPalette.accent : sheetPalette.border,
                    }, pressed && styles.pressed]}>
                    <Ionicons name={icon} size={22} color={color} accessible={false} />
                    <Text style={[styles.choiceLabel, { color }]}>{label}</Text>
                    {selected && <Ionicons name="checkmark-circle" size={15} color={color} style={styles.choiceCheck} accessible={false} />}
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.toneRow}>
              <Text style={[styles.shareOptionsTitle, { color: sheetPalette.text }]}>Tema</Text>
              <View style={[styles.toneChoices, { backgroundColor: sheetPalette.surfaceAlt }]}>
                {([
                  ['light', 'Claro', 'sunny-outline'],
                  ['dark', 'Escuro', 'moon-outline'],
                ] as const).map(([id, label, icon]) => {
                  const selected = cardTone === id;
                  const color = selected ? sheetPalette.accent : sheetPalette.muted;
                  return (
                    <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected }}
                      onPress={() => setCardTone(id)}
                      style={({ pressed }) => [styles.toneChoice, selected && { backgroundColor: sheetPalette.selection }, pressed && styles.pressed]}>
                      <Ionicons name={icon} size={16} color={color} accessible={false} />
                      <Text style={[styles.choiceLabel, { color }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        )}
        footer={(
          <Pressable
            accessibilityRole="button"
            disabled={isExporting}
            onPress={() => {
              setShareOptionsOverride(false);
              void shareSessionImage();
            }}
            style={({ pressed }) => [styles.shareButton, { backgroundColor: sheetPalette.action }, (pressed || isExporting) && styles.pressed]}
          >
            <Ionicons color={sheetPalette.actionText} name="share-outline" size={19} />
            <Text style={[styles.shareButtonText, { color: sheetPalette.actionText }]}>Compartilhar</Text>
          </Pressable>
        )}
      >
        <AppDialog enabled={pathname === '/reading-session' && isShareOptionsVisible} />
          <View style={[styles.sharePreview, { backgroundColor: cardTone === 'light' ? colors.softFill : darkTheme.bg }]}>
            {session && (
              <SessionShareCard preview session={session} palette={sharePalette} progressPercent={progressPercent} mode={shareImageMode} />
            )}
          </View>
      </LibrarySheet>
    </View>
  );
}

function SessionShareCard({
  session,
  palette,
  progressPercent,
  mode,
  preview = false,
}: {
  session: ReadingSession;
  palette: ReturnType<typeof getReadingControlsPalette>;
  progressPercent: number;
  mode: ShareImageMode;
  preview?: boolean;
}) {
  const vertical = mode === 'classic';
  return (
    <View style={[styles.socialCard, preview ? styles.socialCardPreview : styles.socialCardExport, vertical && styles.verticalCard, preview && vertical && styles.verticalPreview, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <View style={[styles.socialCardHeading, vertical && styles.verticalHeading]}>
        <Text numberOfLines={2} style={[styles.socialSessionName, preview && styles.socialSessionNamePreview, vertical && styles.centered, { color: palette.text }]}>{session.name}</Text>
        <Text style={[styles.socialDate, preview && styles.socialDatePreview, { color: palette.muted }]}>
          {new Date(readingSessionDate(session)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })}
        </Text>
      </View>

      <View style={[styles.socialBookRow, vertical && styles.verticalBook]}>
        <BookCover color={session.coverColor} coverUrl={session.coverUrl} style={[styles.socialCover, preview && styles.socialCoverPreview, vertical && (preview ? styles.verticalCoverPreview : styles.verticalCover)]} />
        <View style={[styles.socialBookCopy, vertical && styles.verticalBookCopy]}>
          <Text numberOfLines={2} style={[styles.socialBookTitle, preview && styles.socialBookTitlePreview, vertical && styles.centered, { color: palette.text }]}>{session.bookTitle}</Text>
          <Text numberOfLines={1} style={[styles.socialBookAuthor, preview && styles.socialBookAuthorPreview, vertical && styles.centered, { color: palette.muted }]}>{session.bookAuthor}</Text>
        </View>
      </View>

      <View style={[styles.socialStats, { backgroundColor: palette.selection }]}>
        <View style={styles.socialMetric}>
          <Text style={[styles.socialMetricValue, preview && styles.socialMetricValuePreview, { color: palette.accent }]}>{formatReadingDuration(session.durationSeconds)}</Text>
          <Text style={[styles.socialMetricLabel, preview && styles.socialMetricLabelPreview, { color: palette.muted }]}>{readingTimeLabel(session)}</Text>
        </View>
        <View style={[styles.socialDivider, { backgroundColor: palette.border }]} />
        <View style={styles.socialMetric}>
          <Text style={[styles.socialMetricValue, preview && styles.socialMetricValuePreview, { color: palette.accent }]}>{session.pagesRead}</Text>
          <Text style={[styles.socialMetricLabel, preview && styles.socialMetricLabelPreview, { color: palette.muted }]}>páginas lidas</Text>
        </View>
      </View>

      {session.description ? (
        <Text numberOfLines={preview ? 2 : undefined} style={[styles.socialDescription, preview && styles.socialDescriptionPreview, { color: palette.muted }]}>{session.description}</Text>
      ) : null}

      <View style={[styles.socialProgress, { borderColor: palette.border }]}>
        <Text style={[styles.socialProgressTitle, preview && styles.socialProgressTitlePreview, { color: palette.text }]}>Progresso no livro</Text>
        <View style={styles.socialProgressRow}>
          <Text style={[styles.socialPageRange, preview && styles.socialPageRangePreview, { color: palette.text }]}>{session.startingPage}</Text>
          <Ionicons color={palette.accent} name="arrow-forward" size={preview ? 14 : 17} />
          <Text style={[styles.socialPageRange, preview && styles.socialPageRangePreview, { color: palette.text }]}>{session.endingPage}</Text>
          <Text style={[styles.socialProgressPercent, preview && styles.socialProgressPercentPreview, { color: palette.muted }]}>{progressPercent}%</Text>
        </View>
        <View style={[styles.socialTrack, { backgroundColor: palette.border }]}>
          <View style={[styles.progressFill, { backgroundColor: palette.accent, width: `${progressPercent}%` }]} />
        </View>
      </View>

      <View style={[styles.socialFooter, { borderColor: palette.border }]}>
        <Text style={[styles.socialBrand, { color: palette.text }]}>nookly</Text>
        <Text style={[styles.socialWatermark, { color: palette.muted }]}>nooklyapp.site</Text>
      </View>
    </View>
  );
}

function Metric({ label, value, palette }: { label: string; value: string; palette: ReturnType<typeof getReadingControlsPalette> }) {
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricValue, { color: palette.text }]}>{value}</Text>
      <Text style={[styles.metricLabel, { color: palette.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 16, paddingHorizontal: 22, paddingTop: 12 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingBottom: 4 },
  heroCopy: { flex: 1, gap: 5 },
  sessionName: { fontFamily: typography.editorial, fontSize: 22 },
  sessionDate: { fontSize: 12, lineHeight: 18, marginTop: 5 },
  cover: { width: 96, height: 144, borderRadius: radii.small, borderCurve: 'continuous' },
  bookTitle: { fontFamily: typography.editorial, fontSize: 25, lineHeight: 30 },
  bookAuthor: { fontSize: 14, lineHeight: 20 },
  statsCard: { minHeight: 94, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderRadius: radii.large },
  metric: { flex: 1, alignItems: 'center', gap: 3 },
  metricValue: { fontFamily: typography.editorial, fontSize: 25, fontVariant: ['tabular-nums'] },
  metricLabel: { fontSize: 13, textAlign: 'center' },
  metricDivider: { width: StyleSheet.hairlineWidth, height: 42 },
  progressCard: { gap: 14, padding: 18, borderRadius: radii.large },
  sectionTitle: { fontFamily: typography.editorial, fontSize: 20 },
  progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  progressPoint: { flex: 1, gap: 1 },
  progressEnd: { alignItems: 'flex-end' },
  pageNumber: { fontFamily: typography.editorial, fontSize: 27, fontVariant: ['tabular-nums'] },
  pageLabel: { fontSize: 12 },
  progressTrack: { height: 5, overflow: 'hidden', borderRadius: radii.full },
  progressFill: { height: '100%', borderRadius: radii.full },
  totalLabel: { alignSelf: 'flex-end', fontSize: 12 },
  descriptionCard: { gap: 8, padding: 18, borderRadius: radii.large },
  description: { fontSize: 15, lineHeight: 23 },
  shareActions: { gap: 10, marginTop: 2 },
  sharePreview: { alignItems: 'center', justifyContent: 'center', padding: 12, borderRadius: radii.medium },
  socialCard: { width: '100%', gap: 10, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.large, borderCurve: 'continuous' },
  socialCardExport: { padding: 18, gap: 13 },
  socialCardPreview: { padding: 12, gap: 9 },
  verticalCard: { gap: 14 },
  verticalPreview: { width: '80%' },
  verticalHeading: { alignItems: 'center' },
  centered: { textAlign: 'center' },
  verticalBook: { flexDirection: 'column', gap: 9 },
  verticalBookCopy: { flex: 0, alignItems: 'center' },
  verticalCover: { width: 112, height: 168 },
  verticalCoverPreview: { width: 78, height: 117 },
  socialCardHeading: { alignItems: 'flex-start', gap: 3 },
  socialSessionName: { fontFamily: typography.editorial, fontSize: 25, lineHeight: 31 },
  socialSessionNamePreview: { fontSize: 19, lineHeight: 24 },
  socialDate: { fontSize: 12 },
  socialDatePreview: { fontSize: 10 },
  socialBookRow: { minHeight: 94, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4, borderRadius: radii.medium },
  socialCover: { width: 72, height: 108, borderRadius: 7 },
  socialCoverPreview: { width: 62, height: 93 },
  socialBookCopy: { flex: 1, gap: 4 },
  socialBookTitle: { fontFamily: typography.editorial, fontSize: 17, lineHeight: 22 },
  socialBookTitlePreview: { fontSize: 14, lineHeight: 18 },
  socialBookAuthor: { fontSize: 12 },
  socialBookAuthorPreview: { fontSize: 10 },
  socialStats: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingVertical: 8, borderRadius: radii.medium },
  socialMetric: { flex: 1, alignItems: 'center', gap: 2 },
  socialMetricValue: { fontFamily: typography.editorial, fontSize: 26, textAlign: 'center', fontVariant: ['tabular-nums'] },
  socialMetricValuePreview: { fontSize: 22, textAlign: 'center' },
  socialMetricLabel: { fontSize: 10, textAlign: 'center' },
  socialMetricLabelPreview: { fontSize: 9 },
  socialDivider: { width: StyleSheet.hairlineWidth, height: 30 },
  socialDescription: { fontSize: 12, lineHeight: 17 },
  socialDescriptionPreview: { fontSize: 10, lineHeight: 14 },
  socialProgress: { gap: 7, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  socialProgressTitle: { fontFamily: typography.editorial, fontSize: 17, textAlign: 'center' },
  socialProgressTitlePreview: { fontSize: 14 },
  socialProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  socialPageRange: { fontFamily: typography.editorial, fontSize: 18, fontVariant: ['tabular-nums'] },
  socialPageRangePreview: { fontSize: 15 },
  socialProgressPercent: { marginLeft: 'auto', fontSize: 11 },
  socialProgressPercentPreview: { fontSize: 10 },
  socialTrack: { height: 5, overflow: 'hidden', borderRadius: radii.full },
  socialFooter: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  socialBrand: { fontSize: 15, fontWeight: '700', letterSpacing: -0.5 },
  socialWatermark: { fontSize: 10 },
  shareOptions: { gap: 12, padding: 14, borderRadius: radii.large },
  shareOptionsHeading: { gap: 3 },
  shareControls: { gap: 9, paddingBottom: 12 },
  shareChoices: { flexDirection: 'row', gap: 8 },
  formatChoice: { flex: 1, minHeight: 68, justifyContent: 'center', alignItems: 'center', gap: 5, padding: 9, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.medium, borderCurve: 'continuous' },
  choiceCheck: { position: 'absolute', top: 7, right: 8 },
  choiceLabel: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  toneRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  toneChoices: { flexDirection: 'row', padding: 3, borderRadius: radii.full },
  toneChoice: { minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: radii.full },
  shareOptionsTitle: { fontSize: 15, fontWeight: '700' },
  shareOptionsHint: { fontSize: 12, lineHeight: 17 },
  shareButton: { ...controls.button, flexDirection: 'row', gap: 9 },
  shareButtonText: { ...controls.buttonText, flexShrink: 1, textAlign: 'center' },
  cancelShareButton: { minHeight: controls.iconButton.height, alignItems: 'center', justifyContent: 'center' },
  cancelShareText: { fontSize: 13, fontWeight: '600' },
  homeButton: { ...controls.button, flexDirection: 'row', gap: 9, borderWidth: 1, marginTop: 2 },
  homeButtonText: { ...controls.buttonText,  },
  exportCanvas: { position: 'absolute', top: 0, left: -1000, width: 360, backgroundColor: 'transparent' },
  verticalExport: { width: 320 },
  pressed: controls.buttonPressed,
  emptyState: { flex: 1, justifyContent: 'center', gap: 18, padding: 24 },
  emptyTitle: { fontFamily: typography.editorial, fontSize: 22, textAlign: 'center' },
});
