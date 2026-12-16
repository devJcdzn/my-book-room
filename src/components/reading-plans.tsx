import { ReadingTimeline } from './reading-timeline';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MenuView } from '@expo/ui/community/menu';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/src/app-theme';
import { hasPlusAccess } from '@/src/config/features';
import { useReadingDay } from '@/src/hooks/use-reading-day';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { displayReadingDate } from '@/src/utils/reading-days';
import { planFeedback, planProgress } from '@/src/utils/reading-plan';
import { showAlert } from './app-dialog';
import { BookCover } from './book-cover';
import { useOpenPlus } from './plus-cta';
import { PrimaryButton } from './primary-button';
import { PaperSurface } from './paper-surface';

const edit = (bookId: string) => router.push({ pathname: '/reading-plan', params: { bookId } });

export function ReadingPlans({ book }: { book?: Book }) {
  const today = useReadingDay();
  const books = useLibraryStore(state => state.books);
  const plus = useCollectionPurchases(state => hasPlusAccess(state.plus));
  const openPlus = useOpenPlus();
  const [choosing, setChoosing] = useState(false);
  const { isNight, colors, darkTheme } = useAppTheme();
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const track = isNight ? darkTheme.selection : colors.sageSoft;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const heading = { color: ink, fontSize: 23, fontFamily: typography.editorial };
  const action = (label: string, onPress: () => void) => (
    <PrimaryButton label={label} onPress={onPress} tone="secondary" isNight={isNight} />
  );
  const divider = { borderTopWidth: StyleSheet.hairlineWidth, borderColor: isNight ? darkTheme.border : colors.lineSubtle, paddingTop: 10 };
  const invitation = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && controls.buttonPressed}>
      <PaperSurface isNight={isNight} backgroundColor={surface} style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 }}>
        <View style={{ backgroundColor: track, width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="calendar-outline" color={accent} size={21} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: ink, fontSize: 17, fontWeight: '600' }}>{label}</Text>
          <Text style={{ color: muted, lineHeight: 19 }}>Prazo, páginas ou tempo</Text>
        </View>
        <Ionicons name="chevron-forward" color={muted} size={18} />
      </PaperSurface>
    </Pressable>
  );
  const row = (item: Book, picker = false) => {
    const plan = item.readingPlan;
    const progress = plan && planProgress(plan, item, today);
    const manage = () => edit(item.id);
    const open = () => {
      if (!picker) return router.push({ pathname: '/book-progress', params: { bookId: item.id } });
      setChoosing(false);
      manage();
    };
    const status = progress?.status;
    const readingToday = status === 'today' || status === 'reached';
    const content = (
      <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {book ? <Text style={[heading, { flex: 1, fontSize: 19 }]}>Planejamento de leitura</Text> : (
            <Pressable accessibilityRole="button" onPress={open} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <BookCover bookId={item.id} color={item.coverColor} coverUrl={item.coverUrl} isbn={item.isbn} artwork={item.artwork} style={{ width: 38, height: 56, borderRadius: 4 }} />
              <Text numberOfLines={2} style={{ flex: 1, fontSize: 16, fontWeight: '600', color: ink }}>{item.title}</Text>
              <Ionicons name="chevron-forward" color={accent} size={18} />
            </Pressable>
          )}
          {plan && <MenuView style={{ width: 44, height: 44 }} colorScheme={isNight ? 'dark' : 'light'}
            actions={[
              { id: 'edit', title: plan.paused ? 'Retomar' : 'Editar' },
              ...(!plan.paused ? [{ id: 'pause', title: 'Pausar' }] : []),
              { id: 'delete', title: 'Excluir planejamento', attributes: { destructive: true } },
            ]}
            onPressAction={({ nativeEvent: { event } }) => {
              const save = useLibraryStore.getState().setReadingPlan;
              if (event === 'edit') manage();
              if (event === 'pause') save(item.id, { ...plan, paused: true });
              if (event === 'delete') showAlert('Excluir planejamento?', 'Seu progresso de leitura será mantido.', [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Excluir', style: 'destructive', onPress: () => save(item.id) },
              ]);
            }}>
            <View accessible accessibilityRole="button" accessibilityLabel="Opções do planejamento" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="ellipsis-horizontal" color={accent} size={22} />
            </View>
          </MenuView>}
        </View>
        {plan && progress && <>
          {readingToday ? <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
              <Text style={[heading, { fontSize: 32, color: accent }]}>{progress.done}</Text>
              <Text style={{ color: muted }}>de {progress.target} {progress.target === 1 ? 'página' : 'páginas'} hoje</Text>
            </View>
            <View accessible accessibilityRole="progressbar" accessibilityLabel="Meta de hoje"
              accessibilityValue={{ min: 0, max: progress.target, now: Math.min(progress.done, progress.target) }}
              style={{ height: 6, borderRadius: 3, backgroundColor: track }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: accent, width: `${Math.min(100, progress.done * 100 / progress.target)}%` }} />
            </View>
            <Text style={{ color: accent }}>{planFeedback(item, today)}</Text>
          </> : <Text style={{ color: ink }}>{status === 'free' ? 'Dia livre' : status === 'paused' ? 'Planejamento pausado'
            : status === 'finished' ? 'Todas as páginas lidas' : 'Escolha um novo prazo para continuar'}</Text>}
          {(readingToday || status === 'free') && (
            <ReadingTimeline key={today} compact plan={plan} today={today} remaining={progress.remaining} currentPage={item.currentPage} />
          )}
          {status !== 'paused' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="calendar-outline" size={15} color={muted} />
            <Text style={{ color: muted }}>Até {displayReadingDate(plan.deadline)}{plan.mode === 'time' ? ` · ${plan.minutes} min/dia` : ''}</Text>
          </View>}
          {status === 'expired' && action('Replanejar', manage)}
          {status === 'paused' && action('Retomar planejamento', manage)}
        </>}
      </>
    );
    return book ? <View style={[divider, { gap: 8 }]}>{content}</View> : (
      <PaperSurface key={item.id} isNight={isNight} backgroundColor={surface} radius={22} style={{ padding: 16, gap: 8 }}>
        {content}
      </PaperSurface>
    );
  };
  if (book) {
    if (book.totalPages && book.currentPage >= book.totalPages) return null;
    if (plus && book.readingPlan) return row(book);
    return (
      <Pressable accessibilityRole="button" onPress={plus ? () => edit(book.id) : openPlus}
        style={({ pressed }) => [divider, { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11 }, pressed && controls.buttonPressed]}>
        <Ionicons name="calendar-outline" color={accent} size={20} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: ink, fontWeight: '600', fontSize: 16 }}>Planejar leitura{plus ? '' : ' · Nookly+'}</Text>
          <Text style={{ color: muted, fontSize: 13 }}>Prazo, páginas ou tempo</Text>
        </View>
        <Ionicons name="chevron-forward" color={muted} size={17} />
      </Pressable>
    );
  }
  const reading = books.filter(b => b.status === 'reading' && (!b.totalPages || b.currentPage < b.totalPages));
  const planned = reading.filter(b => b.readingPlan && !b.readingPlan.paused);
  const due = (b: Book) => !!b.readingPlan && planProgress(b.readingPlan, b, today).status === 'today';
  const paused = reading.filter(b => b.readingPlan?.paused);
  const available = reading.filter(b => !b.readingPlan);
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={heading}>Leituras planejadas</Text>
      {!plus ? invitation('Planejar com Nookly+', openPlus) : <>
        {planned.sort((a,b) => Number(due(b)) - Number(due(a))).map(item => row(item))}
        {!!paused.length && <Text style={{ color: muted }}>Pausadas</Text>}
        {paused.map(item => row(item))}
        {!reading.length && <>
          <Text style={{ color: muted }}>Comece a ler um livro para planejar sua leitura.</Text>
          {action('Abrir biblioteca', () => router.navigate('/(tabs)/books'))}
        </>}
        {!!available.length && (!choosing && !planned.length && !paused.length
          ? invitation('Escolher livro', () => setChoosing(true))
          : action(choosing ? 'Cancelar escolha' : 'Planejar outro livro', () => setChoosing(!choosing)))}
        {choosing && available.map(item => row(item, true))}
      </>}
    </View>
  );
}
