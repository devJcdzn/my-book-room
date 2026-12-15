import Papa from 'papaparse';
import { Parser } from 'htmlparser2';
import type { Book, BookStatus, ReadingEntry } from '@/src/types/book';
import { isValidIsbn, normalizeIsbn } from './open-library';

export type Status = Exclude<BookStatus, 'completing'>;
export type ImportRow = Pick<
  Book,
  'title' | 'author' | 'isbn' | 'asin' | 'rating' | 'notes' | 'completedOn' | 'authors' | 'totalPages'
> & {
  status?: Status;
  readingEntries?: ReadingEntry[];
};
export type ImportMode = 'Mesclar' | 'Substituir' | 'Ignorar';
const normalized = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const unknown = 'Autor desconhecido';
export const authorKey = (s: string) => normalized(s.replace(/^([^,]+),\s*(.+)$/, '$2 $1')).replace(/ /g, '');
const hash = (s: string) => {
  let a = 17,
    b = 31;
  for (let i = 0; i < s.length; i++) {
    a = (Math.imul(a, 31) + s.charCodeAt(i)) | 0;
    b = (Math.imul(b, 131) + s.charCodeAt(i)) | 0;
  }
  return a.toString(36) + '_' + b.toString(36);
};

const dateKey = (raw: string) => {
  const parts = raw.split(/[./-]/);
  if (parts.length !== 3) return;
  const [y, m, d] = (parts[0].length === 4 ? parts : parts.reverse()).map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y > 999 && date <= new Date() && date.getUTCDate() === d && date.getUTCMonth() === m - 1)
    return date.toISOString().slice(0, 10);
};

const fields = {
  title: ['title', 'titulo', 'livro', 'book title'],
  author: ['author', 'authors', 'autor', 'autores', 'author l f'],
  isbn: ['isbn13', 'isbn uid', 'isbn'],
  asin: ['asin'],
  pages: ['number of pages', 'pages', 'paginas', 'total de paginas'],
  status: ['exclusive shelf', 'read status', 'status', 'situacao', 'estante'],
  date: ['date read', 'last date read', 'data de leitura', 'conclusao'],
  rating: ['my rating', 'star rating', 'rating', 'nota', 'avaliacao'],
  notes: ['my review', 'review', 'resenha', 'notas'],
  extra: ['additional authors', 'coautores'],
};
export type Mapping = Partial<Record<keyof typeof fields, number>>;
const statuses: Record<string, Status> = {
  'to read': 'want-to-read',
  'quero ler': 'want-to-read',
  'currently reading': 'reading',
  reading: 'reading',
  lendo: 'reading',
  read: 'completed',
  lido: 'completed',
  completed: 'completed',
  concluido: 'completed',
};

export async function readLibraryFile(file: { uri: string; name: string; text(): Promise<string> }) {
  // Android document providers can return an opaque ID instead of the original filename.
  const fromProvider = file.uri.startsWith('content://');
  const unsupported = 'Escolha um arquivo CSV, TXT ou HTML.';
  if (!fromProvider && !/\.(csv|txt|html?)$/i.test(file.name)) throw Error(unsupported);

  const source = await file.text().catch((error) => {
    if (!fromProvider) throw error;
    throw Error('Não foi possível ler o documento. Salve uma cópia em Downloads e selecione o arquivo novamente.');
  });
  if (source.includes('\0') || source.startsWith('%PDF-') || source.startsWith('PK\x03\x04')) {
    throw Error(unsupported);
  }
  const data = parseLibrary(source);
  if (!data.rows.length && !data.invalid) throw Error('O arquivo não contém registros.');
  // An unknown single column still needs the manual title mapping before import.
  return { source, data };
}

