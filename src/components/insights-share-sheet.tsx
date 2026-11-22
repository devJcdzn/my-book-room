import { resolveBookTexture } from '@/src/services/book-textures';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { LibrarySheet } from '@/src/components/library-sheet';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import type { Book, ReadingSession } from '@/src/types/book';
import { getReadingInsights, type InsightsPeriod } from '@/src/utils/reading-insights';
import { formatReadingDuration } from '@/src/utils/reading-session';

const palettes = [
  { name: 'Sálvia', light: '#536149', dark: '#D4E2C8', wash: '#E0E5DA', nightWash: '#364137' },
  { name: 'Azul', light: '#365A70', dark: '#BDD8E8', wash: '#DFEAF0', nightWash: '#293E4A' },
  { name: 'Ameixa', light: '#704C73', dark: '#E7C9E8', wash: '#ECE0EE', nightWash: '#48354A' },
  { name: 'Mel', light: '#795920', dark: '#F0D498', wash: '#F1E5CB', nightWash: '#483B29' },
] as const;
const periods = [{ id: 'week', label: 'Semana' }, { id: 'month', label: 'Mês' }, { id: 'year', label: 'Ano' }] as const;
const cardWidth = 320;
const cardHeight = cardWidth * 16 / 9;
const number = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const cardText = { allowFontScaling: false } as const;

