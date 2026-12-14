import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { ScreenHeader } from '@/src/components/screen-header';
import { TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
import { bookSeriesService } from '@/src/services/book-series';
import { authorKey as nameKey, matchWorks } from '@/src/services/library-import';
import { deriveBookColor, useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import type { Book, BookSearchResult } from '@/src/types/book';
import { cleanAuthorBio, formatAuthorLifespan, getAuthorInitials } from '@/src/utils/author-bio';

type Works = Awaited<ReturnType<typeof bookSeriesService.getAuthorMoreWorks>>;

type AuthorProfileInfo = {
  bio?: string;
  photo?: number;
  birthDate?: string;
  deathDate?: string;
  aliases: string[];
  key: string;
};

async function fetchAuthorProfile(
  name: string,
  key: string | undefined,
  signal: AbortSignal,
): Promise<AuthorProfileInfo | undefined> {
  const read = async (path: string) => {
    const r = await fetch(`https://openlibrary.org/${path}`, { signal });
    if (!r.ok) throw Error();
    return r.json();
  };
  let resolvedKey = key;
  if (!resolvedKey) {
    const { docs } = await read(`search/authors.json?q=${encodeURIComponent(name)}&limit=5`);
    resolvedKey =
      docs?.find((d: { name: string }) => nameKey(d.name) === nameKey(name))?.key ??
      docs?.[0]?.key;
  }
  if (!resolvedKey || !/^OL\d+A$/.test(resolvedKey)) return undefined;
  const author = await read(`authors/${resolvedKey}.json`);
  const rawBio = typeof author.bio === 'string' ? author.bio : author.bio?.value;
  return {
    bio: cleanAuthorBio(rawBio),
    photo: typeof author.photos?.[0] === 'number' && author.photos[0] > 0 ? author.photos[0] : undefined,
    birthDate: typeof author.birth_date === 'string' ? author.birth_date : undefined,
    deathDate: typeof author.death_date === 'string' ? author.death_date : undefined,
    aliases: [author.name, ...(author.alternate_names ?? [])].filter(Boolean) as string[],
    key: resolvedKey,
  };
}

export default function AuthorScreen() {
  const { colors, darkTheme, isNight, reading: palette } = useAppTheme();
  const styles = useStyles();
  const { name = '', authorKey } = useLocalSearchParams<{ name: string; authorKey?: string }>();
  const insets = useSafeAreaInsets();
  const books = useLibraryStore((s) => s.books);

  const [info, setInfo] = useState<AuthorProfileInfo>();
  const [photoFailed, setPhotoFailed] = useState(false);
  const [works, setWorks] = useState<Works>();
  const [bioExpanded, setBioExpanded] = useState(false);
  const [showAllOther, setShowAllOther] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    if (!name || name === 'Autor desconhecido') return;
    fetchAuthorProfile(name, authorKey, signal)
      .then((data) => {
        if (!signal.aborted) {
          setPhotoFailed(false);
          setInfo(data);
        }
      })
      .catch(() => {});
    bookSeriesService
      .getAuthorMoreWorks({ author: name, signal })
      .then((data) => {
        if (!signal.aborted) setWorks(data);
      })
      .catch(() => {
        if (!signal.aborted) setWorks({ collections: [], books: [] });
      });
    return () => controller.abort();
  }, [name, authorKey]);

  const aliases = useMemo(
    () => new Set([name, ...(info?.aliases ?? [])].filter(Boolean).map(nameKey)),
    [name, info?.aliases],
  );
  const key = authorKey || info?.key;

  const localBooks = useMemo(
    () =>
      books.filter((book) =>
        (book.authors?.length ? book.authors : [{ name: book.author, key: undefined }]).some((a) =>
          key && a.key ? key === a.key : aliases.has(nameKey(a.name)),
        ),
      ),
    [books, key, aliases],
  );

  const readCount = useMemo(
    () => localBooks.filter((b) => b.status === 'completed').length,
    [localBooks],
  );
  const rated = useMemo(
    () => localBooks.flatMap((b) => (b.rating ? [b.rating] : [])),
    [localBooks],
  );
  const averageRating = rated.length
    ? (rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1).replace('.', ',')
    : undefined;
  const totalPagesRead = useMemo(
    () =>
      localBooks.reduce(
        (sum, b) => sum + (b.status === 'completed' ? b.totalPages : Math.max(0, b.currentPage)),
        0,
      ),
    [localBooks],
  );

  const seriesList = useMemo(() => {
    const map = new Map<string, { id: string; title: string; localMatches: Book[] }>();
    for (const c of works?.collections ?? []) {
      map.set(c.id, { id: c.id, title: c.title, localMatches: [] });
    }
    for (const b of localBooks) {
      if (!b.series) continue;
      const existing = map.get(b.series.collectionId) ?? {
        id: b.series.collectionId,
        title: b.series.title,
        localMatches: [],
      };
      if (!existing.localMatches.some((item) => item.id === b.id)) {
        existing.localMatches.push(b);
      }
      map.set(b.series.collectionId, existing);
    }
    return [...map.values()];
  }, [works?.collections, localBooks]);

  const otherWorks = useMemo(() => {
    const catalogBooks = works?.books;
    if (!catalogBooks) return undefined;
    const known = matchWorks(books);
    return catalogBooks.filter(
      (b) => !known.find(b).length && !books.some((x) => x.openLibraryWorkKey === b.workKey),
    );
  }, [works, books]);

  const visibleOtherWorks = showAllOther ? otherWorks : otherWorks?.slice(0, 6);
  const lifespan = formatAuthorLifespan(info?.birthDate, info?.deathDate);
  const initials = getAuthorInitials(name);
  const photoUri = info?.photo && !photoFailed
    ? `https://covers.openlibrary.org/a/id/${info.photo}-M.jpg`
    : undefined;
  const hasLongBio = Boolean(info?.bio && info.bio.length > 220);

  const subtleBorder = isNight ? darkTheme.borderSubtle : colors.line;
  const progressTrack = isNight ? darkTheme.bg : colors.softFill;

  const tapHaptic = () => {
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
  };

  const openPreviewBook = (b: BookSearchResult) => {
    tapHaptic();
    router.push({
      pathname: '/book-progress',
      params: {
        preview: 'true',
        status: 'want-to-read',
        workKey: b.workKey,
        author: b.author,
        title: b.title,
        editionKey: b.editionKey,
        coverUrl: b.coverUrl,
        coverId: b.coverId,
        isbn: b.isbn,
        totalPages: b.totalPages,
      },
    });
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader title="Autor" isNight={isNight} onBack={() => router.back()} />

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Author Portrait Hero */}
        <View style={styles.hero}>
          <View
            style={[
              styles.portraitRing,
              {
                backgroundColor: palette.surface,
                borderColor: subtleBorder,
              },
            ]}
          >
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                contentFit="cover"
                onError={() => setPhotoFailed(true)}
                style={styles.portraitImage}
              />
            ) : (
              <View style={[styles.portraitFallback, { backgroundColor: palette.selection }]}>
                <Text style={[styles.portraitInitials, { color: palette.accent }]}>{initials}</Text>
              </View>
            )}
          </View>

          <Text accessibilityRole="header" style={[styles.authorName, { color: palette.text }]}>
            {name || 'Autor desconhecido'}
          </Text>
          {lifespan ? (
            <Text style={[styles.lifespan, { color: palette.muted }]}>{lifespan}</Text>
          ) : null}
        </View>

        {/* Clean 3-column reading summary strip */}
        {localBooks.length > 0 ? (
          <View style={[styles.statsCard, { backgroundColor: palette.surface }, tactileReliefStyle(isNight, { borderColor: subtleBorder })]}>
            <TactileTopSheen isNight={isNight} />
            <View style={styles.statCell}>
              <Text style={[styles.statValue, { color: palette.text }]}>{localBooks.length}</Text>
              <Text numberOfLines={1} style={[styles.statLabel, { color: palette.muted }]}>
                {localBooks.length === 1 ? 'Na estante' : 'Na estante'}
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: subtleBorder }]} />
            <View style={styles.statCell}>
              <Text style={[styles.statValue, { color: readCount > 0 ? palette.accent : palette.text }]}>
                {readCount}
              </Text>
              <Text numberOfLines={1} style={[styles.statLabel, { color: palette.muted }]}>
                {readCount === 1 ? 'Concluído' : 'Concluídos'}
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: subtleBorder }]} />
            <View style={styles.statCell}>
              <Text style={[styles.statValue, { color: palette.text }]}>
                {averageRating ? `${averageRating} ★` : totalPagesRead.toLocaleString('pt-BR')}
              </Text>
              <Text numberOfLines={1} style={[styles.statLabel, { color: palette.muted }]}>
                {averageRating ? 'Nota média' : 'Páginas lidas'}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Clean, formatted biography card */}
        {info?.bio ? (
          <View style={[styles.bioCard, { backgroundColor: palette.surface }, tactileReliefStyle(isNight, { borderColor: subtleBorder })]}>
            <TactileTopSheen isNight={isNight} />
            <Text
              numberOfLines={bioExpanded ? undefined : 4}
              style={[styles.bioText, { color: palette.text }]}
            >
              {info.bio}
            </Text>
            <View style={styles.bioFooter}>
              {hasLongBio ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    tapHaptic();
                    setBioExpanded((prev) => !prev);
                  }}
                  style={({ pressed }) => [styles.bioToggle, pressed && controls.buttonPressed]}
                >
                  <Text style={[styles.bioToggleLabel, { color: palette.accent }]}>
                    {bioExpanded ? 'Mostrar menos' : 'Ler mais'}
                  </Text>
                </Pressable>
              ) : <View />}
              <Text style={[styles.bioAttribution, { color: palette.muted }]}>Open Library</Text>
            </View>
          </View>
        ) : null}

        {/* Books in user's library */}
        {localBooks.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>
                Na sua biblioteca
              </Text>
              <Text style={[styles.sectionCount, { color: palette.muted }]}>
                {localBooks.length} {localBooks.length === 1 ? 'livro' : 'livros'}
              </Text>
            </View>
            <View style={[styles.groupedCard, { backgroundColor: palette.surface }, tactileReliefStyle(isNight, { borderColor: subtleBorder })]}>
              <TactileTopSheen isNight={isNight} />
              {localBooks.map((book, index) => {
                const isCompleted = book.status === 'completed';
                const isWant = book.status === 'want-to-read';
                const progressRatio = book.totalPages > 0
                  ? Math.min(1, Math.max(0, (isCompleted ? book.totalPages : book.currentPage) / book.totalPages))
                  : 0;
                const progressPct = Math.round(progressRatio * 100);
                const statusCopy = isCompleted
                  ? `Concluído${book.rating ? ` · ${book.rating} ★` : ''}`
                  : isWant
                    ? `Quero ler${book.totalPages ? ` · ${book.totalPages} págs` : ''}`
                    : book.totalPages > 0
                      ? `Lendo · ${book.currentPage} de ${book.totalPages} (${progressPct}%)`
                      : 'Em leitura';

                return (
                  <View key={book.id}>
                    {index > 0 ? <View style={[styles.rowDivider, { backgroundColor: subtleBorder }]} /> : null}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        tapHaptic();
                        router.push({ pathname: '/book-progress', params: { bookId: book.id } });
                      }}
                      style={({ pressed }) => [styles.libraryRow, pressed && controls.buttonPressed]}
                    >
                      <BookCover
                        bookId={book.id}
                        color={book.coverColor}
                        coverUrl={book.coverUrl}
                        artwork={book.artwork}
                        style={styles.libraryCover}
                      />
                      <View style={styles.libraryCopy}>
                        <Text numberOfLines={2} style={[styles.libraryBookTitle, { color: palette.text }]}>
                          {book.title}
                        </Text>
                        <Text numberOfLines={1} style={[styles.libraryBookMeta, { color: isCompleted ? palette.accent : palette.muted }]}>
                          {statusCopy}
                        </Text>
                        {!isWant && book.totalPages > 0 ? (
                          <View style={[styles.progressTrack, { backgroundColor: progressTrack }]}>
                            <View
                              style={[
                                styles.progressFill,
                                { backgroundColor: palette.accent, width: `${progressPct}%` },
                              ]}
                            />
                          </View>
                        ) : null}
                      </View>
                      <Ionicons name="chevron-forward" size={17} color={palette.muted} accessible={false} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Collections / Series */}
        {seriesList.length > 0 ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>
              Coleções
            </Text>
            <View style={[styles.groupedCard, { backgroundColor: palette.surface }, tactileReliefStyle(isNight, { borderColor: subtleBorder })]}>
              <TactileTopSheen isNight={isNight} />
              {seriesList.map((seriesItem, index) => {
                const previews = seriesItem.localMatches.slice(0, 3);
                const subtitle = seriesItem.localMatches.length > 0
                  ? `${seriesItem.localMatches.length} ${seriesItem.localMatches.length === 1 ? 'livro' : 'livros'} na sua estante`
                  : 'Ver ordem e títulos da coleção';
                return (
                  <View key={seriesItem.id}>
                    {index > 0 ? <View style={[styles.rowDivider, { backgroundColor: subtleBorder }]} /> : null}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        tapHaptic();
                        router.push({
                          pathname: '/book-collection',
                          params: {
                            collectionId: seriesItem.id,
                            seriesTitle: seriesItem.title,
                            author: name,
                            title: seriesItem.title,
                          },
                        });
                      }}
                      style={({ pressed }) => [styles.collectionRow, pressed && controls.buttonPressed]}
                    >
                      {previews.length > 0 ? (
                        <View style={styles.collectionCovers}>
                          {previews.map((b, idx) => (
                            <View
                              key={b.id}
                              style={[
                                styles.collectionMiniWrap,
                                {
                                  marginLeft: idx === 0 ? 0 : -12,
                                  zIndex: previews.length - idx,
                                  borderColor: palette.surface,
                                },
                              ]}
                            >
                              <BookCover
                                bookId={b.id}
                                color={b.coverColor}
                                coverUrl={b.coverUrl}
                                artwork={b.artwork}
                                style={styles.collectionMiniCover}
                              />
                            </View>
                          ))}
                        </View>
                      ) : (
                        <View style={[styles.collectionEmblem, { backgroundColor: palette.selection }]}>
                          <Ionicons name="layers-outline" size={20} color={palette.accent} accessible={false} />
                        </View>
                      )}
                      <View style={styles.collectionCopy}>
                        <Text numberOfLines={2} style={[styles.collectionTitle, { color: palette.text }]}>
                          {seriesItem.title}
                        </Text>
                        <Text numberOfLines={1} style={[styles.collectionMeta, { color: palette.muted }]}>
                          {subtitle}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={17} color={palette.muted} accessible={false} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Other works discovery */}
        {name !== 'Autor desconhecido' ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>
                Outras obras
              </Text>
              {otherWorks && otherWorks.length > 0 ? (
                <Text style={[styles.sectionCount, { color: palette.muted }]}>
                  {otherWorks.length} {otherWorks.length === 1 ? 'título' : 'títulos'}
                </Text>
              ) : null}
            </View>

            {!works ? (
              <View style={[styles.loadingCard, { backgroundColor: palette.surface, borderColor: subtleBorder }]}>
                <ActivityIndicator size="small" color={palette.accent} />
                <Text style={[styles.loadingText, { color: palette.muted }]}>Buscando catálogo...</Text>
              </View>
            ) : visibleOtherWorks && visibleOtherWorks.length > 0 ? (
              <View style={styles.otherWorksWrap}>
                <View style={styles.catalogGrid}>
                  {visibleOtherWorks.map((book) => (
                    <Pressable
                      key={book.workKey}
                      accessibilityRole="button"
                      onPress={() => openPreviewBook(book)}
                      style={({ pressed }) => [styles.catalogTile, pressed && controls.buttonPressed]}
                    >
                      <View style={styles.catalogCoverShadow}>
                        <BookCover
                          color={deriveBookColor(book.workKey)}
                          coverUrl={book.coverUrl}
                          style={styles.catalogCover}
                        >
                          {!book.coverUrl ? (
                            <Text numberOfLines={4} style={styles.catalogCoverFallback}>
                              {book.title}
                            </Text>
                          ) : null}
                        </BookCover>
                      </View>
                      <Text numberOfLines={2} style={[styles.catalogTitle, { color: palette.text }]}>
                        {book.title}
                      </Text>
                      {book.firstPublishYear ? (
                        <Text numberOfLines={1} style={[styles.catalogYear, { color: palette.muted }]}>
                          {book.firstPublishYear}
                        </Text>
                      ) : null}
                    </Pressable>
                  ))}
                </View>

                {otherWorks && otherWorks.length > 6 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      tapHaptic();
                      setShowAllOther((prev) => !prev);
                    }}
                    style={({ pressed }) => [
                      styles.moreWorksButton,
                      { backgroundColor: palette.surface, borderColor: subtleBorder },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Text style={[styles.moreWorksLabel, { color: palette.accent }]}>
                      {showAllOther ? 'Mostrar menos' : `Ver todas as ${otherWorks.length} obras`}
                    </Text>
                    <Ionicons
                      name={showAllOther ? 'chevron-up' : 'chevron-down'}
                      size={15}
                      color={palette.accent}
                      accessible={false}
                    />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={[styles.emptyWorksCard, { backgroundColor: palette.surface, borderColor: subtleBorder }]}>
                <Text style={[styles.emptyWorksText, { color: palette.muted }]}>
                  Nenhuma outra obra catalogada disponível no momento.
                </Text>
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 20,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  portraitRing: {
    width: 98,
    height: 98,
    borderRadius: 49,
    padding: 3,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
    boxShadow: '0px 8px 20px rgba(24, 17, 12, 0.14)',
  },
  portraitImage: {
    width: '100%',
    height: '100%',
    borderRadius: 46,
  },
  portraitFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portraitInitials: {
    fontFamily: typography.editorial,
    fontSize: 30,
  },
  authorName: {
    fontFamily: typography.editorial,
    fontSize: 31,
    lineHeight: 37,
    textAlign: 'center',
  },
  lifespan: {
    fontSize: 13,
    letterSpacing: 0.3,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  statValue: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 12,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  bioCard: {
    padding: 16,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  bioText: {
    fontSize: 14.5,
    lineHeight: 22,
  },
  bioFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bioToggle: {
    paddingVertical: 2,
  },
  bioToggleLabel: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  bioAttribution: {
    fontSize: 11.5,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 28,
  },
  sectionCount: {
    fontSize: 13,
  },
  groupedCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 80,
  },
  libraryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  libraryCover: {
    width: 52,
    height: 78,
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  libraryCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  libraryBookTitle: {
    fontSize: 15.5,
    fontWeight: '600',
    lineHeight: 20,
  },
  libraryBookMeta: {
    fontSize: 13,
    lineHeight: 18,
  },
  progressTrack: {
    height: 3.5,
    borderRadius: radii.full,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  collectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  collectionCovers: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 46,
  },
  collectionMiniWrap: {
    borderRadius: 5,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  collectionMiniCover: {
    width: 30,
    height: 45,
    borderRadius: 3,
  },
  collectionEmblem: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  collectionTitle: {
    fontSize: 15.5,
    fontWeight: '600',
    lineHeight: 20,
  },
  collectionMeta: {
    fontSize: 13,
  },
  otherWorksWrap: {
    gap: 14,
  },
  catalogGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  catalogTile: {
    width: '30.8%',
    gap: 6,
  },
  catalogCoverShadow: {
    borderRadius: 7,
    boxShadow: '0px 4px 10px rgba(20, 14, 10, 0.14)',
  },
  catalogCover: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 7,
    borderCurve: 'continuous',
    justifyContent: 'center',
    padding: 6,
  },
  catalogCoverFallback: {
    fontFamily: typography.editorial,
    fontSize: 11,
    textAlign: 'center',
    padding: 4,
    borderRadius: 3,
    backgroundColor: colors.paper,
    color: colors.ink,
  },
  catalogTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
  },
  catalogYear: {
    fontSize: 11.5,
  },
  moreWorksButton: {
    minHeight: 44,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  moreWorksLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  loadingCard: {
    paddingVertical: 22,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
  },
  emptyWorksCard: {
    padding: 16,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyWorksText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
}));
