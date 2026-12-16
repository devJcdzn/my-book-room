import { SessionThemes, FORMAT_TABS, useBookCardTheme, type ShareImageMode } from '../session-themes';
import { SegmentedTabs } from '../segmented-tabs';
import { useAppTheme } from '@/src/app-theme';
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
import { DialogInlineError } from '@/src/components/celebrations/event-dialog-chrome';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { PaperSurface } from '@/src/components/paper-surface';
import {
  buildAllJournalTimelineItems,
  computeBookJournalSummary,
  formatBookJournalShareMessage,
  getJournalTimelineCapacity,
  type BookJournalSortOrder,
  entryPreviewLabel,
} from '@/src/services/share-book-journal';
import { useLibraryStore } from '@/src/store/library-store';
import { radii } from '@/src/theme';
import type { Book, ReadingSession } from '@/src/types/book';

type AccordionSection = 'timeline' | 'entries';


const shortDateFmt = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });

const JOURNAL_FORMATS = FORMAT_TABS.filter(item => item.id !== 'horizontal');

const SORT_OPTIONS: readonly { id: BookJournalSortOrder; label: string }[] = [
  { id: 'chronological', label: 'Do início ao fim' },
  { id: 'recent', label: 'Mais recentes' },
];

function entryDateLabel(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dayKey;
  return shortDateFmt.format(date).replace(/\.$/, '');
}

type JournalProps = {
  visible: boolean;
  book: Book;
  sessions: readonly ReadingSession[];
  onClose: () => void;
};

export function ShareBookJournalModal(props: JournalProps) {
  return props.visible ? <JournalShareContent key={props.book.id} {...props} /> : null;
}

function JournalShareContent({ visible, book, sessions, onClose }: JournalProps) {
  const { colors, darkTheme, isNight } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const readerName = useLibraryStore((state) => state.profile.name);

  const theme = useBookCardTheme(visible ? book : undefined);
  const [mode, setMode] = useState<Exclude<ShareImageMode, 'horizontal'>>('story');
  const format = mode === 'story' ? 'story' : 'feed';
  const [sortOrder, setSortOrder] = useState<BookJournalSortOrder>('chronological');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openSection, setOpenSection] = useState<AccordionSection | null>(null);
  const [cardReady, setCardReady] = useState(false);
  const [timedOutKey, setTimedOutKey] = useState('');
  const sharing = useShareExport('Não foi possível compartilhar o diário. Tente novamente.', onClose);
  const { error, setError } = sharing;
  const busy = sharing.busy;
  const cardRef = useRef<View>(null);
  const readinessKey = book.id;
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
    () => buildAllJournalTimelineItems(book, sessions, { includeSessions: true, sortOrder }),
    [book, sessions, sortOrder],
  );
  const capacity = getJournalTimelineCapacity(format, true);
  const validSelectedIds = useMemo(() => {
    const validSet = new Set(allEntries.map((item) => item.id));
    return selectedIds.filter((id) => validSet.has(id)).slice(0, capacity);
  }, [allEntries, selectedIds, capacity]);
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

  const sheetBg = isNight ? darkTheme.bg : colors.cream;
  const sheetText = isNight ? darkTheme.text : colors.ink;
  const sheetMuted = isNight ? darkTheme.textMuted : colors.muted;
  const sheetAccent = isNight ? darkTheme.selectionText : colors.sageDark;
  const groupBg = isNight ? darkTheme.surface : colors.paper;
  const pillActiveBg = isNight ? darkTheme.selection : colors.sageSoft;
  const borderColor = isNight ? darkTheme.border : colors.line;

  const sheetHeight = height * 0.98;
  const cardWidth = JOURNAL_SHARE_WIDTH;
  const cardHeight = JOURNAL_SHARE_HEIGHT[format];
  const targetPreviewHeight = Math.min(Math.round(sheetHeight * 0.56), 410);
  const scale = Math.min(1, (width - 48) / cardWidth, targetPreviewHeight / cardHeight);
  const scaledWidth = Math.round(cardWidth * scale);
  const scaledHeight = Math.round(cardHeight * scale);
  const readyToCapture = cardReady || forceReady;

  const timelineSummary = sortOrder === 'chronological' ? 'Início → Fim' : 'Recentes';
  const entriesSummary =
    validSelectedIds.length > 0 ? `${validSelectedIds.length} de ${capacity}` : 'Automático';

  const handleShare = async () => {
    if (!cardRef.current || !readyToCapture || busy) return;
    await sharing.share(() => captureRef(cardRef, { format: 'png', result: 'tmpfile', width: 1080, height: Math.round(1080 * cardHeight / cardWidth) }), { message: formatBookJournalShareMessage(book, summary, readerName), dialogTitle: 'Compartilhar diário de leitura' });
  };

  return (
    <LibrarySheet
      onDismiss={() => void sharing.onDismiss()}
      visible={visible && !sharing.hidden}
      fullHeight hasForm
      title="Compartilhar"
      onClose={() => { if (!busy) handleClose(); }}
      backgroundColor={sheetBg}
      textColor={sheetText}
      mutedColor={sheetMuted}
      footer={
        <View style={styles.shareActionBlock}>
          {error ? <DialogInlineError message={error} isNight={isNight} /> : null}
          <PrimaryButton
            label={busy ? 'Preparando...' : 'Compartilhar imagem'}
            loading={busy}
            disabled={busy || !readyToCapture}
            isNight={isNight}
            onPress={() => void handleShare()}
          />
        </View>
      }
    >
      <View style={styles.body}>
        <SegmentedTabs items={JOURNAL_FORMATS} selected={mode} isNight={isNight}
          accentColor={sheetAccent} mutedColor={sheetMuted} borderColor={borderColor}
          onSelect={next => { if (!busy && next !== 'horizontal') setMode(next); }} />
        <SessionThemes {...theme.controls} disabled={busy} />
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
                width: cardWidth,
                height: cardHeight,
                transform: [{ scale }],
                transformOrigin: 'top left',
              }}
            >
              <BookJournalShareCard
                ref={cardRef}
                book={book}
                sessions={sessions}
                readerName={readerName}
                format={format}
                theme={theme}
                sortOrder={sortOrder}
                includeSessions
                showStickers
                showStats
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
        {allEntries.length > 0 && <PaperSurface
          isNight={isNight}
          radius={radii.large}
          backgroundColor={groupBg}
          borderColor={borderColor}
        >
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
            </View>
          ) : null}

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
                      disabled={busy}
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
        </PaperSurface>}
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: 10,
    paddingTop: 4,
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
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: radii.medium,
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