export function parseLibrary(raw: string, mapping: Mapping = {}) {
  const input = raw.replace(/^\uFEFF/, '').trim();
  const rows: ImportRow[] = [];
  let invalid = 0;
  const columns: string[] = [];
  const mapped: Mapping = {};
  if ((/={8,}/.test(input) && /\n-\s/.test(input)) || /^<(?:!doctype|html|head|div|\?xml)/i.test(input)) {
    const grouped = new Map<string, ImportRow>();
    const seen = new Set<string>();
    const add = (title: string, author: string, meta: string, text: string) => {
      if (!title || !text) {
        invalid++;
        return;
      }
      const key = normalized(title) + '|' + authorKey(author);
      const row = grouped.get(key) ?? { title, author: author || unknown, totalPages: 0, readingEntries: [] };
      const position = normalized(meta).match(
        /(?:loc(?:ation)?|posicao|pos|pagina|page|localizacao)\s*(\d+)/,
      )?.[1];
      const kind = /\b(note|nota|anotacao)\b/.test(normalized(meta)) ? 'Nota' : 'Destaque';
      const id = 'kindle:' + hash([key, kind, position, text.replace(/\s+/g, ' ')].join('|'));
      if (seen.has(id)) return;
      seen.add(id);
      const label = /page|pagina/.test(normalized(meta)) ? 'Página' : 'Posição';
      row.readingEntries!.push({
        id,
        title: kind + (position ? ' · ' + label + ' ' + position : ''),
        text,
        createdAt: new Date().toISOString(),
        isFavorite: false,
      });
      grouped.set(key, row);
    };
    if (input.startsWith('<')) {
      let title = '',
        author = '',
        meta = '',
        field = '',
        value = '',
        depth = 0;
      const parser = new Parser({
        onopentag(tag, attrs) {
          if (depth) {
            depth++;
            if (tag === 'br') value += '\n';
            return;
          }
          const match = attrs.class?.match(/\b(bookTitle|authors|noteHeading|noteText)\b/i);
          if (match) {
            field = match[1].toLowerCase();
            value = '';
            depth = 1;
          }
        },
        ontext(t) {
          if (depth) value += t;
        },
        onclosetag() {
          if (!depth || --depth) return;
          const v = value.trim();
          if (field === 'booktitle') title = v;
          if (field === 'authors') author = v;
          if (field === 'noteheading') meta = v;
          if (field === 'notetext') add(title, author, meta, v);
        },
      });
      parser.end(input);
    } else
      for (const block of input.split(/^={8,}\s*$/m)) {
        if (!block.trim()) continue;
        const [header, meta = '', ...body] = block.trim().split(/\r?\n/);
        const author = header.match(/\(([^()]*)\)\s*$/)?.[1] ?? '';
        if (!meta.startsWith('-') || /bookmark|marcador/i.test(meta)) {
          invalid++;
          continue;
        }
        add(header.replace(/\s*\([^()]*\)\s*$/, '').trim(), author, meta, body.join('\n').trim());
      }
    rows.push(...grouped.values());
    if (!rows.length) throw Error('Nenhum destaque encontrado. Confira se o arquivo é do Kindle.');
  } else {
    const separator = /^sep=([,;\t])(?:\r\n?|\n)/i.exec(input);
    const csv = Papa.parse<string[]>(input.slice(separator?.[0].length ?? 0), {
      delimiter: separator?.[1],
      skipEmptyLines: 'greedy',
      delimitersToGuess: [',', ';', '\t'],
    });
    if (csv.errors.some((e) => e.type === 'Quotes')) throw Error('Confira as aspas e as colunas do CSV.');
    columns.push(...(csv.data.shift() ?? []));
    const names = columns.map(normalized);
    for (const key of Object.keys(fields) as (keyof Mapping)[]) {
      mapped[key] = mapping[key] ?? fields[key].map((n) => names.indexOf(n)).find((i) => i >= 0) ?? -1;
    }
    for (const cells of csv.data) {
      const get = (k: keyof Mapping) => cells[mapped[k]!]?.trim() ?? '';
      const title = get('title');
      if (!title || cells.length !== columns.length) {
        invalid++;
        continue;
      }
      const rawAuthor = get('author');
      const authors = [
        ...(names[mapped.author!] === 'authors' ? rawAuthor.split(',') : [rawAuthor]),
        ...get('extra').split(','),
      ]
        .map((name) => ({ name: name.trim() }))
        .filter((a) => a.name);
      const code =
        get('isbn').replace(/[="]/g, '') || cells[names.indexOf('isbn')]?.replace(/[="]/g, '') || '';
      const asin = get('asin') || code;
      const pages = Number(get('pages')),
        rating = Number(get('rating').replace(',', '.'));
      const completedOn = dateKey(get('date'));
      const label = normalized(get('status'));
      const status = Object.hasOwn(statuses, label) ? statuses[label] : completedOn ? 'completed' : undefined;
      rows.push({
        title,
        author: authors[0]?.name || unknown,
        authors,
        totalPages: Number.isInteger(pages) && pages > 0 && pages <= 99999 ? pages : 0,
        isbn: isValidIsbn(code) ? normalizeIsbn(code) : undefined,
        asin: /^[a-z0-9]{10}$/i.test(asin) && !isValidIsbn(code) ? asin.toUpperCase() : undefined,
        status,
        completedOn: status === 'completed' ? completedOn : undefined,
        rating: rating > 0 && rating <= 5 ? Math.max(1, Math.round(rating)) : undefined,
        notes: get('notes') || undefined,
      });
    }
  }
  return { rows, invalid, columns, mapped };
}

