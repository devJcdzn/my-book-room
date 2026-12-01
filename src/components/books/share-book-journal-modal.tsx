import { useShareExport } from '@/src/hooks/use-share-export';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';

import {
  BookJournalShareCard,
  JOURNAL_SHARE_HEIGHT,
  JOURNAL_SHARE_RADIUS,
  JOURNAL_SHARE_WIDTH,
} from '@/src/components/books/book-journal-share-card';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import {
  buildAllJournalTimelineItems,
  computeBookJournalSummary,
  deriveCoverAccentHex,
  formatBookJournalShareMessage,
  getJournalTimelineCapacity,
  JOURNAL_SHARE_ACCENTS,
  JOURNAL_SHARE_TEXTURES,
  type BookJournalAccentId,
  type BookJournalPaperTexture,
  type BookJournalShareTone,
  type BookJournalSortOrder,
  type JournalShareTimelineItem,
} from '@/src/services/share-book-journal';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import type { Book, ReadingSession } from '@/src/types/book';

type AccordionSection = 'paper' | 'timeline' | 'entries';

const STORY_HEIGHT = JOURNAL_SHARE_HEIGHT.story;
const shortDateFmt = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });

const SORT_OPTIONS: readonly { id: BookJournalSortOrder; label: string }[] = [
  { id: 'chronological', label: 'Do início ao fim' },
  { id: 'recent', label: 'Mais recentes' },
];

function entryPreviewLabel(item: JournalShareTimelineItem): string {
  if (item.kind === 'note') return item.text;
  if (item.kind === 'completion') {
    return item.notes ? `Leitura concluída · ${item.notes}` : 'Leitura concluída';
  }
  return `${item.title} (${item.pagesRead} ${item.pagesRead === 1 ? 'pág.' : 'págs.'})`;
}

function entryDateLabel(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dayKey;
  return shortDateFmt.format(date).replace(/\.$/, '');
}

