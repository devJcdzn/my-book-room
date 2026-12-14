import assert from 'node:assert/strict';
import test from 'node:test';
import { Platform, Share } from 'react-native';

import {
  captureRoomSnapshot,
  clearRoomSnapshotCache,
  getLastCapturedRoomUri,
  registerRoomSnapshotHandler,
  setLastCapturedRoomUri,
} from '../src/services/room-snapshot-service';
import {
  computeReadingStats,
  formatReadingStatsSummary,
} from '../src/services/share-room';
import type { Book } from '../src/types/book';

const mockBook = (overrides: Partial<Book> = {}): Book => ({
  id: 'b-1',
  source: 'manual',
  title: 'Dom Casmurro',
  author: 'Machado de Assis',
  totalPages: 256,
  currentPage: 128,
  status: 'reading',
  coverColor: '#4A6B82',
  notes: '',
  rating: 0,
  ...overrides,
});

test('computeReadingStats lida com lista vazia com valores padrão e sem divisão por zero', () => {
  const stats = computeReadingStats([], '');
  assert.equal(stats.readerName, 'Leitor(a)');
  assert.equal(stats.totalPagesRead, 0);
  assert.equal(stats.completedCount, 0);
  assert.equal(stats.readingCount, 0);
  assert.equal(stats.totalBooks, 0);
  assert.equal(stats.activeBook, null);
  assert.equal(stats.activeBookProgress, 0);
});

test('computeReadingStats soma corretamente páginas de livros concluídos e em leitura', () => {
  const books: Book[] = [
    mockBook({ id: '1', status: 'completed', totalPages: 300, currentPage: 150 }), // soma 300
    mockBook({ id: '2', status: 'reading', totalPages: 200, currentPage: 50 }),     // soma 50
    mockBook({ id: '3', status: 'completing', totalPages: 400, currentPage: 10 }), // soma 10
  ];

  const stats = computeReadingStats(books, 'Clarice');
  assert.equal(stats.readerName, 'Clarice');
  assert.equal(stats.completedCount, 1);
  assert.equal(stats.readingCount, 1);
  assert.equal(stats.totalBooks, 3);
  assert.equal(stats.totalPagesRead, 300 + 50 + 10);
});

test('computeReadingStats seleciona o livro ativo e calcula porcentagem de progresso', () => {
  const b1 = mockBook({ id: '1', title: 'Livro A', status: 'reading', totalPages: 200, currentPage: 100 });
  const b2 = mockBook({ id: '2', title: 'Livro B', status: 'reading', totalPages: 300, currentPage: 75 });
  const books = [b1, b2];

  // Especificando activeBookId
  const statsA = computeReadingStats(books, 'Jean', '1');
  assert.equal(statsA.activeBook?.id, '1');
  assert.equal(statsA.activeBookProgress, 50);
  assert.equal(statsA.readingBooks.length, 2);
  assert.equal(statsA.readingBooks[0].id, '1');
  assert.equal(statsA.readingBooks[1].id, '2');

  // Sem um livro escolhido para a mesa, não presume qual está ativo.
  const statsDefault = computeReadingStats(books, 'Jean');
  assert.equal(statsDefault.activeBook, null);
  assert.equal(statsDefault.activeBookProgress, 0);
  assert.equal(statsDefault.readingBooks.length, 2);
});

test('formatReadingStatsSummary gera texto descritivo elegante em português', () => {
  const book = mockBook({ title: 'Memórias Póstumas', author: 'Machado de Assis', totalPages: 200, currentPage: 100, status: 'reading' });
  const stats = computeReadingStats([book], 'Jean', 'b-1');
  const summary = formatReadingStatsSummary(stats);

  assert.ok(summary.includes('📚 Quarto de Jean · Nookly'));
  assert.ok(summary.includes('Jean'));
  assert.ok(summary.includes('Memórias Póstumas'));
  assert.ok(summary.includes('50% concluído'));
  assert.ok(summary.includes('Nookly ☕✨'));
});

test('room-snapshot-service registra handler e gerencia snapshots', async () => {
  clearRoomSnapshotCache();
  assert.equal(getLastCapturedRoomUri(), null);
  assert.equal(getLastCapturedRoomUri('day'), null);
  assert.equal(getLastCapturedRoomUri('night'), null);

  registerRoomSnapshotHandler(async (options) => {
    if (options?.ambience === 'night') return 'file:///tmp/room-night.png';
    return 'file:///tmp/room-day.png';
  });

  const dayUri = await captureRoomSnapshot({ ambience: 'day' });
  assert.equal(dayUri, 'file:///tmp/room-day.png');
  assert.equal(getLastCapturedRoomUri('day'), 'file:///tmp/room-day.png');
  assert.equal(getLastCapturedRoomUri('night'), null); // Não vaza o snapshot do dia para a noite!

  const nightUri = await captureRoomSnapshot({ ambience: 'night' });
  assert.equal(nightUri, 'file:///tmp/room-night.png');
  assert.equal(getLastCapturedRoomUri('night'), 'file:///tmp/room-night.png');

  // Limpa o handler e testa uso do cache por ambiente
  registerRoomSnapshotHandler(null);
  const cachedDayUri = await captureRoomSnapshot({ ambience: 'day' });
  assert.equal(cachedDayUri, 'file:///tmp/room-day.png');

  clearRoomSnapshotCache();
  assert.equal(getLastCapturedRoomUri('day'), null);
  assert.equal(getLastCapturedRoomUri('night'), null);
});

