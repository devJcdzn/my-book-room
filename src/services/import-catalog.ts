import { AppState } from 'react-native';
import { useLibraryStore } from '@/src/store/library-store';
import type { Book } from '@/src/types/book';
import { searchScannerBookSources } from './book-search';
import { bookSeriesService, extractSeriesSignal } from './book-series';
import { matchWorks } from './library-import';

async function enrich(book: Book, signal: AbortSignal) {
  const results = await searchScannerBookSources(
    {
      title: book.title,
      author: book.author === 'Autor desconhecido' ? undefined : book.author,
      isbn: book.isbn,
    },
    signal,
  );
  const matches = matchWorks(results).find(book);
  const match =
    matches.find((r) => book.isbn && r.isbn === book.isbn) ?? (matches.length === 1 ? matches[0] : undefined);
  if (!match) return;
  const hint = extractSeriesSignal({ title: match.title, subjects: match.subjects });
  const series =
    match.series ??
    (hint ? (await bookSeriesService.resolveBookCollection(match, signal))?.membership : undefined);
  const sameEdition = !book.isbn || match.isbn === book.isbn;
  const totalPages = book.totalPages || (sameEdition ? match.totalPages : 0) || 0;
  return {
    ...book,
    openLibraryWorkKey: match.workKey,
    openLibraryEditionKey: sameEdition ? match.editionKey : undefined,
    author: book.author === 'Autor desconhecido' ? match.author : book.author,
    authors:
      match.authors?.length && match.authors.length >= (book.authors?.length ?? 0)
        ? match.authors
        : book.authors,
    coverUrl: book.coverUrl ?? (sameEdition ? match.coverUrl : undefined),
    coverId: book.coverId ?? (sameEdition ? match.coverId : undefined),
    series: book.series ?? series,
    totalPages,
    currentPage: book.status === 'completed' ? totalPages : book.currentPage,
    pendingCatalog: undefined,
  };
}

// Keep only pending flags in the library. Resume on launch or when the app returns.
export function watchImportedBooks() {
  let timer: ReturnType<typeof setTimeout>;
  let controller: AbortController | undefined;
  let tried = new WeakSet<Book>();
  const updates = new Map<Book, Book>();
  const schedule = () => {
    if (controller) return;
    clearTimeout(timer);
    timer = setTimeout(run, 500);
  };
  async function run() {
    const state = useLibraryStore.getState();
    if (!state._hasHydrated || AppState.currentState === 'background') return;
    const batch = state.books.filter((b) => b.pendingCatalog && !tried.has(b)).slice(0, 2);
    if (!batch.length) return;
    const request = (controller = new AbortController());
    const timeout = setTimeout(() => request.abort(), 15000);
    await Promise.all(
      batch.map(async (b) => {
        tried.add(b);
        try {
          const enriched = await enrich(b, request.signal);
          if (enriched) updates.set(b, enriched);
        } catch {
          /* Retry on the next foreground transition. */
        }
      }),
    );
    clearTimeout(timeout);
    // A write serializes the entire library. Group results without increasing network concurrency.
    const remaining = state.books.some(b => b.pendingCatalog && !tried.has(b));
    if (!disposed && updates.size && (!remaining || updates.size >= 12)) {
      const current = useLibraryStore.getState();
      if (current.books.some(b => updates.has(b))) {
        useLibraryStore.setState({ books: current.books.map(b => updates.get(b) ?? b) });
      }
      updates.clear();
    }
    controller = undefined;
    if (!disposed) schedule();
  }
  let disposed = false;
  const unsubscribe = useLibraryStore.subscribe((s, old) => {
    if (s.books !== old.books || s._hasHydrated !== old._hasHydrated) schedule();
  });
  const listener = AppState.addEventListener('change', (s) => {
    if (s === 'active') {
      tried = new WeakSet<Book>();
      schedule();
    }
  });
  schedule();
  return () => {
    disposed = true;
    clearTimeout(timer);
    controller?.abort();
    unsubscribe();
    listener.remove();
  };
}
