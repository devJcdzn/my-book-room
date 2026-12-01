import type { Book } from '@/src/types/book';

export type ReadingStats = {
  readerName: string;
  totalPagesRead: number;
  completedCount: number;
  readingCount: number;
  totalBooks: number;
  activeBook: Book | null;
  activeBookProgress: number;
  readingBooks: Book[];
};

export const computeReadingStats = (
  books: Book[],
  readerName = 'Leitor(a)',
  activeBookId?: string,
): ReadingStats => {
  const completedBooks = books.filter((b) => b.status === 'completed');
  const readingBooks = books.filter((b) => b.status === 'reading');

  const totalPagesRead = books.reduce((acc, b) => {
    if (b.status === 'completed') {
      return acc + (b.totalPages || 0);
    }
    return acc + Math.min(b.currentPage || 0, b.totalPages || 0);
  }, 0);

  const activeBook = books.find((b) => b.id === activeBookId && b.status === 'reading') ?? null;

  let activeBookProgress = 0;
  if (activeBook && activeBook.totalPages > 0) {
    if (activeBook.status === 'completed') {
      activeBookProgress = 100;
    } else {
      activeBookProgress = Math.min(
        100,
        Math.max(0, Math.round((activeBook.currentPage / activeBook.totalPages) * 100)),
      );
    }
  }

  return {
    readerName: readerName.trim() || 'Leitor(a)',
    totalPagesRead,
    completedCount: completedBooks.length,
    readingCount: readingBooks.length,
    totalBooks: books.length,
    activeBook,
    activeBookProgress,
    readingBooks,
  };
};

export const formatReadingStatsSummary = (stats: ReadingStats): string => {
  const lines = [
    `📚 Quarto de ${stats.readerName} · Nookly`,
    ``,
    `👤 ${stats.readerName}`,
    `📄 ${stats.totalPagesRead.toLocaleString('pt-BR')} páginas lidas`,
    `✨ ${stats.completedCount} ${stats.completedCount === 1 ? 'livro concluído' : 'livros concluídos'}`,
  ];

  if (stats.activeBook) {
    lines.push(
      `⏳ Lendo agora: "${stats.activeBook.title}" (${stats.activeBookProgress}% concluído)`,
    );
  }

  lines.push(``, `Construa seu hábito de leitura no Nookly ☕✨`);

  return lines.join('\n');
};

// View-shot returns absolute paths on iOS; native sharing requires a file URL.
export function shareFileUri(uri: string): string {
  if (uri.startsWith('file://') || uri.startsWith('content://')) return uri;
  if (uri.startsWith('/')) return `file://${uri}`;
  throw new Error('Arquivo de compartilhamento inválido.');
}

export async function captureShareImage(capture: () => Promise<string>, timeoutMs = 15000): Promise<string> {
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const image = Promise.resolve().then(capture).then(uri => {
    if (expired) void import('react-native-view-shot').then(({ releaseCapture }) => releaseCapture(uri)).catch(() => {});
    return uri;
  });
  try {
    return await Promise.race([image, new Promise<never>((_, reject) => {
      timer = setTimeout(() => { expired = true; reject(new Error('A imagem demorou para ficar pronta. Tente novamente.')); }, timeoutMs);
    })]);
  } finally {
    clearTimeout(timer);
  }
}

export const shareToInstagramOrSystem = async ({
  imageUri,
  message,
  mimeType = 'image/png',
  dialogTitle = 'Compartilhar quarto',
}: {
  imageUri?: string | null;
  mimeType?: 'image/png' | 'video/mp4';
  message?: string;
  dialogTitle?: string;
}): Promise<boolean> => {
  try {
    const title = dialogTitle;

    if (imageUri) {
      const uri = shareFileUri(imageUri);
      const { Platform, Share } = await import('react-native');
      if (Platform.OS === 'ios') {
        // Use the built-in file share API after dismissing our preview sheet.
        await Share.share({ url: uri, title }, { subject: title });
        return true;
      }
      const Sharing = await import('expo-sharing');
      if (!(await Sharing.isAvailableAsync())) {
        return false;
      }

      await Sharing.shareAsync(uri, {
        dialogTitle,
        mimeType,
        UTI: mimeType === 'video/mp4' ? 'public.mpeg-4' : 'public.png',
      });
      return true;
    }

    const { Share } = await import('react-native');
    const result = await Share.share({ message: message ?? '', title }, {
      dialogTitle,
      subject: title,
    });
    return result.action === Share.sharedAction;
  } catch (error) {
    console.warn('Erro ao compartilhar:', error);
    return false;
  }
};

export const canOpenInstagram = async (): Promise<boolean> => {
  try {
    const Linking = await import('expo-linking');
    const supported = await Linking.canOpenURL('instagram://app');
    return supported;
  } catch {
    return false;
  }
};