export function InsightsShareSheet({ initialPeriod, initialOffset, sessions, books, night, onClose }: {
  initialPeriod: InsightsPeriod;
  initialOffset: number;
  sessions: readonly ReadingSession[];
  books: readonly Book[];
  night: boolean;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const [period, setPeriod] = useState(initialPeriod);
  const [offset, setOffset] = useState(initialOffset);
  const [tone, setTone] = useState<'light' | 'dark'>(night ? 'dark' : 'light');
  const [mode, setMode] = useState<'activity' | 'covers'>('activity');
  const [color, setColor] = useState(0);
  const [coverStates, setCoverStates] = useState<ReadonlyMap<string, 'ready' | 'failed'>>(() => new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const exporting = useRef(false);
  const card = useRef<View>(null);
  const { current, days, byDay, today, start, buckets } = useMemo(
    () => getReadingInsights(sessions, period, new Date(), offset), [sessions, period, offset],
  );
  const end = days.at(-1) ?? start;
  const completed = useMemo(() => books.filter(book => (book.completions ?? [])
    .some(item => item.date >= start && item.date <= end && item.date <= today)), [books, start, end, today]);
  const completedIds = new Set(completed.map(book => book.id));
  const periodBooks = useMemo(() => [...new Map([
    ...completed.map(book => [book.id, { id: book.id, title: book.title, url: book.coverUrl, color: book.coverColor }] as const),
    ...[...byDay.values()].flat().map(session => [session.bookId, {
      id: session.bookId, title: session.bookTitle, url: session.coverUrl, color: session.coverColor,
    }] as const),
  ]).values()], [completed, byDay]);
  const library = useMemo(() => new Map(books.map(book => [book.id, book])), [books]);
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';
  const featuredBooks = useMemo(() => periodBooks.slice(0, mode === 'covers' ? 6 : 3), [periodBooks, mode]);
  const [scans, setScans] = useState<{ books: typeof featuredBooks; urls: Map<string, string> }>();
  useEffect(() => {
    let live = true;
    void Promise.all(featuredBooks.map(async book => {
      const photo = library.get(book.id)?.artwork?.faces.cover;
      const uri = photo ? await resolveBookTexture(supabase, scope, photo).catch(() => undefined) ?? photo.localUri : undefined;
      return [book.id, uri] as const;
    })).then(entries => {
      if (live) setScans({ books: featuredBooks, urls: new Map(entries.flatMap(([id, uri]) => uri ? [[id, uri]] : [])) });
    });
    return () => { live = false; };
  }, [featuredBooks, library, scope]);
  const featured = featuredBooks.map(book => {
    const scan = scans?.books === featuredBooks ? scans.urls.get(book.id) : undefined;
    const fallback = library.get(book.id)?.coverUrl ?? book.url;
    return { ...book, url: scan && coverStates.get(scan) !== 'failed' ? scan : fallback };
  });
  const remainingCovers = periodBooks.length - featured.length;
  const ready = scans?.books === featuredBooks && featured.every(book => !book.url || coverStates.has(book.url));
  const monthLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const chartData = period === 'month'
    ? Array.from({ length: Math.ceil(buckets.length / 7) }, (_, index) => {
      const from = index * 7;
      const to = Math.min(from + 7, buckets.length);
      return { label: `${from + 1}–${to}`, pages: buckets.slice(from, to).reduce((sum, bucket) => sum + bucket.totalPages, 0) };
    })
    : buckets.map((bucket, index) => ({
      label: period === 'year' ? monthLabels[index] : String(Number(days[index].slice(-2))),
      pages: bucket.totalPages,
    }));
  const peakPages = Math.max(1, ...chartData.map(bucket => bucket.pages));
  const dark = tone === 'dark';
  const palette = palettes[color];
  const accent = dark ? palette.dark : palette.light;
  const wash = dark ? palette.nightWash : palette.wash;
  const ink = dark ? darkTheme.text : colors.ink;
  const muted = dark ? darkTheme.textMuted : colors.muted;
  const surface = dark ? darkTheme.surface : colors.paper;
  const sheetInk = night ? darkTheme.text : colors.ink;
  const sheetMuted = night ? darkTheme.textMuted : colors.muted;
  const actionText = night ? darkTheme.actionText : colors.paper;
  const sheetHeight = Math.round(height * 0.88);
  const scale = Math.min(1, (width - 46) / cardWidth, Math.max(150, sheetHeight - 355) / cardHeight);
  const first = new Date(`${start}T12:00:00`);
  const last = new Date(`${end}T12:00:00`);
  const shortMonth = (date: Date) =>
    new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(date).replace(/\.$/, '').toLowerCase();
  const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
  const rawLabel = period === 'week'
    ? `${sameMonth ? `${first.getDate()} – ${last.getDate()} de ${shortMonth(last)}.` : `${first.getDate()} de ${shortMonth(first)}. – ${last.getDate()} de ${shortMonth(last)}.`} · ${end.slice(0, 4)}`
    : first.toLocaleDateString('pt-BR', period === 'year' ? { year: 'numeric' } : { month: 'long', year: 'numeric' });
  const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
  const markCover = (url: string, failed = false) => {
    setCoverStates(previous => new Map(previous).set(url, failed ? 'failed' : 'ready'));
  };

  const share = async () => {
    if (!card.current || !ready || exporting.current) return;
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
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Retrospectiva de leitura' });
    } catch {
      setError('Não foi possível compartilhar a retrospectiva. Tente novamente.');
    } finally {
      if (uri) releaseCapture(uri);
      exporting.current = false;
      setBusy(false);
    }
  };

  return (
    <LibrarySheet visible height={sheetHeight} title="Retrospectiva" onClose={onClose}
      backgroundColor={night ? darkTheme.surface : colors.paper} textColor={sheetInk} mutedColor={sheetMuted}
      header={(
        <View style={styles.settings}>
          <SegmentedTabs items={periods} selected={period} isNight={night} onSelect={value => {
            if (value !== period) { setPeriod(value); setOffset(0); }
          }} />
          <View style={styles.navigation}>
            <Pressable accessibilityRole="button" accessibilityLabel="Período anterior" style={controls.iconButton}
              onPress={() => setOffset(value => value - 1)}>
              <Ionicons name="chevron-back" size={19} color={sheetInk} />
            </Pressable>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.period, { color: sheetInk }]}>{label}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Próximo período" disabled={offset === 0}
              style={[controls.iconButton, offset === 0 && controls.buttonDisabled]} onPress={() => setOffset(value => Math.min(0, value + 1))}>
              <Ionicons name="chevron-forward" size={19} color={sheetInk} />
            </Pressable>
          </View>
          <SegmentedTabs items={[
            { id: 'activity', label: 'Atividade', icon: 'grid-outline' },
            { id: 'covers', label: 'Capas', icon: 'book-outline' },
          ]} selected={mode} onSelect={setMode} isNight={night} />
          <View style={styles.customization}>
            <View style={styles.swatches}>
              {palettes.map((item, index) => (
                <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={item.name}
                  accessibilityState={{ selected: color === index }} onPress={() => setColor(index)} style={styles.swatch}>
                  <View style={[styles.dot, { backgroundColor: item.light }]}>
                    {color === index && <Ionicons name="checkmark" size={15} color={colors.paper} />}
                  </View>
                </Pressable>
              ))}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={dark ? 'Usar tema claro' : 'Usar tema escuro'}
              onPress={() => setTone(dark ? 'light' : 'dark')} style={[controls.iconButton, { backgroundColor: night ? darkTheme.selection : colors.sageSoft }]}>
              <Ionicons name={dark ? 'moon-outline' : 'sunny-outline'} size={21} color={sheetInk} />
            </Pressable>
          </View>
        </View>
      )}
      footer={(
        <View style={styles.footerActions}>
          {error ? <Text accessibilityRole="alert" style={{ color: night ? darkTheme.danger : colors.danger }}>{error}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy || !ready }} disabled={busy || !ready}
            onPress={() => void share()} style={({ pressed }) => [controls.button, styles.shareButton,
              { backgroundColor: night ? darkTheme.primary : colors.ink }, (busy || !ready) && controls.buttonDisabled, pressed && controls.buttonPressed]}>
            <Ionicons name="share-outline" size={19} color={actionText} />
            <Text style={[controls.buttonText, { color: actionText }]}>{busy ? 'Preparando…' : !ready ? 'Carregando capas…' : 'Compartilhar'}</Text>
          </Pressable>
        </View>
      )}>
      <View style={{ height: cardHeight * scale }}>
        <View style={[styles.scaledCard, { transform: [{ scale }] }]}>
          <View ref={card} collapsable={false} style={[styles.card, { backgroundColor: dark ? darkTheme.bg : colors.cream }]}>
            <View style={[styles.heading, { backgroundColor: wash }]}>
              <Text {...cardText} style={[styles.title, { color: accent }]}>Minha leitura</Text>
              <Text {...cardText} style={[styles.period, { color: accent }]}>{label}</Text>
            </View>
            <View style={styles.metrics}>
              {[
                [number(current.totalPages), 'Páginas'],
                [number(current.activity.size), 'Dias de leitura'],
                [number(completed.length), 'Conclusões'],
                [current.totalSeconds ? formatReadingDuration(current.totalSeconds) : '—', 'Tempo registrado'],
              ].map(([value, name]) => (
                <View key={name} style={[styles.metric, { backgroundColor: surface }]}>
                  <Text {...cardText} style={[styles.value, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
                  <Text {...cardText} style={{ color: muted, fontSize: 11 }}>{name}</Text>
                </View>
              ))}
            </View>
            {mode === 'activity' && (
              <View style={styles.rhythm}>
                <Text {...cardText} style={[styles.subtitle, { color: ink }]}>Ritmo de leitura</Text>
                <Text {...cardText} style={{ color: muted, fontSize: 11 }}>
                  {current.pagesPerHour ? `${number(current.pagesPerHour)} pág/h` : 'Sem ritmo registrado'} · {current.sessionCount} {current.sessionCount === 1 ? 'sessão' : 'sessões'}
                </Text>
                <View style={styles.chart}>
                  {chartData.map(({ label, pages }) => (
                    <View key={label} style={styles.barSlot}>
                      {pages > 0 && (
                        <Text {...cardText} numberOfLines={1} adjustsFontSizeToFit style={[styles.chartLabel, { color: accent }]}>{number(pages)}</Text>
                      )}
                      <View style={[styles.bar, { backgroundColor: pages ? accent : wash, height: Math.max(2, pages / peakPages * 42) }]} />
                      <Text {...cardText} style={[styles.chartLabel, { color: muted }]}>{label}</Text>
                    </View>
                  ))}
                </View>
                <Text {...cardText} style={{ color: muted, fontSize: 10 }}>
                  {period === 'year' ? 'Páginas por mês' : period === 'month' ? 'Páginas por faixa de dias' : 'Páginas por dia'}
                </Text>
              </View>
            )}
            {(mode === 'covers' || featured.length > 0) && (
              <View style={styles.coverSection}>
                {mode === 'covers' && <Text {...cardText} style={[styles.subtitle, { color: ink }]}>Livros do período</Text>}
                {featured.length ? (
                  <View style={styles.books}>
                    {featured.map((book, index) => (
                      <View key={book.id} style={[styles.cover, mode === 'activity' ? styles.smallCover
                        : featured.length <= 3 && styles.largeCover, { backgroundColor: book.color }]}>
                        {book.url && coverStates.get(book.url) !== 'failed'
                          ? <Image source={book.url} contentFit="cover" style={StyleSheet.absoluteFill}
                            onDisplay={() => markCover(book.url!)} onError={() => markCover(book.url!, true)} />
                          : <Text {...cardText} numberOfLines={3} style={styles.fallback}>{book.title}</Text>}
                        {mode === 'covers' && completedIds.has(book.id) && (
                          <View accessibilityLabel="Concluído no período" style={[styles.coverBadge, styles.completedBadge, { backgroundColor: accent }]}>
                            <Ionicons name="checkmark" size={11} color={dark ? darkTheme.bg : colors.paper} />
                          </View>
                        )}
                        {mode === 'covers' && remainingCovers > 0 && index === featured.length - 1 && (
                          <View style={[styles.coverBadge, styles.moreBadge, { backgroundColor: surface }]}>
                            <Text {...cardText} style={[styles.moreText, { color: ink }]}>+{number(remainingCovers)}</Text>
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                ) : <Text {...cardText} style={{ color: muted }}>Nenhum livro registrado neste período.</Text>}
              </View>
            )}
            <NooklyWatermark
              color={ink}
              mutedColor={muted}
              size={16}
              showDomain
              style={[styles.brandRow, { borderTopColor: wash }]}
            />
          </View>
        </View>
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  settings: { paddingBottom: 8, gap: 2 },
  navigation: { flexDirection: 'row', alignItems: 'center' },
  period: { flexShrink: 1, flexGrow: 1, textAlign: 'center', fontSize: 13, fontWeight: '600' },
  customization: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  swatches: { flexDirection: 'row', flexShrink: 1 },
  swatch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  footerActions: { paddingTop: 8, gap: 6 },
  shareButton: { flexDirection: 'row', gap: 8 },
  scaledCard: { position: 'absolute', left: '50%', marginLeft: -cardWidth / 2, transformOrigin: 'center top' },
  card: { width: cardWidth, height: cardHeight, padding: 17, gap: 11 },
  heading: { alignItems: 'center', borderRadius: radii.medium, padding: 14, gap: 4 },
  title: { fontFamily: typography.editorial, fontSize: 29 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  metric: { width: '48%', borderRadius: radii.medium, padding: 8, alignItems: 'center', gap: 2 },
  value: { fontFamily: typography.editorial, fontSize: 24 },
  rhythm: { gap: 4 },
  subtitle: { fontFamily: typography.editorial, fontSize: 19 },
  chart: { minHeight: 65, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  barSlot: { flex: 1, minWidth: 0, gap: 3 },
  bar: { borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  chartLabel: { fontSize: 8, textAlign: 'center', fontVariant: ['tabular-nums'] },
  coverSection: { flex: 1, gap: 10 },
  books: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', gap: 9 },
  cover: { width: 84, height: 116, borderRadius: radii.small, overflow: 'hidden', justifyContent: 'center' },
  smallCover: { width: 62, height: 88 },
  coverBadge: { position: 'absolute', right: 5, minHeight: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  completedBadge: { top: 5, width: 17 },
  moreBadge: { bottom: 5, paddingHorizontal: 5 },
  moreText: { fontSize: 10, fontWeight: '600' },
  largeCover: { width: 85, height: 132 },
  fallback: { color: colors.white, fontSize: 10, padding: 4, textAlign: 'center' },
  brandRow: { marginTop: 'auto', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 7 },
});
