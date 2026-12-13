import { TOUR } from '@/src/utils/onboarding';
import Ionicons from '@expo/vector-icons/Ionicons';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { showAlert, showMenu } from '@/src/components/app-dialog';
import { PrimaryButton } from '@/src/components/primary-button';
import { ScreenHeader } from '@/src/components/screen-header';
import { commitImportedBooks, deriveBookColor, useLibraryStore } from '@/src/store/library-store';
import {
  importChanges,
  parseLibrary,
  previewImports,
  type ImportMode,
  type Mapping,
  type Status,
} from '@/src/services/library-import';
import { controls, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { getReadingControlsPalette } from '@/src/utils/reading-session';

const STATUS_LABELS: Record<Status, string> = {
  reading: 'Lendo',
  completed: 'Lidos',
  'want-to-read': 'Quero ler',
};

const COLUMN_NAMES: Record<keyof Mapping, string> = {
  title: 'Título',
  author: 'Autor',
  pages: 'Páginas',
  isbn: 'ISBN',
  asin: 'ASIN',
  date: 'Conclusão',
  status: 'Status',
  rating: 'Avaliação',
  notes: 'Resenha',
  extra: 'Coautores',
};

const MODES: ImportMode[] = ['Mesclar', 'Substituir', 'Ignorar'];

const SOURCES = [
  {
    id: 'kindle',
    icon: 'book-outline' as const,
    title: 'Kindle',
    formats: 'HTML · TXT',
    description: 'Use o HTML das notas exportadas pelo aplicativo ou copie My Clippings.txt da pasta Documents por USB.',
  },
  {
    id: 'csv',
    icon: 'document-text-outline' as const,
    title: 'Outras bibliotecas',
    formats: 'CSV',
    description: 'Escolha o CSV do Goodreads, StoryGraph ou uma planilha com títulos. Para o Skoob, converta antes para CSV.',
  },
] as const;

type Preview = ReturnType<typeof parseLibrary>;

export default function LibraryImport() {
  const ambienceMode = useLibraryStore((s) => s.ambienceMode);
  const night = resolveAmbience(ambienceMode) === 'night';
  const palette = getReadingControlsPalette(night);
  const { bottom } = useSafeAreaInsets();
  const guided = useLibraryStore(
    (s) => s.onboardingStatus === 'in_progress' && s.onboardingStep === TOUR.library && s.onboardingAnswers.path === 'import',
  );
  const books = useLibraryStore((s) => s.books);

  const [raw, setRaw] = useState('');
  const [file, setFile] = useState<Preview>();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [mode, setMode] = useState<ImportMode>('Mesclar');
  const [batch, setBatch] = useState<Status>();
  const [mapping, setMapping] = useState(false);
  const [statuses, setStatuses] = useState<Record<number, Status>>({});
  const [links, setLinks] = useState<Record<number, string>>({});

  const choices = useMemo(() => previewImports(file?.rows ?? [], books), [file, books]);
  const selection = choices.map((item, i) => ({ ...item, selected: links[i] ?? item.selected }));
  const missing = selection.filter((c, i) => c.selected === 'new' && !c.row.status && !statuses[i]).length;
  const skipped = selection.filter((c) => !c.selected).length;
  const fresh = selection.filter((c) => c.selected === 'new').length;
  const existingCount = choices.length - fresh - skipped;
  const count = mode === 'Ignorar' ? fresh : choices.length - skipped;

  const tapHaptic = () => {
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
  };

  const reset = (next: Preview) => {
    setFile(next);
    setMode('Mesclar');
    setStatuses({});
    setLinks({});
    setBatch(undefined);
    setMapping(next.mapped.title === -1);
  };

  async function pick() {
    setLoading(true);
    try {
      const picked = await File.pickFileAsync({});
      if (picked.canceled) return;
      if (!/\.(csv|txt|html?)$/i.test(picked.result.name)) {
        throw Error('Escolha um arquivo CSV, TXT ou HTML.');
      }
      const source = await picked.result.text();
      const data = parseLibrary(source);
      if (!data.rows.length && !data.invalid) throw Error('O arquivo não contém registros.');
      setRaw(source);
      reset(data);
      setResult('');
    } catch (error) {
      showAlert(
        'Não foi possível abrir o arquivo',
        error instanceof Error ? error.message : 'Tente outro arquivo.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function confirm() {
    setLoading(true);
    try {
      const changes = importChanges(
        selection.map((item, i) =>
          item.selected === 'new' && statuses[i]
            ? { ...item, row: { ...item.row, status: statuses[i] } }
            : item,
        ),
        mode,
        batch ?? 'want-to-read',
        deriveBookColor,
      );
      await commitImportedBooks(books, changes).catch(() => {
        throw Error(
          'A biblioteca foi atualizada em memória. Tente salvar novamente antes de fechar o aplicativo.',
        );
      });
      setResult(changes.length === 1 ? '1 livro adicionado' : `${changes.length} livros adicionados`);
      setFile(undefined);
      setRaw('');
    } catch (e) {
      showAlert('Revise a importação', e instanceof Error ? e.message : 'Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  function statusMenu(i?: number) {
    tapHaptic();
    showMenu(
      'Status de leitura',
      (Object.keys(STATUS_LABELS) as Status[]).map((s) => ({
        text: STATUS_LABELS[s],
        selected: s === (i === undefined ? batch : (statuses[i] ?? batch)),
        onPress: () => (i === undefined ? setBatch(s) : setStatuses({ ...statuses, [i]: s })),
      })),
    );
  }

  const disabled = loading || (!!file && (!count || (!!missing && !batch) || mapping));
  const modeHint = mode === 'Mesclar'
    ? 'Completa dados ausentes e inclui notas novas.'
    : mode === 'Ignorar'
      ? 'Importa apenas livros novos.'
      : 'Atualiza os dados pelo arquivo preservando suas anotações no Nookly.';

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        title={file ? 'Revisar importação' : 'Importar biblioteca'}
        isNight={night}
        onBack={() => {
          if (guided && !result) useLibraryStore.getState().setOnboardingStep(TOUR.librarySetup);
          else if (guided) router.replace('/(tabs)/books');
          else router.back();
        }}
      />

      <FlatList
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        data={selection}
        keyExtractor={(_, i) => String(i)}
        ListHeaderComponent={
          <View style={styles.headerStack}>
            {!file ? (
              result ? (
                <View style={[styles.resultCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <View style={[styles.resultIconWrap, { backgroundColor: palette.selection }]}>
                    <Ionicons name="checkmark-circle" size={24} color={palette.accent} accessible={false} />
                  </View>
                  <Text style={[styles.editorialHeading, { color: palette.text, textAlign: 'center' }]}>
                    {result}
                  </Text>
                  <Text style={[styles.bodyCopy, { color: palette.muted, textAlign: 'center' }]}>
                    Os livros já estão na sua estante. Capas e detalhes serão completados aos poucos.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.introBlock}>
                    <Text style={[styles.editorialHeading, { color: palette.text }]}>
                      Traga suas leituras
                    </Text>
                    <Text style={[styles.bodyCopy, { color: palette.muted }]}>
                      Escolha um arquivo salvo no aparelho. Você revisa todos os livros antes de adicionar à estante.
                    </Text>
                  </View>

                  <View style={styles.sourcesList}>
                    {SOURCES.map((source) => (
                      <View
                        key={source.id}
                        style={[styles.sourceCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
                      >
                        <View style={styles.sourceTopRow}>
                          <View style={styles.sourceTitleGroup}>
                            <Ionicons name={source.icon} size={18} color={palette.accent} accessible={false} />
                            <Text style={[styles.sourceTitle, { color: palette.text }]}>{source.title}</Text>
                          </View>
                          <Text style={[styles.formatLabel, { color: palette.muted }]}>{source.formats}</Text>
                        </View>
                        <Text style={[styles.sourceCopy, { color: palette.muted }]}>
                          {source.description}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              )
            ) : (
              <View style={styles.reviewHeader}>
                <View style={styles.introBlock}>
                  <Text style={[styles.editorialHeading, { color: palette.text }]}>
                    {fresh} {fresh === 1 ? 'novo' : 'novos'} · {existingCount} {existingCount === 1 ? 'existente' : 'existentes'}
                  </Text>
                  {Boolean(skipped || file.invalid) ? (
                    <Text style={[styles.bodyCopy, { color: palette.muted }]}>
                      {skipped} pendentes{file.invalid ? ` · ${file.invalid} ${file.invalid === 1 ? 'linha inválida' : 'linhas inválidas'}` : ''}
                    </Text>
                  ) : null}
                  {file.invalid ? (
                    <Text style={[styles.captionCopy, { color: palette.muted }]}>
                      Confira as colunas abaixo. Linhas sem título serão ignoradas.
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.controlsCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      tapHaptic();
                      showMenu(
                        'Livros existentes',
                        MODES.map((m) => ({ text: m, selected: mode === m, onPress: () => setMode(m) })),
                      );
                    }}
                    style={({ pressed }) => [styles.controlRow, pressed && controls.buttonPressed]}
                  >
                    <View style={styles.controlCopy}>
                      <Text style={[styles.controlLabel, { color: palette.text }]}>Livros existentes</Text>
                      <Text style={[styles.captionCopy, { color: palette.muted }]}>{modeHint}</Text>
                    </View>
                    <View style={styles.controlValueGroup}>
                      <Text style={[styles.controlValue, { color: palette.accent }]}>{mode}</Text>
                      <Ionicons name="chevron-forward" size={16} color={palette.muted} accessible={false} />
                    </View>
                  </Pressable>

                  {missing > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => statusMenu()}
                      style={({ pressed }) => [
                        styles.controlRow,
                        styles.controlRowBorder,
                        { borderTopColor: palette.border },
                        pressed && controls.buttonPressed,
                      ]}
                    >
                      <View style={styles.controlCopy}>
                        <Text style={[styles.controlLabel, { color: palette.text }]}>
                          Status para {missing} {missing === 1 ? 'livro' : 'livros'}
                        </Text>
                        <Text style={[styles.captionCopy, { color: palette.muted }]}>
                          Obrigatório para itens sem status no arquivo
                        </Text>
                      </View>
                      <View style={styles.controlValueGroup}>
                        <Text style={[styles.controlValue, { color: palette.accent }]}>
                          {batch ? STATUS_LABELS[batch] : 'Escolher'}
                        </Text>
                        <Ionicons name="chevron-forward" size={16} color={palette.muted} accessible={false} />
                      </View>
                    </Pressable>
                  ) : null}

                  {file.columns.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        tapHaptic();
                        setMapping(!mapping);
                      }}
                      style={({ pressed }) => [
                        styles.controlRow,
                        styles.controlRowBorder,
                        { borderTopColor: palette.border },
                        pressed && controls.buttonPressed,
                      ]}
                    >
                      <Text style={[styles.controlLabel, { color: palette.text }]}>
                        {mapping ? 'Concluir associação de colunas' : 'Ajustar colunas do CSV'}
                      </Text>
                      <Ionicons
                        name={mapping ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={palette.muted}
                        accessible={false}
                      />
                    </Pressable>
                  ) : null}

                  {mapping ? (
                    <View style={[styles.mappingWrap, { borderTopColor: palette.border }]}>
                      {(Object.keys(COLUMN_NAMES) as (keyof Mapping)[]).map((k) => (
                        <Pressable
                          key={k}
                          accessibilityRole="button"
                          onPress={() => {
                            tapHaptic();
                            showMenu(
                              COLUMN_NAMES[k],
                              ['Sem coluna', ...file.columns].map((text, i) => ({
                                text,
                                selected: file.mapped[k] === i - 1,
                                onPress: () => {
                                  reset(parseLibrary(raw, { ...file.mapped, [k]: i - 1 }));
                                  setMapping(true);
                                },
                              })),
                            );
                          }}
                          style={({ pressed }) => [styles.mappingRow, pressed && controls.buttonPressed]}
                        >
                          <Text style={[styles.mappingKey, { color: palette.text }]}>{COLUMN_NAMES[k]}</Text>
                          <Text numberOfLines={1} style={[styles.mappingVal, { color: palette.accent }]}>
                            {file.columns[file.mapped[k]!] || 'Sem coluna'}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    onPress={pick}
                    style={({ pressed }) => [
                      styles.controlRow,
                      styles.controlRowBorder,
                      { borderTopColor: palette.border },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Text style={[styles.controlLabel, { color: palette.muted }]}>Escolher outro arquivo</Text>
                    <Ionicons name="folder-open-outline" size={16} color={palette.muted} accessible={false} />
                  </Pressable>
                </View>

                {skipped > 0 ? (
                  <Text style={[styles.captionCopy, { color: palette.muted }]}>
                    Toque em “Identificar edição” nos itens pendentes abaixo para incluí-los.
                  </Text>
                ) : null}
              </View>
            )}
          </View>
        }
        renderItem={({ item, index: i }) => {
          const { row, matches, selected } = item;
          const status = row.status ?? statuses[i] ?? batch;
          const review = matches.length > 0 && !item.selected;
          const editable = selected === 'new' && !row.status;
          const match = matches.find((b) => b.id === selected);
          return (
            <View style={[styles.bookItemRow, { borderTopColor: palette.border }]}>
              <View style={styles.bookItemMain}>
                <Text numberOfLines={2} style={[styles.bookItemTitle, { color: palette.text }]}>
                  {row.title}
                </Text>
                {row.author || row.readingEntries?.length ? (
                  <Text numberOfLines={1} style={[styles.captionCopy, { color: palette.muted }]}>
                    {[
                      row.author,
                      row.readingEntries?.length
                        ? `${row.readingEntries.length} ${row.readingEntries.length === 1 ? 'nota' : 'notas'}`
                        : null,
                    ].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </View>

              <View style={styles.bookItemActions}>
                {review ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      tapHaptic();
                      showMenu(row.title, [
                        ...matches.map((b) => ({
                          text: [b.author, b.isbn, b.firstPublishYear].filter(Boolean).join(' · '),
                          onPress: () => setLinks({ ...links, [i]: b.id }),
                        })),
                        { text: 'Criar novo livro', onPress: () => setLinks({ ...links, [i]: 'new' }) },
                        { text: 'Deixar de fora', onPress: () => setLinks({ ...links, [i]: '' }) },
                      ]);
                    }}
                    style={({ pressed }) => [
                      styles.inlinePill,
                      { backgroundColor: palette.selection },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Text style={[styles.inlinePillText, { color: palette.accent }]}>
                      {match ? `Vinculado · ${match.author}` : selected ? 'Novo livro' : 'Identificar edição'}
                    </Text>
                  </Pressable>
                ) : editable ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => statusMenu(i)}
                    style={({ pressed }) => [
                      styles.inlinePill,
                      { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: StyleSheet.hairlineWidth },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Text style={[styles.inlinePillText, { color: palette.accent }]}>
                      {status ? STATUS_LABELS[status] : 'Escolher status'}
                    </Text>
                    <Ionicons name="chevron-down" size={13} color={palette.accent} accessible={false} />
                  </Pressable>
                ) : (
                  <Text style={[styles.statusTag, { color: palette.muted }]}>
                    {match ? mode : status ? STATUS_LABELS[status] : 'Pendente'}
                  </Text>
                )}
              </View>
            </View>
          );
        }}
      />

      <View
        style={[
          styles.footer,
          {
            borderTopColor: palette.border,
            paddingBottom: Math.max(bottom, 14),
          },
        ]}
      >
        {result && !file ? (
          <PrimaryButton
            label={guided ? 'Ver meus livros' : 'Voltar à biblioteca'}
            isNight={night}
            onPress={() => router.replace('/(tabs)/books')}
          />
        ) : (
          <>
            <PrimaryButton
              label={file ? `Confirmar importação (${count})` : 'Escolher arquivo'}
              disabled={disabled}
              loading={loading}
              isNight={night}
              onPress={file ? confirm : pick}
            />
            {guided && !file ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  useLibraryStore.getState().setOnboardingAnswers({ path: 'resume' });
                  router.replace({ pathname: '/books/catalog', params: { from: 'onboarding', status: 'reading' } });
                }}
                style={({ pressed }) => [styles.secondaryAction, pressed && controls.buttonPressed]}
              >
                <Text style={[styles.secondaryActionLabel, { color: palette.muted }]}>
                  Prefiro adicionar um livro por vez
                </Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  headerStack: {
    paddingTop: 12,
    paddingBottom: 16,
    gap: 18,
  },
  introBlock: {
    gap: 6,
  },
  editorialHeading: {
    fontFamily: typography.editorial,
    fontSize: 28,
    lineHeight: 34,
  },
  bodyCopy: {
    fontSize: 15,
    lineHeight: 22,
  },
  captionCopy: {
    fontSize: 13,
    lineHeight: 18,
  },
  sourcesList: {
    gap: 12,
  },
  sourceCard: {
    padding: 16,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  sourceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sourceTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sourceTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 25,
  },
  formatLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  sourceCopy: {
    fontSize: 14,
    lineHeight: 20,
  },
  resultCard: {
    padding: 24,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  resultIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  reviewHeader: {
    gap: 16,
  },
  controlsCard: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  controlRow: {
    minHeight: 52,
    paddingHorizontal: 15,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  controlRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  controlCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  controlLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  controlValueGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  controlValue: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  mappingWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 15,
    paddingVertical: 8,
    gap: 2,
  },
  mappingRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  mappingKey: {
    fontSize: 14,
    fontWeight: '500',
  },
  mappingVal: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  bookItemRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    gap: 8,
  },
  bookItemMain: {
    gap: 2,
  },
  bookItemTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 21,
  },
  bookItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlinePill: {
    minHeight: 32,
    paddingHorizontal: 11,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inlinePillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  statusTag: {
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  secondaryAction: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionLabel: {
    fontSize: 14.5,
    fontWeight: '500',
  },
});