test('cleanup de uma sala antiga não remove a captura da sala remontada', async () => {
  clearRoomSnapshotCache();
  const releaseOld = registerRoomSnapshotHandler(async () => 'file:///old.png');
  const releaseCurrent = registerRoomSnapshotHandler(async () => 'file:///current.png');
  releaseOld();
  assert.equal(await captureRoomSnapshot(), 'file:///current.png');
  releaseCurrent();
  clearRoomSnapshotCache();
  assert.equal(await captureRoomSnapshot(), null);
});

test('Stories animados usam o renderizador mesmo quando há um PNG em cache', async () => {
  const cached = 'file:///still.png';
  const frames: string[] = [];
  setLastCapturedRoomUri(cached, 'night');
  const release = registerRoomSnapshotHandler(async options => {
    await options?.animation?.appendFrame('file:///frame.png', 0);
    return null;
  });
  try {
    await captureRoomSnapshot({
      ambience: 'night',
      animation: {
        signal: new AbortController().signal,
        appendFrame: async uri => { frames.push(uri); },
      },
    });
    assert.deepEqual(frames, ['file:///frame.png']);
    assert.equal(await captureRoomSnapshot({ ambience: 'night' }), cached);
  } finally {
    release();
    clearRoomSnapshotCache();
  }
});

test('shareToInstagramOrSystem e canOpenInstagram tratam ambiente sem expo nativo graciosamente', async () => {
  const { canOpenInstagram, shareToInstagramOrSystem } = await import('../src/services/share-room');
  const canOpen = await canOpenInstagram();
  assert.equal(typeof canOpen, 'boolean');

  const shareResult = await shareToInstagramOrSystem({
    imageUri: 'file:///tmp/story-card.png',
    message: 'Test message',
  });
  assert.equal(typeof shareResult, 'boolean');
});


test('URLs de compartilhamento preservam arquivos e normalizam capturas absolutas do iOS', async () => {
  const { shareFileUri } = await import('../src/services/share-room');
  assert.equal(shareFileUri('/var/mobile/tmp/leitura.png'), 'file:///var/mobile/tmp/leitura.png');
  assert.equal(shareFileUri('file:///tmp/leitura.png'), 'file:///tmp/leitura.png');
  assert.equal(shareFileUri('content://bookroom/story'), 'content://bookroom/story');
  assert.throws(() => shareFileUri('https://example.com/story.png'));
});

test('compartilha PNG, vídeo e texto no iOS sem carregar módulos nativos opcionais', async (t) => {
  const previousOS = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  t.after(() => Object.defineProperty(Platform, 'OS', { value: previousOS, configurable: true }));
  const nativeShare = t.mock.method(Share, 'share', async () => ({ action: Share.sharedAction }));
  const { shareToInstagramOrSystem } = await import('../src/services/share-room');
  for (const [imageUri, mimeType] of [['/tmp/session.png', 'image/png'], ['/tmp/room.mp4', 'video/mp4']] as const) {
    assert.equal(await shareToInstagramOrSystem({ imageUri, mimeType, dialogTitle: 'Minha leitura' }), true);
    assert.deepEqual(nativeShare.mock.calls.at(-1)?.arguments, [{ url: `file://${imageUri}`, title: 'Minha leitura' }, { subject: 'Minha leitura' }]);
  }
  assert.equal(await shareToInstagramOrSystem({ message: 'Minha leitura' }), true);
  assert.equal(nativeShare.mock.calls.length, 3);
});

test('captura para compartilhar termina em sucesso, falha ou prazo excedido sem bloquear a próxima', async () => {
  const { captureShareImage } = await import('../src/services/share-room');
  assert.equal(await captureShareImage(async () => '/tmp/story.png', 100), '/tmp/story.png');
  await assert.rejects(captureShareImage(async () => { throw new Error('capture failed'); }, 100), /capture failed/);
  await assert.rejects(captureShareImage(() => new Promise(() => {}), 5), /demorou/);
  assert.equal(await captureShareImage(async () => '/tmp/retry.png', 100), '/tmp/retry.png');
});

test('card vertical não reutiliza nem substitui a captura quadrada da sala', async t => {
  clearRoomSnapshotCache();
  t.after(clearRoomSnapshotCache);
  setLastCapturedRoomUri('square.png', 'day');
  t.after(registerRoomSnapshotHandler(async options => options?.portrait ? 'story.png' : null));
  assert.equal(await captureRoomSnapshot({ ambience: 'day', portrait: true }), 'story.png');
  assert.equal(getLastCapturedRoomUri('day'), 'square.png');
  assert.equal(getLastCapturedRoomUri(), 'square.png');
});
