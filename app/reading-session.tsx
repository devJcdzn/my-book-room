import { appTheme, useAppTheme } from '@/src/app-theme';
import { useShareExport } from '@/src/hooks/use-share-export';
import { ScreenHeader } from '@/src/components/screen-header';
import { TourHint, useTourStep } from '@/src/components/onboarding-tour';
import { TOUR } from '@/src/utils/onboarding';
import { AppDialog } from '@/src/components/app-dialog';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { PrimaryButton } from '@/src/components/primary-button';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { PaperSurface } from '@/src/components/paper-surface';
import { TactileActionButton, TactileCard } from '@/src/components/tactile-card';
import { themeNames } from '@/src/profile-theme';
import { useLibraryStore } from '@/src/store/library-store';
import type { ReadingSession } from '@/src/types/book';
import { controls, radii, typography } from '@/src/theme';
import { readingTimeLabel, readingSessionDate, formatReadingDuration, getReadingControlsPalette } from '@/src/utils/reading-session';

type ShareImageMode = 'story' | 'card';
type ShareCardTone = 'app' | 'light' | 'dark';

const SHARE_CARD_WIDTH = 320;
const SHARE_CARD_RADIUS = 28;
const SHARE_CARD_HEIGHT: Record<ShareImageMode, number> = {
  story: 569,
  card: 400,
};

const FORMAT_TABS: readonly {
  id: ShareImageMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'story', label: 'Story', icon: 'phone-portrait-outline' },
  { id: 'card', label: 'Card', icon: 'grid-outline' },
];

