import { postStart } from '@/src/services/community';
import { selectTourBook } from '@/src/components/onboarding-tour';
import { persistBookScan, useBookScan } from '@/src/services/book-scan';
import { bookCoverPalette as PALETTE, normalizeAsin } from '@/src/types/book-artwork';
import { isValidIsbn, normalizeIsbn } from '@/src/services/open-library';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BookCover } from '@/src/components/book-cover';
import { PrimaryButton } from '@/src/components/primary-button';
import { resolveAmbience } from '@/src/types/ambience';
import { bookCatalogClient } from '@/src/services/book-catalog';
import { extractCoverColor } from '@/src/services/cover-color';
import { deriveBookColor, useLibraryStore } from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';
import type { BookSearchResult } from '@/src/types/book';



export default function AddBookScreen() {
  const {
    from,
    scan,
    scanBookId,
    catalogAuthor,
    catalogCoverId,
    catalogCoverUrl,
    catalogEditionKey,
    catalogWorkKey,
    catalogYear,
    shelfId,
    status,
    query: initialQuery,
  } = useLocalSearchParams<{
    from?: string;
    scan?: string;
    scanBookId?: string;
    catalogAuthor?: string;
    catalogCoverId?: string;
    catalogCoverUrl?: string;
    catalogEditionKey?: string;
    catalogWorkKey?: string;
    catalogYear?: string;
    shelfId?: string;
    status?: string;
    query?: string;
  }>();
  const initialCatalogResult = useMemo<BookSearchResult | undefined>(() => {
    if (!catalogWorkKey || typeof initialQuery !== 'string') return undefined;
    const coverId = Number(catalogCoverId);
    const firstPublishYear = Number(catalogYear);
    return {
      workKey: catalogWorkKey,
      title: initialQuery,
      author: catalogAuthor || 'Autor desconhecido',
      ...(catalogEditionKey ? { editionKey: catalogEditionKey } : {}),
      ...(Number.isInteger(coverId) && coverId > 0 ? { coverId } : {}),
      ...(catalogCoverUrl ? { coverUrl: catalogCoverUrl } : {}),
      ...(Number.isInteger(firstPublishYear) && firstPublishYear > 0 ? { firstPublishYear } : {}),
    };
  }, [catalogAuthor, catalogCoverId, catalogCoverUrl, catalogEditionKey, catalogWorkKey, catalogYear, initialQuery]);

  const scanDraft = useBookScan(state => scan === '1' ? state.draft : undefined);
  const [useCatalogCover, setUseCatalogCover] = useState(false);
  const [customAsin, setCustomAsin] = useState(scanDraft?.asin ?? '');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const catalog = scanDraft?.catalog ?? initialCatalogResult;
  const scannedCover = !useCatalogCover ? scanDraft?.faces.cover?.uri : undefined;
  const previewCover = scannedCover ?? catalog?.coverUrl;
  const [focusedField, setFocusedField] = useState<"title" | "author" | "pages" | "isbn">();
  const [customTitle, setCustomTitle] = useState(catalog?.title ?? scanDraft?.title ?? (typeof initialQuery === 'string' ? initialQuery : ''));
  const [customAuthor, setCustomAuthor] = useState(
    catalog?.author === 'Autor desconhecido' ? scanDraft?.author ?? '' : catalog?.author ?? scanDraft?.author ?? '',
  );
  const [customIsbn, setCustomIsbn] = useState(scanDraft?.isbn ?? catalog?.isbn ?? '');
  const [titleTouched, setTitleTouched] = useState(false);
  const [pagesTouched, setPagesTouched] = useState(false);
  const scannedTarget = useLibraryStore(state => scanBookId ? state.books.find(book => book.id === scanBookId) : undefined);
  const [customPages, setCustomPages] = useState(scannedTarget?.totalPages || catalog?.totalPages ? String(scannedTarget?.totalPages ?? catalog?.totalPages) : '');
  const [customColor, setCustomColor] = useState(
    initialCatalogResult ? deriveBookColor(initialCatalogResult.workKey) : PALETTE[0].color,
  );

  const addOpenLibraryBook = useLibraryStore((state) => state.addOpenLibraryBook);
  const addCustomBook = useLibraryStore((state) => state.addCustomBook);
  const updateBookCoverColor = useLibraryStore((state) => state.updateBookCoverColor);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const isNight = resolveAmbience(ambienceMode) === 'night';
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const inputStyle = (field: typeof focusedField) => [
    styles.input, isNight && styles.darkInput, focusedField === field && { borderColor: accent },
  ];
  const shelfName = useLibraryStore(state => shelfId ? state.shelfNames[shelfId] : undefined);
  const parsedPages = Number(customPages);
  const validPages = Number.isInteger(parsedPages) && parsedPages >= 1 && parsedPages <= 99_999;
  const titleError = titleTouched && !customTitle.trim() ? 'Digite o título do livro.' : undefined;
  const pagesError = pagesTouched && !validPages ? 'Informe um total entre 1 e 99.999 páginas.' : undefined;
  const targetStatus = status === 'want-to-read' ? 'want-to-read' : 'reading';

  const isbn = isValidIsbn(customIsbn) ? normalizeIsbn(customIsbn) : undefined;
  const existing = useLibraryStore(state => scanDraft ? state.books.find(book =>
    (scanBookId ? book.id === scanBookId : (isbn && book.isbn && normalizeIsbn(book.isbn) === isbn)
    || (catalog?.editionKey && catalog.editionKey === book.openLibraryEditionKey)
    || (normalizeAsin(customAsin) && normalizeAsin(customAsin) === book.asin)
    || (!isbn && !catalog?.editionKey && catalog?.workKey && catalog.workKey === book.openLibraryWorkKey))) : undefined);
  const invalidIdentifiers = Boolean(scanDraft && ((customIsbn.trim() && !isbn) || (customAsin.trim() && !normalizeAsin(customAsin))));

  const handleAdd = async () => {
    if ((scanBookId && !existing) || (!existing && (!customTitle.trim() || !validPages)) || invalidIdentifiers || saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setSaveError('');
    const storageScope = useLibraryStore.persist.getOptions().name;
    try {
      const bookIdsBefore = new Set(useLibraryStore.getState().books.map(book => book.id));
      if (scanDraft) {
        const savedArtwork = await persistBookScan(scanDraft, useCatalogCover, existing?.artwork);
        const artwork = savedArtwork ?? { faces: {} };
        if (storageScope !== useLibraryStore.persist.getOptions().name) return;
        if (existing) {
          useLibraryStore.getState().updateBookArtwork(existing.id, { artwork, asin: customAsin,
            coverUrl: useCatalogCover ? catalog?.coverUrl : undefined });
        } else {
          addCustomBook({ title: customTitle, author: customAuthor, totalPages: parsedPages, coverColor: customColor,
            isbn, asin: customAsin, artwork, coverUrl: catalog?.coverUrl,
            openLibraryWorkKey: catalog?.workKey, openLibraryEditionKey: catalog?.editionKey }, shelfId, targetStatus);
        }
        useBookScan.setState({ draft: undefined });
      } else if (initialCatalogResult) {
        const catalogBook = {
          ...initialCatalogResult,
          title: customTitle.trim(),
          author: customAuthor.trim() || 'Autor desconhecido',
          totalPages: parsedPages,
        };
        addOpenLibraryBook(catalogBook, { shelfId, status: targetStatus });
        void bookCatalogClient.upsertBook({
          result: catalogBook,
          totalPagesSource: 'user',
          locale: catalogBook.locale,
        }).catch(() => undefined);
        if (catalogBook.coverUrl) {
          void extractCoverColor(catalogBook.coverUrl).then((color) => {
            if (color) updateBookCoverColor(catalogBook.workKey, color);
          });
        }
      } else {
        addCustomBook({
          title: customTitle.trim(),
          author: customAuthor.trim() || 'Autor desconhecido',
          coverColor: customColor,
          totalPages: parsedPages,
          ...(customIsbn.trim() ? { isbn: customIsbn.trim() } : {}),
        }, shelfId, targetStatus);
      }

      if (process.env.EXPO_OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const addedBook = useLibraryStore.getState().books.find(item => !bookIdsBefore.has(item.id));
      if (addedBook && selectTourBook(addedBook.id)) return;
      if (addedBook?.status === 'reading') void postStart(addedBook);
      if (from === 'onboarding') {
        if (!selectTourBook(existing?.id ?? initialCatalogResult?.workKey)) router.dismissTo('/(tabs)/books');
      } else if (scanDraft) {
        router.dismiss(2);
      } else {
        router.back();
      }
    } catch {
      setSaveError('Não foi possível salvar as fotos. Tente novamente.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  return (
    <FormScrollView
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={styles.content}
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={[styles.screen, isNight && styles.darkScreen]}
    >
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={[styles.title, isNight && styles.darkTitle]}>Adicionar livro</Text>
          <Text style={[styles.subtitle, isNight && styles.darkMuted]}>
            {scanDraft ? 'Revise os dados e as fotos do exemplar.' : initialCatalogResult ? 'Só falta informar o total de páginas.' : 'Cadastro manual'}
          </Text>
        </View>
        <Pressable
          accessibilityLabel="Fechar"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => router.back()}
          style={[styles.closeButton, isNight && styles.darkCloseButton]}
        >
          <Ionicons color={isNight ? darkTheme.text : colors.ink} name="close" size={20} />
        </Pressable>
      </View>

      <View style={[styles.coverSection, isNight && styles.darkForm]}>
        <View style={[styles.preview, isNight && styles.darkPreview]}>
          <BookCover
            color={initialCatalogResult ? deriveBookColor(initialCatalogResult.workKey) : customColor}
            coverUrl={previewCover}
            style={styles.previewCover}
          >
            {!previewCover && (
              <Text allowFontScaling={false} numberOfLines={4} style={styles.coverLabel}>{customTitle.trim() || 'Seu livro'}</Text>
            )}
          </BookCover>
          <View style={styles.previewCopy}>
            <Text numberOfLines={2} style={[styles.previewTitle, isNight && styles.darkTitle]}>{customTitle.trim() || 'Título do livro'}</Text>
            <Text numberOfLines={1} style={[styles.previewAuthor, isNight && styles.darkMuted]}>{customAuthor.trim() || 'Autor(a)'}</Text>
            <Text style={[styles.previewPages, isNight && styles.darkMuted]}>{customPages ? `${customPages} páginas` : 'Páginas a definir'}</Text>
          </View>
        </View>
        {scanDraft?.faces.cover && catalog?.coverUrl && (
          <PrimaryButton tone="secondary" label={useCatalogCover ? 'Usar minha foto' : 'Usar capa do catálogo'}
            onPress={() => setUseCatalogCover(value => !value)} isNight={isNight} />
        )}
        {!initialCatalogResult ? (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, isNight && styles.darkMuted]}>Cor da capa</Text>
            <View style={styles.palette}>
              {PALETTE.map(({ color, label }) => {
                const selected = customColor === color;
                return (
                  <Pressable
                    key={color}
                    accessibilityLabel={`Selecionar cor ${label}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setCustomColor(color);
                    }}
                    style={[styles.swatch, { backgroundColor: color }, selected && { borderWidth: 2, borderColor: accent }]}
                  >
                    {selected ? <View style={styles.swatchCheck}><Ionicons color={colors.ink} name="checkmark" size={15} accessible={false} /></View> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>

      <View style={[styles.form, isNight && styles.darkForm]}>
        <Text style={[styles.sectionTitle, isNight && styles.darkTitle]}>
          {initialCatalogResult ? 'Detalhes da edição' : 'Detalhes do livro'}
        </Text>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, isNight && styles.darkMuted]}>Título</Text>
          <AppTextInput
            autoCapitalize="sentences"
            accessibilityLabel="Título"
            invalid={Boolean(titleError)}
            onFocus={() => setFocusedField('title')}
            onBlur={() => { setFocusedField(undefined); setTitleTouched(true); }}
            keyboardAppearance={isNight ? 'dark' : 'light'}
            selectionColor={accent}
            onChangeText={setCustomTitle}
            placeholder="Ex.: Cem Anos de Solidão"
            placeholderTextColor={isNight ? darkTheme.textSubtle : colors.mutedLight}
            style={inputStyle('title')}
            value={customTitle}
          />
          <FieldError isNight={isNight} message={titleError} />
        </View>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, isNight && styles.darkMuted]}>Autor(a) · opcional</Text>
          <AppTextInput
            autoCapitalize="words"
            accessibilityLabel="Autor ou autora"
            onFocus={() => setFocusedField('author')}
            onBlur={() => setFocusedField(undefined)}
            keyboardAppearance={isNight ? 'dark' : 'light'}
            selectionColor={accent}
            onChangeText={setCustomAuthor}
            placeholder="Nome do autor"
            placeholderTextColor={isNight ? darkTheme.textSubtle : colors.mutedLight}
            style={inputStyle('author')}
            value={customAuthor}
          />
        </View>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, isNight && styles.darkMuted]}>Total de páginas</Text>
          <AppTextInput
            keyboardType="number-pad"
            maxLength={5}
            accessibilityLabel="Total de páginas"
            invalid={Boolean(pagesError)}
            onFocus={() => setFocusedField('pages')}
            onBlur={() => { setFocusedField(undefined); setPagesTouched(true); }}
            keyboardAppearance={isNight ? 'dark' : 'light'}
            selectionColor={accent}
            onChangeText={setCustomPages}
            placeholder="Ex.: 350"
            placeholderTextColor={isNight ? darkTheme.textSubtle : colors.mutedLight}
            style={inputStyle('pages')}
            value={customPages}
          />
          <FieldError isNight={isNight} message={pagesError} />
        </View>

        {!initialCatalogResult ? (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, isNight && styles.darkMuted]}>ISBN (opcional)</Text>
            <AppTextInput
              autoCapitalize="characters"
              autoCorrect={false}
              accessibilityLabel="ISBN opcional"
              onFocus={() => setFocusedField('isbn')}
              onBlur={() => setFocusedField(undefined)}
              keyboardAppearance={isNight ? 'dark' : 'light'}
              selectionColor={accent}
              onChangeText={setCustomIsbn}
              placeholder="Ex.: 9780140328721"
              placeholderTextColor={isNight ? darkTheme.textSubtle : colors.mutedLight}
              style={inputStyle('isbn')}
              value={customIsbn}
            />
          </View>
        ) : null}
        {scanDraft && <View style={styles.fieldGroup}>
          <Text style={[styles.label, isNight && styles.darkMuted]}>ASIN (opcional)</Text>
          <AppTextInput accessibilityLabel="ASIN" autoCapitalize="characters" autoCorrect={false}
            value={customAsin} onChangeText={setCustomAsin} style={inputStyle(undefined)} />
          {catalog?.editionKey && <Text style={[styles.destination, isNight && styles.darkMuted]}>Edição: {catalog.editionKey}</Text>}
          {existing && <Text style={[styles.destination, isNight && styles.darkMuted]}>Aplicar as fotos ao exemplar já salvo: {existing.title}</Text>}
        </View>}
        <FieldError isNight={isNight} message={saveError || (invalidIdentifiers ? 'Confira o ISBN e o ASIN antes de salvar.' : undefined)} />
        {shelfName ? <Text style={[styles.destination, isNight && styles.darkMuted]}>Destino: {shelfName}</Text> : null}
        <PrimaryButton loading={saving} disabled={invalidIdentifiers || Boolean(scanBookId && !existing) || (!existing && (!customTitle.trim() || !validPages))}
          label={existing ? 'Aplicar ao exemplar' : 'Salvar na prateleira'} onPress={() => void handleAdd()}
          isNight={isNight} />
      </View>
    </FormScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  darkScreen: { backgroundColor: darkTheme.bg },
  content: { gap: 18, padding: 20, paddingBottom: 44 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 4 },
  headerCopy: { flex: 1, gap: 4 },
  title: { color: colors.ink, fontFamily: typography.editorial, fontSize: 24 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  closeButton: { ...controls.iconButton, backgroundColor: colors.softFill },
  darkCloseButton: { backgroundColor: darkTheme.surfaceElevated },
  coverSection: { padding: 14, gap: 12, backgroundColor: colors.paper, borderRadius: radii.large, borderCurve: 'continuous' },
  form: { gap: 18, padding: 18, borderRadius: radii.large, borderCurve: 'continuous', backgroundColor: colors.paper },
  darkForm: { backgroundColor: darkTheme.surface },
  sectionTitle: { color: colors.ink, fontFamily: typography.editorial, fontSize: 19 },
  fieldGroup: { gap: 7 },
  label: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  input: { ...controls.input, borderRadius: radii.medium, borderCurve: 'continuous', borderColor: colors.line, color: colors.ink, backgroundColor: colors.paper },
  darkInput: { color: darkTheme.text, borderColor: darkTheme.inputBorder, backgroundColor: darkTheme.inputBg },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  swatch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.full },
  swatchCheck: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 14, borderCurve: 'continuous', backgroundColor: colors.softFill },
  darkPreview: { backgroundColor: darkTheme.surfaceElevated },
  previewCover: { width: 84, height: 126, borderRadius: radii.small, borderCurve: 'continuous', justifyContent: 'center', padding: 8 },
  coverLabel: { color: colors.ink, backgroundColor: colors.paper, borderRadius: 4, overflow: 'hidden', padding: 4, fontFamily: typography.editorial, fontSize: 12, textAlign: 'center' },
  previewCopy: { flex: 1, gap: 4 },
  previewTitle: { color: colors.ink, fontFamily: typography.editorial, fontSize: 20 },
  previewAuthor: { color: colors.muted, fontSize: 13 },
  previewPages: { color: colors.muted, fontSize: 12 },
  destination: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  darkTitle: { color: darkTheme.text },
  darkMuted: { color: darkTheme.textMuted },
});