export function ShareBookJournalModal({
  visible,
  book,
  sessions,
  onClose,
}: {
  visible: boolean;
  book: Book;
  sessions: readonly ReadingSession[];
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const hasPlus = useCollectionPurchases((state) => state.plus);
  const readerName = useLibraryStore((state) => state.profile.name);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const isNight = resolveAmbience(ambienceMode) === 'night';

  const [toneOverride, setToneOverride] = useState<BookJournalShareTone | null>(null);
  const [accentId, setAccentId] = useState<BookJournalAccentId>('cover');
  const [paperTexture, setPaperTexture] = useState<BookJournalPaperTexture>('linen');
  const [sortOrder, setSortOrder] = useState<BookJournalSortOrder>('chronological');
  const [includeSessions, setIncludeSessions] = useState(true);
  const [showStickers, setShowStickers] = useState(true);
  const [showStats, setShowStats] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openSection, setOpenSection] = useState<AccordionSection | null>(null);
  const [cardReady, setCardReady] = useState(false);
  const [timedOutKey, setTimedOutKey] = useState('');
  const sharing = useShareExport('Não foi possível compartilhar o diário. Tente novamente.', onClose);
  const { busy, error, setError } = sharing;

  const cardRef = useRef<View>(null);
  const activeTone: BookJournalShareTone = toneOverride ?? (isNight ? 'dark' : 'light');
  const readinessKey = `${book.id}:${activeTone}:${accentId}:${paperTexture}`;
  const forceReady = timedOutKey === readinessKey;

  useEffect(() => {
    if (!visible) return;
    const timeout = setTimeout(() => setTimedOutKey(readinessKey), 2500);
    return () => clearTimeout(timeout);
  }, [visible, readinessKey]);

  const summary = useMemo(
    () => computeBookJournalSummary(book, sessions),
    [book, sessions],
  );
  const allEntries = useMemo(
    () => buildAllJournalTimelineItems(book, sessions, { includeSessions, sortOrder }),
    [book, sessions, includeSessions, sortOrder],
  );
  const capacity = getJournalTimelineCapacity('story', showStats);
  const validSelectedIds = useMemo(() => {
    const validSet = new Set(allEntries.map((item) => item.id));
    return selectedIds.filter((id) => validSet.has(id));
  }, [allEntries, selectedIds]);

  const handleClose = () => {
    setOpenSection(null);
    setError('');
    onClose();
  };

  const toggleSection = (section: AccordionSection) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const toggleEntrySelection = (id: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    setSelectedIds((prev) => {
      const validSet = new Set(allEntries.map((item) => item.id));
      const clean = prev.filter((item) => validSet.has(item));
      if (clean.includes(id)) return clean.filter((item) => item !== id);
      if (clean.length >= capacity) return [...clean.slice(1), id];
      return [...clean, id];
    });
  };

  const sheetBg = isNight ? darkTheme.surface : colors.paper;
  const sheetText = isNight ? darkTheme.text : colors.ink;
  const sheetMuted = isNight ? darkTheme.textMuted : colors.muted;
  const sheetAccent = isNight ? darkTheme.selectionText : colors.sageDark;
  const groupBg = isNight ? darkTheme.bg : colors.cream;
  const pillActiveBg = isNight ? darkTheme.selection : colors.sageSoft;
  const borderColor = isNight ? darkTheme.border : colors.line;

  const sheetHeight = Math.min(Math.round(height * 0.88), 760);
  const targetPreviewHeight = Math.min(Math.round(sheetHeight * 0.56), 410);
  const scale = Math.min(1, (width - 64) / JOURNAL_SHARE_WIDTH, targetPreviewHeight / STORY_HEIGHT);
  const scaledWidth = Math.round(JOURNAL_SHARE_WIDTH * scale);
  const scaledHeight = Math.round(STORY_HEIGHT * scale);
  const readyToCapture = cardReady || forceReady;

  const coverSwatchHex = useMemo(
    () => deriveCoverAccentHex(book.dominantCoverColor ?? book.coverColor, false),
    [book.dominantCoverColor, book.coverColor],
  );

  const textureLabel =
    JOURNAL_SHARE_TEXTURES.find((t) => t.id === paperTexture)?.label ?? 'Linho';
  const timelineSummary = sortOrder === 'chronological' ? 'Início → Fim' : 'Recentes';
  const entriesSummary =
    validSelectedIds.length > 0 ? `${validSelectedIds.length} de ${capacity}` : 'Automático';

  const handleShare = async () => {
    if (!hasPlus || !cardRef.current || !readyToCapture || busy) return;
    await sharing.share(() => captureRef(cardRef, { format: 'png', result: 'tmpfile', width: 1080, height: 1920 }), { message: formatBookJournalShareMessage(book, summary, readerName), dialogTitle: 'Compartilhar diário de leitura' });
  };

  return (
    <LibrarySheet
      onDismiss={() => void sharing.onDismiss()}
      visible={visible && hasPlus && !sharing.hidden}
      height={sheetHeight}
      title="Compartilhar"
      onClose={handleClose}
      backgroundColor={sheetBg}
      textColor={sheetText}
      mutedColor={sheetMuted}
    >
      <View style={styles.body}>
        {/* Hero Story 9:16 Live Preview */}
        <View style={styles.previewArea}>
          <View
            style={[
              styles.previewFrame,
              {
                width: scaledWidth,
                height: scaledHeight,
                borderRadius: Math.round(JOURNAL_SHARE_RADIUS * scale),
              },
            ]}
          >
            <View
              style={{
                width: JOURNAL_SHARE_WIDTH,
                height: STORY_HEIGHT,
                transform: [{ scale }],
                transformOrigin: 'top left',
              }}
            >
              <BookJournalShareCard
                ref={cardRef}
                book={book}
                sessions={sessions}
                readerName={readerName}
                format="story"
                tone={activeTone}
                accentId={accentId}
                paperTexture={paperTexture}
                sortOrder={sortOrder}
                includeSessions={includeSessions}
                showStickers={showStickers}
                showStats={showStats}
                selectedIds={validSelectedIds.length > 0 ? validSelectedIds : undefined}
                onReadyChange={setCardReady}
              />
            </View>
            {!readyToCapture ? (
              <View style={styles.loadingBadge}>
                <ActivityIndicator size="small" color="#FFF9E6" />
              </View>
            ) : null}
          </View>
        </View>

        {/* Quick Color & Tone Strip right below preview */}
        <View style={styles.quickColorRow}>
          <View style={styles.swatches}>
            {JOURNAL_SHARE_ACCENTS.map((item) => {
              const selected = accentId === item.id;
              const dotColor = item.id === 'cover' ? coverSwatchHex : item.swatch;
              const isLightDot = item.id === 'paper';
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityLabel={item.label}
                  accessibilityState={{ selected }}
                  disabled={busy}
                  onPress={() => {
                    if (selected) return;
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                    setAccentId(item.id);
                  }}
                  style={({ pressed }) => [styles.swatchHit, pressed && styles.pressed]}
                >
                  <View
                    style={[
                      styles.swatchDot,
                      {
                        backgroundColor: dotColor,
                        borderWidth: selected ? 2 : isLightDot ? StyleSheet.hairlineWidth : 0,
                        borderColor: selected
                          ? (isNight ? darkTheme.text : colors.ink)
                          : borderColor,
                      },
                    ]}
                  >
                    {selected ? (
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color={isLightDot ? colors.ink : colors.paper}
                        accessible={false}
                      />
                    ) : item.id === 'cover' ? (
                      <Ionicons name="book-outline" size={12} color={colors.paper} accessible={false} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: activeTone === 'dark' }}
            accessibilityLabel={activeTone === 'dark' ? 'Usar papel claro' : 'Usar papel escuro'}
            disabled={busy}
            onPress={() => {
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              setToneOverride(activeTone === 'dark' ? 'light' : 'dark');
            }}
            style={({ pressed }) => [
              controls.iconButton,
              styles.toneButton,
              { backgroundColor: pillActiveBg },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={activeTone === 'dark' ? 'moon-outline' : 'sunny-outline'}
              size={19}
              color={sheetText}
              accessible={false}
            />
          </Pressable>
        </View>

        {/* Apple Inset Grouped Accordions */}
        <View style={[styles.accordionGroup, { backgroundColor: groupBg, borderColor }]}>
          {/* 1. Paper Texture */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: openSection === 'paper' }}
            onPress={() => toggleSection('paper')}
            style={({ pressed }) => [styles.accordionHeader, pressed && styles.pressed]}
          >
            <Ionicons name="layers-outline" size={17} color={sheetAccent} accessible={false} />
            <Text style={[styles.accordionTitle, { color: sheetText }]}>Textura do papel</Text>
            <Text style={[styles.accordionValue, { color: sheetMuted }]}>{textureLabel}</Text>
            <Ionicons
              name={openSection === 'paper' ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={sheetMuted}
              accessible={false}
            />
          </Pressable>

          {openSection === 'paper' ? (
            <View style={styles.accordionBody}>
              <View style={styles.optionRow}>
                {JOURNAL_SHARE_TEXTURES.map((tex) => {
                  const selected = paperTexture === tex.id;
                  return (
                    <Pressable
                      key={tex.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      disabled={busy}
                      onPress={() => {
                        if (selected) return;
                        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                        setPaperTexture(tex.id);
                      }}
                      style={({ pressed }) => [
                        styles.optionPill,
                        { backgroundColor: selected ? pillActiveBg : sheetBg },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.optionPillText,
                          { color: selected ? sheetAccent : sheetMuted },
                          selected && styles.activeLabel,
                        ]}
                      >
                        {tex.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={[styles.divider, { backgroundColor: borderColor }]} />

          {/* 2. Timeline Order & Visible Elements */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: openSection === 'timeline' }}
            onPress={() => toggleSection('timeline')}
            style={({ pressed }) => [styles.accordionHeader, pressed && styles.pressed]}
          >
            <Ionicons name="options-outline" size={17} color={sheetAccent} accessible={false} />
            <Text style={[styles.accordionTitle, { color: sheetText }]}>Linha do tempo</Text>
            <Text style={[styles.accordionValue, { color: sheetMuted }]}>{timelineSummary}</Text>
            <Ionicons
              name={openSection === 'timeline' ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={sheetMuted}
              accessible={false}
            />
          </Pressable>

          {openSection === 'timeline' ? (
            <View style={styles.accordionBody}>
              <View style={styles.optionRow}>
                {SORT_OPTIONS.map((option) => {
                  const selected = sortOrder === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      disabled={busy}
                      onPress={() => {
                        if (selected) return;
                        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                        setSortOrder(option.id);
                      }}
                      style={({ pressed }) => [
                        styles.optionPill,
                        { backgroundColor: selected ? pillActiveBg : sheetBg },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.optionPillText,
                          { color: selected ? sheetAccent : sheetMuted },
                          selected && styles.activeLabel,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.toggleRow}>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: showStats }}
                  disabled={busy}
                  onPress={() => {
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                    setShowStats((prev) => !prev);
                  }}
                  style={({ pressed }) => [
                    styles.toggleChip,
                    { backgroundColor: showStats ? pillActiveBg : sheetBg },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={showStats ? 'stats-chart' : 'stats-chart-outline'}
                    size={14}
                    color={showStats ? sheetAccent : sheetMuted}
                    accessible={false}
                  />
                  <Text style={[styles.optionPillText, { color: showStats ? sheetAccent : sheetMuted }]}>
                    Métricas
                  </Text>
                </Pressable>

                {summary.hasSessions ? (
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityState={{ checked: includeSessions }}
                    disabled={busy}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setIncludeSessions((prev) => !prev);
                    }}
                    style={({ pressed }) => [
                      styles.toggleChip,
                      { backgroundColor: includeSessions ? pillActiveBg : sheetBg },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={includeSessions ? 'time' : 'time-outline'}
                      size={14}
                      color={includeSessions ? sheetAccent : sheetMuted}
                      accessible={false}
                    />
                    <Text style={[styles.optionPillText, { color: includeSessions ? sheetAccent : sheetMuted }]}>
                      Sessões
                    </Text>
                  </Pressable>
                ) : null}

                {summary.hasStickers ? (
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityState={{ checked: showStickers }}
                    disabled={busy}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setShowStickers((prev) => !prev);
                    }}
                    style={({ pressed }) => [
                      styles.toggleChip,
                      { backgroundColor: showStickers ? pillActiveBg : sheetBg },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={showStickers ? 'sparkles' : 'sparkles-outline'}
                      size={14}
                      color={showStickers ? sheetAccent : sheetMuted}
                      accessible={false}
                    />
                    <Text style={[styles.optionPillText, { color: showStickers ? sheetAccent : sheetMuted }]}>
                      Stickers
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* 3. Curate Specific Entries */}
          {allEntries.length > 1 ? (
            <>
              <View style={[styles.divider, { backgroundColor: borderColor }]} />

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: openSection === 'entries' }}
                onPress={() => toggleSection('entries')}
                style={({ pressed }) => [styles.accordionHeader, pressed && styles.pressed]}
              >
                <Ionicons name="bookmark-outline" size={17} color={sheetAccent} accessible={false} />
                <Text style={[styles.accordionTitle, { color: sheetText }]}>Escolher registros</Text>
                <Text
                  style={[
                    styles.accordionValue,
                    { color: validSelectedIds.length > 0 ? sheetAccent : sheetMuted },
                  ]}
                >
                  {entriesSummary}
                </Text>
                <Ionicons
                  name={openSection === 'entries' ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={sheetMuted}
                  accessible={false}
                />
              </Pressable>

              {openSection === 'entries' ? (
                <View style={styles.accordionBody}>
                  {validSelectedIds.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                        setSelectedIds([]);
                      }}
                      style={({ pressed }) => [styles.resetRow, pressed && styles.pressed]}
                    >
                      <Text style={[styles.resetText, { color: sheetAccent }]}>
                        Voltar à seleção automática
                      </Text>
                    </Pressable>
                  ) : null}

                  <View style={[styles.entriesList, { backgroundColor: sheetBg, borderColor }]}>
                    {allEntries.map((item, idx) => {
                      const checked = validSelectedIds.includes(item.id);
                      const iconName =
                        item.kind === 'completion'
                          ? 'checkmark-circle-outline'
                          : item.kind === 'note'
                            ? 'bookmark-outline'
                            : 'time-outline';
                      return (
                        <Pressable
                          key={item.id}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked }}
                          onPress={() => toggleEntrySelection(item.id)}
                          style={({ pressed }) => [
                            styles.entryRow,
                            idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: borderColor },
                            pressed && styles.pressed,
                          ]}
                        >
                          <Ionicons
                            name={iconName}
                            size={15}
                            color={checked ? sheetAccent : sheetMuted}
                            accessible={false}
                          />
                          <View style={styles.entryCopy}>
                            <Text numberOfLines={1} style={[styles.entryText, { color: sheetText }]}>
                              {entryPreviewLabel(item)}
                            </Text>
                            <Text style={[styles.entryDate, { color: sheetMuted }]}>
                              {entryDateLabel(item.day)}
                            </Text>
                          </View>
                          <Ionicons
                            name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                            size={19}
                            color={checked ? sheetAccent : borderColor}
                            accessible={false}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </>
          ) : null}
        </View>

        {/* Natural End-of-Sheet Primary CTA */}
        <View style={styles.shareActionBlock}>
          {error ? (
            <Text style={[styles.errorText, { color: isNight ? darkTheme.danger : colors.danger }]}>
              {error}
            </Text>
          ) : null}
          <PrimaryButton
            label={busy ? 'Preparando...' : 'Compartilhar imagem'}
            disabled={busy || !readyToCapture}
            isNight={isNight}
            onPress={() => { void handleShare(); }}
          />
        </View>
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: 16,
    paddingTop: 22,
    paddingBottom: 20,
  },
  previewArea: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewFrame: {
    borderCurve: 'continuous',
    overflow: 'hidden',
    boxShadow: '0px 10px 26px rgba(10, 8, 6, 0.22)',
  },
  loadingBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    padding: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(20, 16, 12, 0.55)',
  },
  quickColorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  swatches: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  swatchHit: {
    width: 38,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toneButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  accordionGroup: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  accordionHeader: {
    minHeight: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  accordionTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
  },
  accordionValue: {
    fontSize: 13,
    fontWeight: '500',
  },
  accordionBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 10,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 42,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 6,
  },
  optionPill: {
    flex: 1,
    minHeight: 36,
    paddingHorizontal: 8,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionPillText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  activeLabel: {
    fontWeight: '700',
  },
  toggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  toggleChip: {
    flex: 1,
    minWidth: 94,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  resetRow: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
  },
  resetText: {
    fontSize: 12,
    fontWeight: '600',
  },
  entriesList: {
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  entryRow: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  entryCopy: {
    flex: 1,
    gap: 1,
  },
  entryText: {
    fontSize: 13,
    fontWeight: '500',
  },
  entryDate: {
    fontSize: 11,
  },
  shareActionBlock: {
    gap: 8,
    paddingTop: 2,
  },
  errorText: {
    fontSize: 12,
    textAlign: 'center',
  },
  pressed: { opacity: 0.78 },
});
