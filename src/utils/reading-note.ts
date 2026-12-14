import type { ReadingEntry } from '@/src/types/book';

export const READING_NOTE_COLORS = ['#E8D8A5', '#DABECF', '#E7C7A7', '#C8D6BE', '#E6BDB2', '#C9D7D8'] as const;

export const READING_FOLDER_COLORS = [
  { id: 'blue', name: 'Azul', light: '#74BFD4', dark: '#3D90A8', text: '#163E4A', darkText: '#F2FAFC' },
  { id: 'green', name: 'Verde', light: '#86C492', dark: '#4F9967', text: '#1C4428', darkText: '#F1FAF3' },
  { id: 'plum', name: 'Ameixa', light: '#B594D6', dark: '#8864B0', text: '#382052', darkText: '#F8F2FC' },
  { id: 'rose', name: 'Rosa', light: '#E4989E', dark: '#C96670', text: '#581F25', darkText: '#FFF3F4' },
  { id: 'ochre', name: 'Ocre', light: '#EBC26B', dark: '#D19938', text: '#4F350C', darkText: '#FFF9EC' },
  { id: 'slate', name: 'Ardósia', light: '#8FAEC9', dark: '#5B82A8', text: '#203549', darkText: '#F3F7FB' },
] as const;

// Títulos antigos passam a fazer parte do texto, sem criar novos títulos.
export function getReadingNoteText(entry?: Pick<ReadingEntry, 'title' | 'text'>) {
  return [entry?.title?.trim(), entry?.text.trim()].filter(Boolean).join('\n\n');
}

export const readingNoteSearchKey = (value: string) =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLocaleLowerCase('pt-BR');

export function normalizeReadingNoteTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const tags = new Map<string, string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const tag = item.trim().replace(/\s+/g, ' ').slice(0, 32);
    const key = readingNoteSearchKey(tag);
    if (key && !tags.has(key)) tags.set(key, tag);
    if (tags.size === 12) break;
  }
  return [...tags.values()];
}