export default function ReadingSessionSummaryScreen() {
  const { id: appThemeId, isNight, reading: palette } = useAppTheme();
  const pathname = usePathname();
  const { sessionId, returnTo, openShare } = useLocalSearchParams<{ sessionId?: string; returnTo?: string; openShare?: string }>();
  const fromJournal = returnTo === 'book-journal';
  const fromActivity = returnTo === 'activity' || returnTo === 'diary';
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const sessions = useLibraryStore((state) => state.readingSessions);
  const shareImageRef = useRef<View>(null);
  const [shareOptionsOverride, setShareOptionsOverride] = useState<boolean | undefined>();
  const isShareOptionsVisible = shareOptionsOverride ?? openShare === '1';
  const sharing = useShareExport('Não foi possível compartilhar a sessão. Tente novamente.', () => setShareOptionsOverride(false));
  const isExporting = sharing.busy;
  const [shareImageMode, setShareImageMode] = useState<ShareImageMode>('story');
  const hasCustomTheme = appThemeId !== 'default';
  const [cardTone, setCardTone] = useState<ShareCardTone>(() => (appThemeId !== 'default' ? 'app' : isNight ? 'dark' : 'light'));
  const effectiveTone: ShareCardTone = cardTone === 'app' && !hasCustomTheme ? (isNight ? 'dark' : 'light') : cardTone;
  const session = sessions.find((item) => item.id === sessionId);
  const progressPercent = session?.endingPercent ?? (session?.totalPages ? Math.min(100, Math.round(session.endingPage / session.totalPages * 100)) : 0);
  const sheetPalette = palette;
  const shareTheme = effectiveTone === 'app'
    ? appTheme(appThemeId, isNight)
    : appTheme('default', effectiveTone === 'dark');
  const sharePalette = shareTheme.reading;
  const shareCardIsSpecial = effectiveTone === 'app' && hasCustomTheme;

  const toneOptions: readonly { id: ShareCardTone; label: string; swatch: string; ring: string }[] = hasCustomTheme
    ? [
        { id: 'app', label: themeNames[appThemeId], swatch: palette.background, ring: palette.accent },
        { id: 'light', label: 'Papel', swatch: '#F6EFE5', ring: '#536149' },
        { id: 'dark', label: 'Noite', swatch: '#191717', ring: '#E9AE7C' },
      ]
    : [
        { id: 'light', label: 'Papel', swatch: '#F6EFE5', ring: '#536149' },
        { id: 'dark', label: 'Noite', swatch: '#191717', ring: '#E9AE7C' },
      ];

  const sheetHeight = Math.min(Math.round(height * 0.88), 720);
  const cardHeight = SHARE_CARD_HEIGHT[shareImageMode];
  const chromeHeight = 314 + Math.max(0, insets.bottom - 20);
  const availablePreviewHeight = Math.max(200, sheetHeight - chromeHeight);
  const previewScale = Math.min(1, (width - 64) / SHARE_CARD_WIDTH, availablePreviewHeight / cardHeight);
  const scaledWidth = Math.round(SHARE_CARD_WIDTH * previewScale);
  const scaledHeight = Math.round(cardHeight * previewScale);

  const shareSessionImage = async () => {
    if (!session || isExporting || !shareImageRef.current) return;
    await sharing.share(
      () => captureRef(shareImageRef, {
        format: 'png',
        quality: 1,
        width: 1080,
        height: shareImageMode === 'story' ? 1920 : 1350,
        result: 'tmpfile',
      }),
      { dialogTitle: 'Compartilhar sessão' },
    );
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
            <BookCover bookId={session.bookId} color={session.coverColor} coverUrl={session.coverUrl} style={styles.cover} />
            <View style={styles.heroCopy}>
              <Text numberOfLines={3} style={[styles.bookTitle, { color: palette.text }]}>{session.bookTitle}</Text>
              <Text style={[styles.bookAuthor, { color: palette.muted }]}>{session.bookAuthor}</Text>
              <Text style={[styles.sessionDate, { color: palette.muted }]}>
                {new Date(readingSessionDate(session)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}
              </Text>
            </View>
          </View>

          <Text accessibilityRole="header" style={[styles.sessionName, { color: palette.text }]}>{session.name}</Text>

          <TactileCard isNight={isNight} style={styles.statsCard}>
            <Metric label={readingTimeLabel(session)} value={formatReadingDuration(session.durationSeconds)} palette={palette} />
            <View style={[styles.metricDivider, { backgroundColor: palette.border }]} />
            <Metric label={session.endingPercent !== undefined ? 'Progresso' : session.pagesRead === 1 ? 'Página lida' : 'Páginas lidas'} value={session.endingPercent !== undefined ? `${session.endingPercent}%` : String(session.pagesRead)} palette={palette} />
          </TactileCard>

          <PaperSurface isNight={isNight} style={styles.progressCard}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Progresso no livro</Text>
            <View style={styles.progressRow}>
              <View style={styles.progressPoint}>
                <Text style={[styles.pageNumber, { color: palette.text }]}>{session.startingPercent !== undefined ? `${session.startingPercent}%` : session.startingPage}</Text>
                <Text style={[styles.pageLabel, { color: palette.muted }]}>{session.endingPercent !== undefined ? 'inicial' : 'página inicial'}</Text>
              </View>
              <Ionicons color={palette.accent} name="arrow-forward" size={19} />
              <View style={[styles.progressPoint, styles.progressEnd]}>
                <Text style={[styles.pageNumber, { color: palette.text }]}>{session.endingPercent !== undefined ? `${session.endingPercent}%` : session.endingPage}</Text>
                <Text style={[styles.pageLabel, { color: palette.muted }]}>{session.endingPercent !== undefined ? 'final' : 'página final'}</Text>
              </View>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: palette.border }]}>
              <View style={[styles.progressFill, { backgroundColor: palette.accent, width: `${progressPercent}%` }]} />
            </View>
            <Text style={[styles.totalLabel, { color: palette.muted }]}>{progressPercent}% do livro</Text>
          </PaperSurface>

          {session.description ? (
            <PaperSurface isNight={isNight} style={styles.descriptionCard}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Sobre esta leitura</Text>
              <Text style={[styles.description, { color: palette.muted }]}>{session.description}</Text>
            </PaperSurface>
          ) : null}

          {tourStep === TOUR.goal && <TourHint
            night={isNight}
            title="Primeira leitura registrada"
            text="Seu histórico já começou. Falta só definir sua meta anual — leva poucos segundos."
            action="Definir meta anual"
            skipLabel="Concluir agora"
            onAction={() => router.replace('/onboarding')}
            onSkipStep={() => { useLibraryStore.getState().completeOnboarding(); router.replace('/(tabs)'); }}
          />}
          <View style={styles.shareActions}>
            <PrimaryButton
              label="Compartilhar sessão"
              isNight={isNight}
              backgroundColor={palette.action}
              textColor={palette.actionText}
              onPress={() => setShareOptionsOverride(true)}
            />
          </View>

          <TactileActionButton
            icon="home-outline"
            label="Voltar para o quarto"
            isNight={isNight}
            palette={palette}
            onPress={() => router.replace('/')}
            style={styles.homeActionButton}
          />
        </ScrollView>
      ) : (
        <View style={styles.emptyState}>
          <ReadingEmptyState
            isNight={isNight}
            emblemIcon="time-outline"
            title="Sessão indisponível"
            description="Este registro pode ter sido excluído ou não está mais na sua biblioteca."
            label="Voltar para o quarto"
            icon="home-outline"
            onPress={() => router.replace('/')}
          />
        </View>
      )}

      {session ? (
        <View
          ref={shareImageRef}
          collapsable={false}
          pointerEvents="none"
          style={[styles.exportCanvas, { width: SHARE_CARD_WIDTH, height: cardHeight }]}
        >
          <SessionShareCard
            session={session}
            palette={sharePalette}
            progressPercent={progressPercent}
            mode={shareImageMode}
            isSpecialTheme={shareCardIsSpecial}
          />
        </View>
      ) : null}

      <AppDialog enabled={pathname === '/reading-session' && (!session || !isShareOptionsVisible)} />
      <LibrarySheet
        backgroundColor={sheetPalette.surface}
        borderColor={sheetPalette.border}
        height={sheetHeight}
        mutedColor={sheetPalette.muted}
        onClose={() => setShareOptionsOverride(false)}
        textColor={sheetPalette.text}
        title="Compartilhar"
        visible={Boolean(session) && isShareOptionsVisible && !sharing.hidden}
        onDismiss={() => void sharing.onDismiss()}
        header={(
          <View style={styles.controlsHeader}>
            <SegmentedTabs
              items={FORMAT_TABS}
              selected={shareImageMode}
              isNight={isNight}
              accentColor={sheetPalette.accent}
              mutedColor={sheetPalette.muted}
              borderColor={sheetPalette.border}
              onSelect={(next) => {
                if (next !== shareImageMode && !isExporting) {
                  if (Platform.OS === 'ios') void Haptics.selectionAsync();
                  setShareImageMode(next);
                }
              }}
            />
            <View accessibilityRole="tablist" accessibilityLabel="Tema do card" style={styles.tonePillsRow}>
              {toneOptions.map((option) => {
                const selected = option.id === effectiveTone;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    disabled={isExporting}
                    onPress={() => {
                      if (selected) return;
                      if (Platform.OS === 'ios') void Haptics.selectionAsync();
                      setCardTone(option.id);
                    }}
                    style={({ pressed }) => [
                      styles.tonePill,
                      {
                        backgroundColor: selected ? sheetPalette.selection : sheetPalette.surfaceAlt,
                        borderColor: selected ? sheetPalette.accent : sheetPalette.border,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={[styles.toneSwatch, { backgroundColor: option.swatch, borderColor: option.ring }]} />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.tonePillLabel,
                        { color: selected ? sheetPalette.accent : sheetPalette.text },
                        selected && styles.tonePillLabelActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
        footer={(
          <View style={styles.shareFooterWrap}>
            {sharing.error ? (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.shareError, { color: sheetPalette.danger }]}>
                {sharing.error}
              </Text>
            ) : null}
            <PrimaryButton
              label={isExporting ? 'Preparando...' : 'Compartilhar imagem'}
              loading={isExporting}
              disabled={isExporting}
              isNight={isNight}
              backgroundColor={sheetPalette.action}
              textColor={sheetPalette.actionText}
              onPress={() => { void shareSessionImage(); }}
            />
          </View>
        )}
      >
        <AppDialog enabled={pathname === '/reading-session' && isShareOptionsVisible && !sharing.hidden} />
        <View style={styles.previewArea}>
          <View
            style={[
              styles.previewFrame,
              {
                width: scaledWidth,
                height: scaledHeight,
                borderRadius: Math.round(SHARE_CARD_RADIUS * previewScale),
              },
            ]}
          >
            <View
              style={{
                width: SHARE_CARD_WIDTH,
                height: cardHeight,
                transform: [{ scale: previewScale }],
                transformOrigin: 'top left',
              }}
            >
              {session ? (
                <SessionShareCard
                  session={session}
                  palette={sharePalette}
                  progressPercent={progressPercent}
                  mode={shareImageMode}
                  isSpecialTheme={shareCardIsSpecial}
                />
              ) : null}
            </View>
          </View>
        </View>
      </LibrarySheet>
    </View>
  );
}

const cardText = { allowFontScaling: false } as const;

function SessionShareCard({
  session,
  palette,
  progressPercent,
  mode,
  isSpecialTheme = false,
}: {
  session: ReadingSession;
  palette: ReturnType<typeof getReadingControlsPalette>;
  progressPercent: number;
  mode: ShareImageMode;
  isSpecialTheme?: boolean;
}) {
  const isStory = mode === 'story';
  const description = session.description?.trim();
  const hasDescription = Boolean(description);
  const baseProgress = session.startingPercent ?? (session.totalPages > 0 ? Math.min(100, Math.round((session.startingPage / session.totalPages) * 100)) : 0);
  const formattedDate = new Date(readingSessionDate(session)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  const durationText = session.durationSeconds === undefined ? '—' : formatReadingDuration(session.durationSeconds);
  const durationLabel = session.durationSeconds === undefined ? 'tempo livre' : 'de leitura';
  const pagesText = session.endingPercent !== undefined ? `${session.endingPercent}%` : session.pagesRead > 0 ? `+${session.pagesRead}` : '0';
  const pagesLabel = session.endingPercent !== undefined ? 'do livro' : session.pagesRead === 1 ? 'página lida' : 'páginas lidas';
  const rangeLabel = session.endingPercent !== undefined ? `${session.startingPercent}% → ${session.endingPercent}%` : session.pagesRead > 0
    ? `Pág. ${session.startingPage} → ${session.endingPage}`
    : session.totalPages > 0
      ? `Pág. ${session.endingPage} de ${session.totalPages}`
      : `Pág. ${session.endingPage}`;

  const metricsAndProgress = (
    <View style={styles.cardBottomGroup}>
      <View style={[styles.cardHairline, { backgroundColor: palette.border }]} />

      <View style={[styles.cardMetricsRow, !isStory && styles.cardMetricsRowCompact]}>
        <View style={styles.cardMetricCell}>
          <Text {...cardText} style={[styles.cardMetricValue, { color: palette.text }]}>{durationText}</Text>
          <Text {...cardText} style={[styles.cardMetricLabel, { color: palette.muted }]}>{durationLabel}</Text>
        </View>
        <View style={[styles.cardMetricDivider, { backgroundColor: palette.border }]} />
        <View style={styles.cardMetricCell}>
          <Text {...cardText} style={[styles.cardMetricValue, { color: session.pagesRead > 0 ? palette.accent : palette.text }]}>
            {pagesText}
          </Text>
          <Text {...cardText} style={[styles.cardMetricLabel, { color: palette.muted }]}>{pagesLabel}</Text>
        </View>
      </View>

      <View style={styles.cardRibbonBlock}>
        <View style={[styles.cardTrack, { backgroundColor: palette.surfaceAlt }]}>
          <View style={[styles.cardTrackFill, { backgroundColor: palette.accent, width: `${progressPercent}%` }]} />
          <View style={[styles.cardTrackBase, { backgroundColor: palette.muted, width: `${baseProgress}%` }]} />
        </View>
        <View style={styles.cardRangeRow}>
          <Text {...cardText} style={[styles.cardRangeText, { color: palette.muted }]}>{rangeLabel}</Text>
          <Text {...cardText} style={[styles.cardRangePercent, { color: progressPercent >= 100 ? palette.accent : palette.muted }]}>
            {progressPercent}%
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <View
      style={[
        styles.shareCardShell,
        isStory ? styles.shareCardStory : styles.shareCardCompact,
        { backgroundColor: palette.background, borderColor: palette.border, height: SHARE_CARD_HEIGHT[mode] },
      ]}
    >
      <View
        pointerEvents="none"
        style={[styles.cardInnerFrame, { borderColor: palette.border, opacity: isSpecialTheme ? 0.65 : 0.45 }]}
      />

      {isStory ? (
        <>
          <View style={styles.storyHeader}>
            <Text {...cardText} numberOfLines={2} style={[styles.storySessionTitle, { color: palette.text }]}>
              {session.name}
            </Text>
            <Text {...cardText} style={[styles.storyDate, { color: palette.muted }]}>{formattedDate}</Text>
          </View>

          <View style={styles.storyBookStage}>
            <BookCover
              bookId={session.bookId}
              color={session.coverColor}
              coverUrl={session.coverUrl}
              style={[styles.storyCover, hasDescription ? styles.storyCoverWithQuote : styles.storyCoverLarge]}
            >
              <Ionicons name="book-outline" color="#FAF5EE" size={hasDescription ? 26 : 30} accessible={false} />
            </BookCover>
            <View style={styles.storyBookCopy}>
              <Text {...cardText} numberOfLines={2} style={[styles.storyBookTitle, { color: palette.text }]}>
                {session.bookTitle}
              </Text>
              <Text {...cardText} numberOfLines={1} style={[styles.storyBookAuthor, { color: palette.muted }]}>
                {session.bookAuthor}
              </Text>
            </View>
          </View>

          {hasDescription ? (
            <View style={[styles.quoteBlock, styles.quoteBlockStory, { borderLeftColor: palette.accent }]}>
              <Text {...cardText} numberOfLines={3} style={[styles.quoteText, { color: palette.text }]}>
                {`“${description}”`}
              </Text>
            </View>
          ) : null}

          {metricsAndProgress}

          <NooklyWatermark color={palette.text} mutedColor={palette.muted} size={14} opacity={0.85} showDomain />
        </>
      ) : (
        <>
          <View style={styles.compactBookRow}>
            <BookCover bookId={session.bookId} color={session.coverColor} coverUrl={session.coverUrl} style={styles.compactCover}>
              <Ionicons name="book-outline" color="#FAF5EE" size={24} accessible={false} />
            </BookCover>
            <View style={styles.compactBookCopy}>
              <Text {...cardText} numberOfLines={1} style={[styles.compactSessionName, { color: palette.accent }]}>
                {session.name}
              </Text>
              <Text {...cardText} numberOfLines={3} style={[styles.compactBookTitle, { color: palette.text }]}>
                {session.bookTitle}
              </Text>
              <Text {...cardText} numberOfLines={1} style={[styles.compactBookAuthor, { color: palette.muted }]}>
                {session.bookAuthor}
              </Text>
              <Text {...cardText} style={[styles.compactDate, { color: palette.muted }]}>{formattedDate}</Text>
            </View>
          </View>

          {hasDescription ? (
            <View style={[styles.quoteBlock, { borderLeftColor: palette.accent }]}>
              <Text {...cardText} numberOfLines={3} style={[styles.quoteText, { color: palette.text }]}>
                {`“${description}”`}
              </Text>
            </View>
          ) : null}

          {metricsAndProgress}

          <NooklyWatermark color={palette.text} mutedColor={palette.muted} size={13.5} opacity={0.85} showDomain />
        </>
      )}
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
  controlsHeader: { gap: 10, paddingTop: 2, paddingBottom: 12 },
  tonePillsRow: { flexDirection: 'row', gap: 6 },
  tonePill: {
    flexGrow: 1,
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  toneSwatch: { width: 11, height: 11, borderRadius: 6, borderWidth: 1.5 },
  tonePillLabel: { fontSize: 12, fontWeight: '600' },
  tonePillLabelActive: { fontWeight: '700' },
  previewArea: { alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  previewFrame: { borderCurve: 'continuous', overflow: 'hidden', boxShadow: '0px 10px 26px rgba(10, 8, 6, 0.24)' },
  shareFooterWrap: { gap: 8, paddingTop: 10 },
  shareError: { fontSize: 12, textAlign: 'center' },
  shareCardShell: {
    width: SHARE_CARD_WIDTH,
    borderRadius: SHARE_CARD_RADIUS,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  shareCardStory: { paddingHorizontal: 26, paddingTop: 32, paddingBottom: 24 },
  shareCardCompact: { paddingHorizontal: 22, paddingTop: 24, paddingBottom: 20 },
  cardInnerFrame: {
    position: 'absolute',
    top: 10,
    right: 10,
    bottom: 10,
    left: 10,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  storyHeader: { alignItems: 'center', gap: 3 },
  storySessionTitle: { fontFamily: typography.editorial, fontSize: 22, lineHeight: 27, textAlign: 'center' },
  storyDate: { fontSize: 11, textAlign: 'center' },
  storyBookStage: { alignItems: 'center', gap: 10 },
  storyCover: { borderRadius: 8, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 22px rgba(10, 6, 4, 0.28)' },
  storyCoverLarge: { width: 108, height: 160 },
  storyCoverWithQuote: { width: 92, height: 136 },
  storyBookCopy: { alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  storyBookTitle: { fontFamily: typography.editorial, fontSize: 18, lineHeight: 23, textAlign: 'center' },
  storyBookAuthor: { fontSize: 12, textAlign: 'center' },
  compactBookRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  compactCover: { width: 76, height: 112, borderRadius: 7, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 8px 18px rgba(10, 6, 4, 0.24)' },
  compactBookCopy: { flex: 1, minWidth: 0, gap: 3 },
  compactSessionName: { fontSize: 11, fontWeight: '600' },
  compactBookTitle: { fontFamily: typography.editorial, fontSize: 18, lineHeight: 22 },
  compactBookAuthor: { fontSize: 12 },
  compactDate: { fontSize: 10.5, marginTop: 2 },
  quoteBlock: { borderLeftWidth: 2, paddingLeft: 10, alignSelf: 'stretch' },
  quoteBlockStory: { marginHorizontal: 4 },
  quoteText: { fontFamily: typography.editorial, fontSize: 13, lineHeight: 19 },
  cardBottomGroup: { gap: 10 },
  cardHairline: { height: StyleSheet.hairlineWidth, opacity: 0.55 },
  cardMetricsRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  cardMetricsRowCompact: { paddingVertical: 8 },
  cardMetricCell: { flex: 1, alignItems: 'center', gap: 2 },
  cardMetricValue: { fontFamily: typography.editorial, fontSize: 22, lineHeight: 26, fontVariant: ['tabular-nums'], textAlign: 'center' },
  cardMetricLabel: { fontSize: 10.5, textAlign: 'center' },
  cardMetricDivider: { width: StyleSheet.hairlineWidth, height: 26, opacity: 0.55 },
  cardRibbonBlock: { gap: 5 },
  cardTrack: { position: 'relative', height: 4, borderRadius: 2, overflow: 'hidden' },
  cardTrackFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 2 },
  cardTrackBase: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.4, borderRadius: 2 },
  cardRangeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardRangeText: { fontSize: 10.5, fontVariant: ['tabular-nums'] },
  cardRangePercent: { fontSize: 10.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  shareButton: { ...controls.button, flexDirection: 'row', gap: 9 },
  shareButtonText: { ...controls.buttonText, flexShrink: 1, textAlign: 'center' },
  homeActionButton: { flex: 0, width: '100%', marginTop: 2 },
  exportCanvas: { position: 'absolute', top: 0, left: 0, zIndex: -1, backgroundColor: 'transparent' },
  pressed: controls.buttonPressed,
  emptyState: { flex: 1, justifyContent: 'center', gap: 18, padding: 24 },
  emptyTitle: { fontFamily: typography.editorial, fontSize: 22, textAlign: 'center' },
});