type Identity = Pick<Book, 'isbn' | 'asin' | 'title' | 'author'>;
export function matchWorks<T extends Identity>(books: readonly T[]) {
  const byCode = new Map<string, T[]>(),
    byTitle = new Map<string, T[]>();
  function add(book: T) {
    const title = normalized(book.title);
    byTitle.set(title, [...(byTitle.get(title) ?? []), book]);
    for (const code of [book.isbn, book.asin])
      if (code) {
        const key = normalizeIsbn(code);
        byCode.set(key, [...(byCode.get(key) ?? []), book]);
      }
  }
  books.forEach(add);
  function find(row: Identity) {
    const codes = [row.isbn, row.asin].flatMap((c) => (c ? (byCode.get(normalizeIsbn(c)) ?? []) : []));
    if (codes.length) return [...new Set(codes)];
    const candidates = byTitle.get(normalized(row.title)) ?? [];
    return candidates.filter(
      (b) =>
        b.author === unknown ||
        row.author === unknown ||
        !b.author ||
        authorKey(b.author) === authorKey(row.author),
    );
  }
  return { add, find };
}

export function previewImports(rows: ImportRow[], books: Book[]) {
  const library = matchWorks(books),
    batch = matchWorks<ImportRow>([]);
  const unique: ImportRow[] = [];
  for (const row of rows) {
    const matches = batch.find(row);
    if (
      matches.length === 1 &&
      ((row.author !== unknown && row.author === matches[0].author) ||
        (row.isbn && row.isbn === matches[0].isbn))
    ) {
      const target = matches[0];
      target.readingEntries = [...(target.readingEntries ?? []), ...(row.readingEntries ?? [])];
      continue;
    }
    const copy = { ...row };
    batch.add(copy);
    unique.push(copy);
  }
  return unique.map((row) => {
    const matches = library.find(row);
    const existing = matches.length === 1 ? matches[0] : undefined;
    const ambiguous =
      !!matches.length &&
      (!existing ||
        ((row.author === unknown || existing.author === unknown) &&
          !(row.isbn && row.isbn === existing.isbn) &&
          !(row.asin && row.asin === existing.asin)));
    return { row, matches, selected: ambiguous ? undefined : (existing?.id ?? 'new') };
  });
}
export type Choice = ReturnType<typeof previewImports>[number];

export function importChanges(
  choices: Choice[],
  mode: ImportMode,
  fallback: Status,
  color: (id: string) => string,
) {
  const updates = new Map<string, Book>();
  for (const { selected, row, matches } of choices) {
    if (!selected) continue;
    const existing = updates.get(selected) ?? matches.find((b) => b.id === selected);
    if (selected !== 'new' && !existing) throw Error('O livro selecionado mudou. Revise a identificação.');
    if (existing && mode === 'Ignorar') continue;
    const id =
      existing?.id ??
      'import:' + hash(JSON.stringify([row.title, row.author, row.isbn, row.asin, Date.now(), updates.size]));
    const previous = existing ?? updates.get(id);
    const replace = mode === 'Substituir';
    const status = previous && !replace ? previous.status : (row.status ?? previous?.status ?? fallback);
    const sameEdition =
      previous && ((row.isbn && row.isbn === previous.isbn) || (row.asin && row.asin === previous.asin));
    const totalPages =
      replace && sameEdition && row.totalPages >= (previous?.currentPage ?? 0) && row.totalPages
        ? row.totalPages
        : previous?.totalPages || row.totalPages;
    const entries = new Map<string, ReadingEntry>();
    for (const item of [...(previous?.readingEntries ?? []), ...(row.readingEntries ?? [])])
      if (!entries.has(item.id)) entries.set(item.id, item);
    const book: Book = previous
      ? { ...previous }
      : {
          id,
          source: 'manual',
          title: row.title,
          author: row.author,
          authors: row.authors,
          isbn: row.isbn,
          asin: row.asin,
          coverColor: color(id),
          status,
          totalPages,
          currentPage: 0,
          pendingCatalog: true,
        };
    if (book.author === unknown && row.author !== unknown) {
      book.author = row.author;
      book.authors = row.authors;
    }
    if (!book.authors?.length && row.authors?.length && book.author === row.author)
      book.authors = row.authors;
    if (status !== 'completed' && book.completedOn) {
      if (!book.completions?.length)
        book.completions = [{ id: 'legacy', date: book.completedOn, rating: book.rating, notes: book.notes }];
      book.completedOn = undefined;
      book.currentPage = 0;
    }
    if (!book.isbn && !book.asin && !book.openLibraryEditionKey && !book.totalPages) {
      book.isbn = row.isbn;
      book.asin = row.asin;
    }
    if (replace || !book.rating) book.rating = row.rating ?? book.rating;
    if (replace || !book.notes) book.notes = row.notes ?? book.notes;
    if (status === 'completed' && row.completedOn && (replace || !book.completedOn)) {
      const history = book.completions ?? [];
      book.completions = [
        ...history.filter((c) => c.date !== book.completedOn && c.date !== row.completedOn),
        { id: 'import:' + row.completedOn, date: row.completedOn, rating: book.rating, notes: book.notes },
      ];
      book.completedOn = row.completedOn;
    }
    updates.set(id, {
      ...book,
      totalPages,
      status,
      currentPage: status === 'completed' ? totalPages : book.currentPage,
      readingEntries: [...entries.values()],
    });
  }
  return [...updates.values()];
}
