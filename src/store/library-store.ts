import { cardStyle, type CardStyle } from '@/src/utils/community';
import { bookPercent, pagePercent, percentPage, validPercent, type PercentRange } from '@/src/utils/reading-progress';
import { validPlan, withProgress } from '@/src/utils/reading-plan';
import { isProfileTheme, type ProfileTheme } from '@/src/profile-theme';
import { CHRISTMAS_LIBRARY_PROPS, hasChristmasGift } from '@/src/utils/christmas-rewards';
import { beginHomeWidgetScope, finishHomeWidgetScope } from '@/src/services/home-widgets';
import { decorModel, ownsDecor } from '@/src/types/room-decor';
import { allowedStickers, genresOf, reconcileRewards, normalizeStickerCreditState, getStickerRedemptionPlan, STICKER_CREDIT_VERSION, STICKER_PACKS, type Genre, type RewardRecord, type StickerRedemption, type StickerCreditMigrationSummary } from '@/src/utils/sticker-rewards';
import {
  createMilestoneBonusCredit,
  createMilestoneRedemption,
  isMilestoneAchieved,
  isMilestoneOptionOwned,
  mergeClaimedMilestones,
  MILESTONE_BY_ID,
  normalizeClaimedMilestones,
  type ClaimedMilestonesMap,
  type MilestoneId,
  type MilestoneOption,
} from '@/src/utils/reading-milestones';
import { commitNativeTimer, readNativeTimer, type TimerAction } from '@/src/services/reading-session-native';
import { normalizeReadingGoal, type ReadingGoal, type AnnualGoal, type HabitGoal, type HabitCycle } from '@/src/utils/reading-goal';
import { bookThickness, normalizeAsin, normalizeBookArtwork, type BookArtwork } from '@/src/types/book-artwork';
import { isBookRating, normalizeBookCategoryRatings, normalizeBookRating, type BookCategoryRatings } from '@/src/utils/book-rating';
import { trackEvent } from '../services/analytics';
import { ONBOARDING_STEPS, ONBOARDING_VERSION, TOUR, normalizeOnboardingAnswers, normalizeOnboardingStep, onboardingStepName, type OnboardingAnswers } from '@/src/utils/onboarding';
import { normalizeAvatar, type ProfileAvatar } from '@/src/types/profile-avatar';
import { createDefaultRoomLayout, isRoomPlacementValid, normalizeRoomLayout, type RoomLayout } from '@/src/types/room-layout';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Book, BookCompletion, BookSearchResult, BookSeriesMembership, ReadingEntry, ReadingFolder, ReadingSession, ReadingTimer } from '@/src/types/book';
import { READING_FOLDER_COLORS, READING_NOTE_COLORS, normalizeReadingNoteTags } from '@/src/utils/reading-note';
import {
  DEFAULT_LIBRARY_ADAPT_MODE,
  DEFAULT_LIBRARY_LIGHTING_MODE,
  DEFAULT_LIBRARY_PALETTE_ID,
  DEFAULT_SHELF_STYLE_ID,
  DEFAULT_WALLPAPER_EFFECT_ID,
  getLibraryThemePreset,
  LIBRARY_PALETTES,
  LIBRARY_THEME_PRESETS,
  LIBRARY_WALLPAPER_EFFECTS,
  MAX_SHELF_PROPS,
  SHELF_PROPS,
  SHELF_STYLES,
  type LibraryAppearance,
  type LibraryLightingMode,
  type LibraryPaletteAdaptMode,
  type LibraryWallpaperEffect,
  type ShelfPropId,
} from '@/src/library-palette';
import { isReadingDate, readingHistoryDays, localDateKey, normalizeReadingDays } from '@/src/utils/reading-days';
import {
  BOOKCASE_PALETTES,
  CAT_OPTIONS, petSettings, type PetSettings,
  DEFAULT_BOOKCASE_PALETTE_ID,
  DEFAULT_CAT_ID,
  DEFAULT_FLOOR_PALETTE_ID,
  DEFAULT_LEFT_WALL_ITEM,
  DEFAULT_PICTURE_FRAME_SIZE,
  DEFAULT_PICTURE_FRAME_STYLE_ID,
  DEFAULT_POSTER_FRAME_ID,
  DEFAULT_RUG_PALETTE_ID,
  DEFAULT_WALL_PALETTE_ID,
  DEFAULT_WINDOW_STYLE_ID,
  FLOOR_PALETTES,
  LeftWallItemType,
  migrateLegacyRoomPaletteSelection,
  PICTURE_FRAME_STYLES,
  PictureFrameSize,
  POSTER_FRAME_OPTIONS,
  RUG_PALETTES,
  WALL_PALETTES,
  WINDOW_STYLES,
} from '@/src/types/room-customization';

import type { AmbienceMode } from '@/src/types/ambience';
export type { AmbienceMode } from '@/src/types/ambience';
export type ShelfPropPlacement = {
  shelfIndex: number;
  position: number;
};

export type OnboardingStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';

export { ONBOARDING_VERSION } from '@/src/utils/onboarding';
export const READING_DESK_CAPACITY = 3;
export const DEFAULT_LIBRARY_NAME = 'Biblioteca';
export const LIBRARY_NAME_MAX_LENGTH = 32;

export const normalizeLibraryName = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, LIBRARY_NAME_MAX_LENGTH);
  if (!trimmed || trimmed.toLocaleLowerCase('pt-BR') === DEFAULT_LIBRARY_NAME.toLocaleLowerCase('pt-BR')) {
    return '';
  }
  return trimmed;
};

const readingEventProperties = (session: ReadingSession, count: number) => {
  const day = new Date(`${session.readingDate}T12:00:00`);
  day.setDate(day.getDate() - (day.getDay() + 6) % 7);
  return { reading_date: session.readingDate, reading_week: localDateKey(day), first_reading: count === 1 };
};

export type ManualReadingInput = PercentRange & { id: string; name: string; description?: string; startingPage: number; endingPage: number; readingDate: string; durationSeconds?: number };

type LibraryState = {
  setCardStyle: (kind: 'session' | 'completion', bookId: string, id: string, style: CardStyle) => void;
  _hasHydrated: boolean;
  roomLayout: RoomLayout;
  roomCustomizationVersion?: number;
  legacyRoomLayoutBackup?: unknown;
  setRoomLayout: (layout: RoomLayout) => void;
  books: Book[];
  readingFolders: ReadingFolder[];
  stickerRewards: RewardRecord[];
  stickerRedemptions: StickerRedemption[];
  stickerCreditVersion: number;
  stickerCreditMigrationSummary?: StickerCreditMigrationSummary;
  claimedMilestones: ClaimedMilestonesMap;
  setBookGenres: (id:string, genres:Genre[]) => void;
  redeemStickerPack: (packId: string) => boolean;
  redeemRoomDecor: (modelId: string) => boolean;
  claimMilestoneChoice: (
    milestoneId: MilestoneId,
    optionId?: string,
  ) => { ok: true; kind: 'sticker_pack' | 'decoration'; option: MilestoneOption } | { ok: true; kind: 'bonus_choice' } | { ok: false };
  readingSessions: ReadingSession[];
  activeReadingTimer?: ReadingTimer;
  focusSessionId?: string;
  readingDays: string[];
  legacyReadingDays?: string[];
  readingHistoryVersion?: number;
  wantToReadShelves: string[];
  readingShelves: string[];
  completedShelves: string[];
  shelfNames: Record<string, string>;
  libraryName: string;
  newBookPosition?: BookPosition;
  collections?: Partial<Record<CollectionId, LibraryCollection>>;
  libraryBackgroundId: string;
  libraryShelfStyleId: string;
  libraryWallpaperId: LibraryWallpaperEffect['id'];
  libraryLightingMode: LibraryLightingMode;
  libraryPaletteAdaptMode: LibraryPaletteAdaptMode;
  libraryLightsOn: boolean;
  libraryFairyLights: boolean;
  libraryShelfProps: ShelfPropId[];
  libraryPropPlacements: Record<string, ShelfPropPlacement>;
  libraryThemePresetId: string | null;
  deskBookIds: string[];
  // Legacy storage key for the three profile display slots. Personal favorites live on Book.
  favoriteBookIds: string[];
  setShelfFace: (bookId: string, face: 'cover' | 'spine') => void;
  toggleFavoriteBook: (bookId: string) => void;
  activeBookId?: string;
  completingBookId?: string;
  coverRewardBookId?: string;
  dismissCoverReward: () => void;
  isLampOn: boolean;
  ambienceMode: AmbienceMode;
  wallPaletteId: string;
  floorPaletteId: string;
  rugPaletteId: string;
  bookcasePaletteId: string;
  catId: string;
  pet?: PetSettings;
  leftWallItem: LeftWallItemType;
  leftWallPosterBookId?: string;
  leftWallWindowStyle: string;
  leftWallFrameColor: string;
  pictureFrameSize: PictureFrameSize;
  pictureFrameStyleId: string;
  pictureFramePhotoUri: string | null;
  profile: Profile;
  onboardingVersion: number;
  onboardingStatus: OnboardingStatus;
  onboardingStep: number;
  onboardingAnswers: OnboardingAnswers;
  onboardingFrameUnlocked: boolean;
  onboardingRewardPending: boolean;
  onboardingPaywallPending: boolean;
  setOnboardingAnswers: (answers: Partial<OnboardingAnswers>) => void;
  setAmbienceMode: (mode: AmbienceMode) => void;
  toggleLamp: () => void;
  setWallPaletteId: (id: string) => void;
  setFloorPaletteId: (id: string) => void;
  setRugPaletteId: (id: string) => void;
  setBookcasePaletteId: (id: string) => void;
  setCatId: (id: string, pet?: PetSettings) => void;
  setLeftWallItem: (item: LeftWallItemType) => void;
  setLeftWallPosterBookId: (bookId?: string) => void;
  setLeftWallWindowStyle: (styleId: string) => void;
  setLeftWallFrameColor: (frameId: string) => void;
  setPictureFrameSize: (size: PictureFrameSize) => void;
  setPictureFrameStyleId: (styleId: string) => void;
  setPictureFramePhotoUri: (uri: string | null) => void;
  setLibraryName: (name: string) => void;
  setLibraryBackgroundId: (id: string) => void;
  setLibraryShelfStyleId: (id: string) => void;
  setLibraryWallpaperId: (id: LibraryWallpaperEffect['id']) => void;
  setLibraryLightingMode: (mode: LibraryLightingMode) => void;
  setLibraryPaletteAdaptMode: (mode: LibraryPaletteAdaptMode) => void;
  toggleLibraryLights: () => void;
  setLibraryFairyLights: (enabled: boolean) => void;
  toggleLibraryShelfProp: (propId: ShelfPropId) => void;
  moveLibraryShelfProp: (propId: ShelfPropId, shelfIndex: number, position: number) => void;
  reorderLibraryBook: (bookId: string, targetRowIndex: number, targetBookIndex: number) => void;
  saveLibraryAppearance: (appearance: LibraryAppearance, layout?: ShelfEdits) => void;
  applyLibraryThemePreset: (presetId: string) => void;
  addLibraryShelf: (status: 'want-to-read' | 'reading' | 'completed') => string;
  renameLibraryShelf: (shelfId: string, name: string) => void;
  removeLibraryShelf: (status: 'want-to-read' | 'reading' | 'completed', shelfId: string) => boolean;
  moveBookToShelf: (bookId: string, shelfId: string) => void;
  updateProfile: (profile: ProfileInput) => void;
  setOnboardingStep: (step: number) => void;
  completeOnboarding: (authenticated?: boolean) => void;
  skipOnboarding: (authenticated?: boolean) => void;
  restartOnboarding: () => void;
  addOpenLibraryBook: (book: BookSearchResult & { totalPages: number }, options?: { status?: 'want-to-read' | 'reading' | 'completed'; shelfId?: string; isFavorite?: boolean; rating?: number; notes?: string; categoryRatings?: BookCategoryRatings; date?: string; genres?: Genre[] }) => void;
  addCustomBook: (book: Pick<Book, 'publisher' | 'title' | 'author' | 'coverColor' | 'totalPages' | 'isbn' | 'asin' | 'artwork' | 'coverUrl' | 'openLibraryEditionKey' | 'openLibraryWorkKey' | 'catalogIsbn'>, shelfId?: string, status?: 'want-to-read' | 'reading') => void;
  updateBookArtwork: (bookId: string, input: { artwork?: BookArtwork | null; asin?: string; coverUrl?: string | null; details?: Pick<Book, 'publisher' | 'title' | 'author' | 'coverColor' | 'isbn' | 'asin'>; catalog?: Pick<Book, 'catalogIsbn' | 'openLibraryEditionKey' | 'openLibraryWorkKey'> }) => void;
  updateBookSeries: (bookId: string, series: BookSeriesMembership | undefined) => void;
  setDominantCoverColor: (bookId: string, coverUrl: string, color: string) => void;
  updateBookCoverColor: (bookId: string, color: string) => void;
  removeBook: (bookId: string) => void;
  removeFromDesk: (bookId: string) => (() => void) | undefined;
  selectActiveBook: (bookId: string) => boolean;
  startReadingTimer: (bookId: string) => boolean;
  pauseReadingTimer: () => void;
  resumeReadingTimer: () => void;
  finishReadingTimer: () => void;
  discardReadingTimer: () => void;
  saveReadingSession: (input: PercentRange & { name: string; description?: string; endingPage: number }) => (ReadingSession & { source: 'timer'; endedAt: string; startedAt: string; durationSeconds: number }) | undefined;
  addManualReading: (bookId: string, input: ManualReadingInput) => ReadingSession | undefined;
  updateBookCompletion: (bookId: string, completionId: string, input: Pick<BookCompletion, 'date' | 'rating' | 'notes' | 'categoryRatings'> & Pick<Book, 'isFavorite'>) => void;
  updateCompletedOn: (bookId: string, date: string) => void;
  reopenBook: (bookId: string) => void;
  updateReadingSession: (sessionId: string, input: PercentRange & { name: string; description?: string; endingPage: number; startingPage?: number; readingDate?: string; durationSeconds?: number }) => void;
  removeReadingSession: (sessionId: string) => void;
  setReadingPlan: (bookId: string, plan?: Book['readingPlan'], total?: number) => void;
  updateProgress: (bookId: string, currentPage: number) => void;
  updateTotalPages: (bookId: string, totalPages: number) => void;
  updateOpinion: (bookId: string, input: { isFavorite?: boolean; rating?: number | null; notes?: string; categoryRatings?: BookCategoryRatings }) => void;
  completeBook: (bookId: string, input?: { isFavorite?: boolean; rating?: number | null; notes?: string; categoryRatings?: BookCategoryRatings; date?: string; genres?: Genre[] }) => void;
  addReadingEntry: (bookId: string, input: { title?: string; text: string; page?: number; isFavorite?: boolean; color?: string; folderId?: string; tags?: string[]; stickerIds?: string[] }) => void;
  updateReadingEntry: (bookId: string, entryId: string, input: { title?: string; text: string; page?: number; isFavorite?: boolean; color?: string; folderId?: string; tags?: string[]; stickerIds?: string[] }) => void;
  removeReadingEntry: (bookId: string, entryId: string) => void;
  toggleReadingEntryFavorite: (bookId: string, entryId: string) => void;
  addReadingFolder: (input: Omit<ReadingFolder, 'id'>) => string | undefined;
  updateReadingFolder: (id: string, input: Omit<ReadingFolder, 'id'>) => void;
  removeReadingFolder: (id: string) => void;
  requestCompletion: (bookId: string, date?: string, isFavorite?: boolean) => void;
  finalizeCompletion: (bookId: string) => void;
};

export type ReadingGoalUnit = 'minutes' | 'hours' | 'pages' | 'sessions';

export type Profile = {
  banner?: ProfileAvatar;
  profileTheme?: ProfileTheme;
  goal?: ReadingGoal;
  annualGoal?: AnnualGoal;
  habitGoal?: HabitGoal;
  annualHistory?: AnnualGoal[];
  habitHistory?: HabitCycle[];
  readingGoal?: number;
  readingGoalUnit?: ReadingGoalUnit;
  avatar?: ProfileAvatar;
  name: string;
  bio: string;
  bioAttribution: string;
};

export type ProfileInput = Partial<Profile>;

export const PROFILE_LIMITS = {
  name: 50,
  bio: 280,
  bioAttribution: 80,
} as const;

const DEFAULT_PROFILE: Profile = {
  name: 'Leitor(a)',
  bio: 'Sempre imaginei que o paraíso fosse uma espécie de biblioteca.',
  bioAttribution: 'Jorge Luis Borges',
};

const STORAGE_VERSION = 3;
const READING_HISTORY_VERSION = 3;
const ROOM_CUSTOMIZATION_VERSION = 1;
const GUEST_STORAGE_KEY = 'bookroom-library-v1';

export type LibraryStorageScope = 'guest' | `user:${string}`;

const storageKeyForScope = (scope: LibraryStorageScope) =>
  scope === 'guest' ? GUEST_STORAGE_KEY : `bookroom-library-v1:${scope}`;

type PersistedLibraryFields = Pick<
  LibraryState,
  | 'roomLayout'
  | 'roomCustomizationVersion'
  | 'legacyRoomLayoutBackup'
  | 'profile'
  | 'books'
  | 'stickerRewards'
  | 'stickerRedemptions'
  | 'stickerCreditVersion'
  | 'stickerCreditMigrationSummary'
  | 'readingFolders'
  | 'readingSessions'
  | 'activeReadingTimer' | 'focusSessionId'
  | 'readingDays'
  | 'legacyReadingDays'
  | 'readingHistoryVersion'
  | 'wantToReadShelves'
  | 'readingShelves'
  | 'completedShelves'
  | 'shelfNames'
  | 'libraryName'
  | 'newBookPosition'
  | 'collections'
  | 'libraryBackgroundId'
  | 'libraryShelfStyleId'
  | 'libraryWallpaperId'
  | 'libraryLightingMode'
  | 'libraryPaletteAdaptMode'
  | 'libraryLightsOn'
  | 'libraryFairyLights'
  | 'libraryShelfProps'
  | 'libraryPropPlacements'
  | 'libraryThemePresetId'
  | 'favoriteBookIds'
  | 'deskBookIds'
  | 'activeBookId'
  | 'isLampOn'
  | 'ambienceMode'
  | 'wallPaletteId'
  | 'floorPaletteId'
  | 'rugPaletteId'
  | 'bookcasePaletteId'
  | 'catId' | 'pet'
  | 'leftWallItem'
  | 'leftWallPosterBookId'
  | 'leftWallWindowStyle'
  | 'leftWallFrameColor'
  | 'pictureFrameSize'
  | 'pictureFrameStyleId'
  | 'pictureFramePhotoUri'
  | 'onboardingVersion'
  | 'onboardingStatus'
  | 'onboardingStep'
  | 'onboardingAnswers' | 'onboardingFrameUnlocked' | 'onboardingRewardPending' | 'onboardingPaywallPending' | 'claimedMilestones'
>;

export type PersistedLibraryState = Omit<
  PersistedLibraryFields,
  'stickerRewards' | 'stickerRedemptions' | 'stickerCreditVersion' | 'stickerCreditMigrationSummary' | 'claimedMilestones' | 'roomLayout' | 'onboardingVersion' | 'onboardingStatus' | 'onboardingStep' | 'onboardingAnswers' | 'onboardingFrameUnlocked' | 'onboardingRewardPending' | 'onboardingPaywallPending' | 'wantToReadShelves' | 'readingShelves' | 'completedShelves' | 'shelfNames' | 'libraryName' | 'libraryBackgroundId' | 'libraryShelfStyleId' | 'libraryWallpaperId' | 'libraryLightingMode' | 'libraryPaletteAdaptMode' | 'libraryLightsOn' | 'libraryFairyLights' | 'libraryShelfProps' | 'libraryPropPlacements' | 'libraryThemePresetId' | 'readingFolders' | 'favoriteBookIds'
> & Partial<Pick<PersistedLibraryFields, 'stickerRewards' | 'stickerRedemptions' | 'stickerCreditVersion' | 'stickerCreditMigrationSummary' | 'claimedMilestones' | 'roomLayout' | 'onboardingVersion' | 'onboardingStatus' | 'onboardingStep' | 'onboardingAnswers' | 'onboardingFrameUnlocked' | 'onboardingRewardPending' | 'onboardingPaywallPending' | 'readingDays' | 'wantToReadShelves' | 'readingShelves' | 'completedShelves' | 'shelfNames' | 'libraryName' | 'libraryBackgroundId' | 'libraryShelfStyleId' | 'libraryWallpaperId' | 'libraryLightingMode' | 'libraryPaletteAdaptMode' | 'libraryLightsOn' | 'libraryFairyLights' | 'libraryShelfProps' | 'libraryPropPlacements' | 'libraryThemePresetId' | 'deskBookIds' | 'readingFolders' | 'readingSessions' | 'activeReadingTimer' | 'favoriteBookIds'>>;

const memoryStorage = new Map<string, string>();
let latestNativeWrite = 0;
let nativeWrites: Promise<void> = Promise.resolve();
let latestWriteResult = nativeWrites;

const isNativeRuntime = () => process.env.EXPO_OS === 'ios' || process.env.EXPO_OS === 'android';

const storage = {
  getItem: async (key: string) => {
    if (!isNativeRuntime()) return memoryStorage.get(key) ?? null;
    await nativeWrites;
    const { default: sqliteStorage } = await import('expo-sqlite/kv-store');
    return sqliteStorage.getItem(key);
  },
  setItem: async (key: string, value: string, strict = false) => {
    if (!isNativeRuntime()) {
      memoryStorage.set(key, value);
      return;
    }
    const write = ++latestNativeWrite;
    const pending = nativeWrites.then(async () => {
      const { default: sqliteStorage } = await import('expo-sqlite/kv-store');
      await sqliteStorage.setItem(key, value);
    });
    latestWriteResult = pending;
    nativeWrites = pending.catch(() => undefined);
    try {
      await pending;
    } catch (error) {
      if (strict) throw error;
      const { showSaveFailure } = await import('@/src/components/save-feedback');
      if (write !== latestNativeWrite || useLibraryStore.persist.getOptions().name !== key) return;
      showSaveFailure('Não foi possível gravar as alterações neste aparelho.', () => {
        if (useLibraryStore.persist.getOptions().name === key) useLibraryStore.setState({});
      });
    }
  },
  removeItem: async (key: string) => {
    if (!isNativeRuntime()) {
      memoryStorage.delete(key);
      return;
    }
    const { default: sqliteStorage } = await import('expo-sqlite/kv-store');
    await sqliteStorage.removeItem(key);
  },
};

const clampPage = (page: number, total: number) =>
  Math.min(total, Math.max(0, Math.round(page)));

const trimToLimit = (value: unknown, fallback: string, limit: number) =>
  typeof value === 'string' ? value.trim().slice(0, limit) : fallback;

const normalizeProfile = (value: unknown): Profile => {
  const candidate = value && typeof value === 'object' ? value as Partial<Profile> : {};
  const avatar = normalizeAvatar(candidate.avatar);
  const banner = normalizeAvatar(candidate.banner);
  const legacy = normalizeReadingGoal(candidate);
  const annual = normalizeReadingGoal({ goal: candidate.annualGoal ?? (legacy?.type === 'annual' ? legacy : undefined) });
  const habit = normalizeReadingGoal({ goal: candidate.habitGoal ?? (legacy?.type === 'habit' ? legacy : undefined) });
  const annualHistory = Array.isArray(candidate.annualHistory)
    ? candidate.annualHistory.filter(goal => normalizeReadingGoal({ goal })?.type === 'annual') : [];
  const habitHistory = Array.isArray(candidate.habitHistory)
    ? candidate.habitHistory.filter(goal => normalizeReadingGoal({ goal })?.type === 'habit'
      && isReadingDate(goal.endedOn) && goal.endedOn > goal.startedOn) : [];
  return {
    ...(avatar ? { avatar } : {}),
    ...(banner ? { banner } : {}),
    ...(isProfileTheme(candidate.profileTheme) && candidate.profileTheme !== 'default' ? { profileTheme: candidate.profileTheme } : {}),
    ...(annual?.type === 'annual' ? { annualGoal: annual } : {}),
    ...(habit?.type === 'habit' && habit.unit !== 'sessions' ? { habitGoal: habit } : {}),
    ...(annualHistory.length ? { annualHistory } : {}),
    ...(habitHistory.length ? { habitHistory } : {}),
    name: trimToLimit(candidate.name, DEFAULT_PROFILE.name, PROFILE_LIMITS.name) || DEFAULT_PROFILE.name,
    bio: trimToLimit(candidate.bio, DEFAULT_PROFILE.bio, PROFILE_LIMITS.bio),
    bioAttribution: trimToLimit(candidate.bioAttribution, DEFAULT_PROFILE.bioAttribution, PROFILE_LIMITS.bioAttribution),
  };
};

const isBookStatus = (value: unknown): value is Book['status'] =>
  value === 'want-to-read' || value === 'reading' || value === 'completed';

const shelvesForStatus = (status: Book['status'], shelves: {
  wantToReadShelves: string[];
  readingShelves: string[];
  completedShelves: string[];
}) => status === 'completed'
  ? shelves.completedShelves
  : status === 'want-to-read'
    ? shelves.wantToReadShelves
    : shelves.readingShelves;

const MAX_BOOKS_PER_SHELF = 10;
const MAX_SHELF_ROW_WIDTH = 324;
const ALLOCATED_COVER_WIDTH = 104;
const ALLOCATED_SPINE_HEIGHT = 172;
const ALLOCATED_MIN_SPINE_WIDTH = 26;
const ALLOCATED_MAX_SPINE_WIDTH = 56;
const ALLOCATED_BOOK_GAP = 6;
type LibraryShelfStatus = 'want-to-read' | 'reading' | 'completed';

const createShelfId = (status: LibraryShelfStatus) =>
  `${status}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const estimateAllocatedBookWidth = (book?: Pick<Book, 'artwork' | 'shelfFace' | 'totalPages'>): number => {
  if (!book) return ALLOCATED_COVER_WIDTH;
  const showingSpine = Boolean(book.artwork?.faces.spine) && book.shelfFace !== 'cover';
  if (!showingSpine) return ALLOCATED_COVER_WIDTH;
  const thickness = book.artwork?.thickness ?? bookThickness(book.totalPages);
  const naturalWidth = Math.round(ALLOCATED_SPINE_HEIGHT * thickness);
  return Math.max(ALLOCATED_MIN_SPINE_WIDTH, Math.min(ALLOCATED_MAX_SPINE_WIDTH, naturalWidth));
};

export const shelfBooksFit = (
  rowBooks: readonly Pick<Book, 'artwork' | 'shelfFace' | 'totalPages'>[],
  incomingBook?: Pick<Book, 'artwork' | 'shelfFace' | 'totalPages'>,
): boolean => {
  if (rowBooks.length >= MAX_BOOKS_PER_SHELF) return false;
  let usedWidth = 0;
  for (let i = 0; i < rowBooks.length; i += 1) {
    if (i > 0) usedWidth += ALLOCATED_BOOK_GAP;
    usedWidth += estimateAllocatedBookWidth(rowBooks[i]);
  }
  const incomingWidth = estimateAllocatedBookWidth(incomingBook);
  const nextWidth = rowBooks.length === 0 ? incomingWidth : usedWidth + ALLOCATED_BOOK_GAP + incomingWidth;
  return nextWidth <= MAX_SHELF_ROW_WIDTH;
};

export type CollectionId = 'favorites' | 'want-to-read';
export type BookPosition = 'top' | 'bottom';
type LibraryCollection = {
  newBookPosition?: BookPosition;
  appearance: LibraryAppearance;
  placements: Record<string, ShelfPropPlacement>;
  rows: string[][];
};

function normalizeCollections(value: LibraryState['collections'], rewards: unknown) {
  const result: NonNullable<LibraryState['collections']> = {};
  for (const id of ['favorites', 'want-to-read'] as const) {
    const entry = value?.[id];
    if (!entry?.appearance || !Array.isArray(entry.rows)) continue;
    const shelfProps = normalizeShelfProps(entry.appearance.shelfProps, rewards);
    result[id] = {
      newBookPosition: entry.newBookPosition === 'bottom' ? 'bottom' : 'top',
      appearance: { ...entry.appearance, shelfProps },
      placements: normalizePropPlacements(entry.placements, shelfProps),
      rows: entry.rows.map(row => Array.isArray(row) ? row.filter(key => typeof key === 'string') : []),
    };
  }
  return result;
}

// Only persist positions. Membership and book metadata always come from the main library.
export function mainLibraryBooks(books: readonly Book[]): Book[] {
  return books.filter((book) => book.status !== 'want-to-read');
}

// Only fill the insertion edge. Interior gaps belong to the reader's manual layout.
function insertAtEdge(rows: Book[][], incoming: Book[], position: BookPosition) {
  if (!incoming.length) return;
  const top = position === 'top';
  if (top) {
    rows[0] ??= [];
    rows.reverse();
  } else {
    while (rows.length && !rows.at(-1)?.length) rows.pop();
  }
  for (const book of incoming) {
    let row = rows.at(-1);
    if (!row || !shelfBooksFit(row, book)) {
      row = [];
      rows.push(row);
    }
    if (top) row.unshift(book);
    else row.push(book);
  }
  if (top) rows.reverse();
}

function belongsToCollection(id: CollectionId, book: Book) {
  return id === 'favorites' ? book.isFavorite && book.status !== 'want-to-read' : book.status === id;
}

export function collectionShelves(id: CollectionId, books: Book[], saved: string[][] = [], position: BookPosition = 'top'): ShelfBooks {
  const pending = new Map(
    books
      .filter(book => belongsToCollection(id, book))
      .map((book) => [book.id, book]),
  );
  const rows: Book[][] = saved.map(keys => {
    const row: Book[] = [];
    for (const key of keys) {
      const book = pending.get(key);
      if (book && shelfBooksFit(row, book)) {
        row.push(book);
        pending.delete(key);
      }
    }
    return row;
  });
  const additions = [...pending.values()];
  if (!saved.length) {
    // Unknown dates keep the existing relative order in both directions.
    additions.sort((a, b) => ((a.addedAt ?? 0) - (b.addedAt ?? 0)) * (position === 'top' ? -1 : 1));
    insertAtEdge(rows, additions, 'bottom');
  } else {
    insertAtEdge(rows, additions.sort((a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0)), position);
  }
  return assignRows({
    readingShelves: rows.map((_, i) => 'reading-' + i),
    completedShelves: rows.map((_, i) => 'completed-' + i),
    wantToReadShelves: rows.map((_, i) => 'want-' + i),
  }, rows);
}

function collectionRows(layout: ShelfBooks) {
  const indices = shelfIndices(layout);
  const count = Math.max(layout.readingShelves.length, layout.completedShelves.length, layout.wantToReadShelves.length);
  const rows = Array.from({ length: count }, (): string[] => []);
  for (const book of layout.books) rows[indices.get(book.shelfId!)!].push(book.id);
  return rows;
}

export function saveCollection(id: CollectionId, settings?: LibraryAppearance, edits?: ShelfEdits) {
  useLibraryStore.setState(state => {
    const previous = state.collections?.[id];
    const { backgroundId, shelfStyleId, wallpaperId, lightingMode, adaptMode, lightsOn, fairyLights, themePresetId } = settings ?? {
      backgroundId: state.libraryBackgroundId, shelfStyleId: state.libraryShelfStyleId,
      wallpaperId: state.libraryWallpaperId, lightingMode: state.libraryLightingMode,
      adaptMode: state.libraryPaletteAdaptMode, lightsOn: state.libraryLightsOn,
      fairyLights: state.libraryFairyLights, themePresetId: state.libraryThemePresetId,
    };
    const shelfProps = normalizeShelfProps(settings?.shelfProps ?? state.libraryShelfProps, state.stickerRedemptions);
    let rows = previous?.rows ?? [];
    if (!previous || edits?.moves.length || edits?.sort) {
      const layout = arrangeShelves(collectionShelves(id, state.books, rows, previous?.newBookPosition), edits?.moves ?? [], edits?.sort);
      rows = collectionRows(layout);
    }
    const placements = normalizePropPlacements(edits?.placements ?? previous?.placements ?? state.libraryPropPlacements, shelfProps);
    const appearance = { backgroundId, shelfStyleId, wallpaperId, lightingMode, adaptMode, lightsOn, fairyLights, themePresetId, shelfProps };
    const newBookPosition = edits?.position ?? previous?.newBookPosition ?? 'top';
    return { collections: { ...state.collections, [id]: { appearance, placements, rows, newBookPosition } } };
  });
}

export type ShelfBooks = Pick<LibraryState, 'books' | 'readingShelves' | 'completedShelves' | 'wantToReadShelves'>;
type ShelfMove = { bookId: string; row: number; index: number };
export type ShelfEdits = { position?: BookPosition; sort?: BookPosition; moves: ShelfMove[]; placements: Record<string, ShelfPropPlacement> };

function shelfIndices(layout: ShelfBooks) {
  const indices = new Map<string, number>();
  for (const shelves of [layout.readingShelves, layout.completedShelves, layout.wantToReadShelves]) {
    shelves.forEach((key, i) => indices.set(key, i));
  }
  return indices;
}

function assignRows(layout: Omit<ShelfBooks, 'books'>, rows: Book[][]): ShelfBooks {
  const readingShelves = [...layout.readingShelves];
  const completedShelves = [...layout.completedShelves];
  const wantToReadShelves = [...layout.wantToReadShelves];
  const shelves = { readingShelves, completedShelves, wantToReadShelves };
  const books = rows.flatMap((row, index) => row.map(book => {
    const ids = shelvesForStatus(book.status, shelves);
    while (ids.length <= index) ids.push(createShelfId(book.status === 'completing' ? 'reading' : book.status));
    return book.shelfId === ids[index] ? book : { ...book, shelfId: ids[index] };
  }));
  return { books, ...shelves };
}

function insertLibraryBooks(layout: ShelfBooks, incoming: Book[], position: BookPosition = 'top'): ShelfBooks {
  if (!incoming.length) return layout;
  const indices = shelfIndices(layout);
  const rows: Book[][] = [];
  for (const book of mainLibraryBooks(layout.books)) {
    const index = indices.get(book.shelfId ?? '') ?? 0;
    (rows[index] ??= []).push(book);
  }
  const previousCount = Math.max(1, rows.length);
  insertAtEdge(rows, incoming, position);
  // A full first row moves down with its original ID and custom shelf name.
  const extra = position === 'top' ? rows.length - previousCount : 0;
  const placed = assignRows(extra > 0 ? {
    readingShelves: [...Array.from({ length: extra }, () => createShelfId('reading')), ...layout.readingShelves],
    completedShelves: [...Array.from({ length: extra }, () => createShelfId('completed')), ...layout.completedShelves],
    wantToReadShelves: layout.wantToReadShelves,
  } : layout, rows);
  placed.books.push(...layout.books.filter(book => book.status === 'want-to-read'));
  return placed;
}

function placeNewBook(state: LibraryState, book: Book, requestedShelfId?: string) {
  if (!requestedShelfId && book.status !== 'want-to-read') {
    return insertLibraryBooks(state, [book], state.newBookPosition);
  }
  const status = book.status === 'completing' ? 'reading' : book.status;
  const { shelfId, ...shelves } = allocateBookShelf(state, status, requestedShelfId, undefined, book);
  return { ...shelves, books: [...state.books, { ...book, shelfId }] };
}

export function arrangeShelves({ books, readingShelves, completedShelves, wantToReadShelves }: ShelfBooks, moves: ShelfMove[], sort?: BookPosition) {
  let layout = { books, readingShelves, completedShelves, wantToReadShelves };
  if (sort) {
    const indices = shelfIndices(layout);
    const ordered = [...books].sort((a, b) =>
      ((a.addedAt ?? 0) - (b.addedAt ?? 0)) * (sort === 'top' ? -1 : 1)
      || (indices.get(a.shelfId ?? '') ?? 0) - (indices.get(b.shelfId ?? '') ?? 0));
    const rows: Book[][] = [];
    insertAtEdge(rows, ordered, 'bottom');
    layout = assignRows(layout, rows);
  }
  return moves.reduce(reorderShelfBooks, layout);
}

function reorderShelfBooks(state: ShelfBooks, { bookId, row: targetRowIndex, index: targetBookIndex }: ShelfMove): ShelfBooks {
  const book = state.books.find((item) => item.id === bookId);
  if (!book) return state;
  const rowIdx = Math.max(0, Math.floor(targetRowIndex));
  const statusKey: 'reading' | 'completed' | 'want-to-read' =
    book.status === 'completing' ? 'reading' : book.status;

  const readingShelves = [...state.readingShelves];
  const completedShelves = [...state.completedShelves];
  const wantToReadShelves = [...state.wantToReadShelves];
  const targetArray = statusKey === 'reading'
    ? readingShelves
    : statusKey === 'completed'
      ? completedShelves
      : wantToReadShelves;

  while (targetArray.length <= rowIdx) {
    targetArray.push(createShelfId(statusKey));
  }

  const targetShelfId = targetArray[rowIdx];
  const rowShelfIds = new Set(statusKey === 'want-to-read'
    ? [wantToReadShelves[rowIdx]] : [readingShelves[rowIdx], completedShelves[rowIdx]].filter(Boolean));

  const remaining = state.books.filter((item) => item.id !== bookId);
  const targetRowBooks = remaining.filter((item) => Boolean(item.shelfId) && rowShelfIds.has(item.shelfId!));
  const isMovingToAnotherRow = !rowShelfIds.has(book.shelfId ?? '');
  if (isMovingToAnotherRow && !shelfBooksFit(targetRowBooks, book)) {
    return state;
  }
  const clampedIndex = Math.max(0, Math.min(Math.floor(targetBookIndex), targetRowBooks.length));
  const updatedBook: Book = book.shelfId === targetShelfId ? book : { ...book, shelfId: targetShelfId };

  let nextBooks: Book[];
  if (targetRowBooks.length === 0) {
    nextBooks = [...remaining, updatedBook];
  } else if (clampedIndex < targetRowBooks.length) {
    const anchorId = targetRowBooks[clampedIndex].id;
    const insertAt = remaining.findIndex((item) => item.id === anchorId);
    nextBooks = [...remaining.slice(0, insertAt), updatedBook, ...remaining.slice(insertAt)];
  } else {
    const lastId = targetRowBooks[targetRowBooks.length - 1].id;
    const insertAt = remaining.findIndex((item) => item.id === lastId) + 1;
    nextBooks = [...remaining.slice(0, insertAt), updatedBook, ...remaining.slice(insertAt)];
  }

  const sameOrder = nextBooks.length === state.books.length
    && nextBooks.every((item, idx) => item.id === state.books[idx]?.id && item.shelfId === state.books[idx]?.shelfId);
  if (sameOrder) return state;

  return {
    books: nextBooks,
    readingShelves,
    completedShelves,
    wantToReadShelves,
  };
}


const allocateBookShelf = (
  state: Pick<LibraryState, 'books' | 'wantToReadShelves' | 'readingShelves' | 'completedShelves'>,
  status: LibraryShelfStatus,
  requestedShelfId?: string,
  excludedBookId?: string,
  incomingBook?: Pick<Book, 'artwork' | 'shelfFace' | 'totalPages'>,
) => {
  const wantToReadShelves = [...state.wantToReadShelves];
  const readingShelves = [...state.readingShelves];
  const completedShelves = [...state.completedShelves];
  const statusShelves = status === 'want-to-read' ? wantToReadShelves
    : status === 'completed' ? completedShelves : readingShelves;
  const targetShelfId = statusShelves.includes(requestedShelfId ?? '') ? requestedShelfId! : statusShelves[0];
  const resolvedIncoming = incomingBook ?? (excludedBookId ? state.books.find((b) => b.id === excludedBookId) : undefined);

  if (status === 'want-to-read') {
    const startIndex = Math.max(0, wantToReadShelves.indexOf(targetShelfId));
    for (let idx = startIndex; idx < wantToReadShelves.length; idx += 1) {
      const candidateShelfId = wantToReadShelves[idx];
      const rowBooks = state.books.filter((book) => book.id !== excludedBookId
        && book.status === 'want-to-read' && book.shelfId === candidateShelfId);
      if (shelfBooksFit(rowBooks, resolvedIncoming)) {
        return { shelfId: candidateShelfId, wantToReadShelves };
      }
    }
    const newShelfId = createShelfId(status);
    wantToReadShelves.push(newShelfId);
    return { shelfId: newShelfId, wantToReadShelves };
  }

  const startIndex = Math.max(0, statusShelves.indexOf(targetShelfId));
  const shelfCount = Math.max(readingShelves.length, completedShelves.length);
  while (readingShelves.length < shelfCount) readingShelves.push(createShelfId('reading'));
  while (completedShelves.length < shelfCount) completedShelves.push(createShelfId('completed'));

  for (let idx = startIndex; idx < shelfCount; idx += 1) {
    const shelfGroupIds = [readingShelves[idx], completedShelves[idx]].filter(Boolean);
    const rowBooks = state.books.filter((book) => book.id !== excludedBookId
      && book.status !== 'want-to-read' && shelfGroupIds.includes(book.shelfId ?? ''));
    if (shelfBooksFit(rowBooks, resolvedIncoming)) {
      return {
        shelfId: status === 'completed' ? completedShelves[idx] : readingShelves[idx],
        readingShelves,
        completedShelves,
      };
    }
  }

  const newReadingShelfId = createShelfId('reading');
  const newCompletedShelfId = createShelfId('completed');
  readingShelves.push(newReadingShelfId);
  completedShelves.push(newCompletedShelfId);
  return {
    shelfId: status === 'completed' ? newCompletedShelfId : newReadingShelfId,
    readingShelves,
    completedShelves,
  };
};

const normalizeReadingEntry = (value: unknown, totalPages: number): ReadingEntry | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const candidate = value as Partial<ReadingEntry>;
  const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
  const text = typeof candidate.text === 'string' ? candidate.text.trim() : '';
  if (typeof candidate.id !== 'string' || !candidate.id.trim()
    || (!title && !text)
    || typeof candidate.createdAt !== 'string' || !Number.isFinite(Date.parse(candidate.createdAt))) return undefined;
  return {
    id: candidate.id,
    title: title || undefined,
    text,
    createdAt: candidate.createdAt,
    page: typeof candidate.page === 'number' && Number.isInteger(candidate.page)
      && candidate.page >= 1 && candidate.page <= totalPages ? candidate.page : undefined,
    isFavorite: candidate.isFavorite === true,
    color: typeof candidate.color === 'string' && READING_NOTE_COLORS.includes(candidate.color as typeof READING_NOTE_COLORS[number])
      ? candidate.color : undefined,
    ...(Array.isArray(candidate.stickerIds) ? {stickerIds:candidate.stickerIds.filter((id): id is string => typeof id === 'string').slice(0,3)} : {}),
    tags: normalizeReadingNoteTags(candidate.tags),
    folderId: typeof candidate.folderId === 'string' && candidate.folderId.trim() ? candidate.folderId : undefined,
  };
};

const normalizeFolderCover = (value: unknown) =>
  typeof value === 'string' && value.length <= 100_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    ? value : undefined;

const normalizeReadingFolders = (value: unknown): ReadingFolder[] => {
  if (!Array.isArray(value)) return [];
  const colorIds = new Set(READING_FOLDER_COLORS.map((color) => color.id));
  const seen = new Set<string>();
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const candidate = item as Partial<ReadingFolder>;
    const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
    const name = typeof candidate.name === 'string' ? candidate.name.trim().slice(0, 32) : '';
    if (!id || !name || seen.has(id) || typeof candidate.colorId !== 'string' || (!colorIds.has(candidate.colorId as typeof READING_FOLDER_COLORS[number]['id']) && !/^#[0-9a-f]{6}$/i.test(candidate.colorId))) return [];
    seen.add(id);
    const coverImage = normalizeFolderCover(candidate.coverImage);
    const { stickerId, stickerPosition } = candidate;
    return [{
      id, name, colorId: candidate.colorId,
      ...(coverImage ? { coverImage } : {}),
      ...(typeof stickerId === 'string' ? { stickerId } : {}),
      ...(stickerId && (stickerPosition === 'left' || stickerPosition === 'center' || stickerPosition === 'right')
        ? { stickerPosition } : {}),
    }];
  });
};

function completionSnapshot(book: Pick<Book, 'rating' | 'notes' | 'categoryRatings'>, id: string, date: string): BookCompletion {
  return { id, date, rating: book.rating, notes: book.notes?.trim() || undefined, categoryRatings: book.categoryRatings };
}

function completionHistory(book: Pick<Book, 'completions' | 'completedOn' | 'rating' | 'notes' | 'categoryRatings'>) {
  return book.completions ?? (book.completedOn ? [completionSnapshot(book, 'legacy', book.completedOn)] : []);
}

function recordCompletion(book: Book, selectedDate?: string): Book {
  const now = new Date();
  const today = localDateKey(now);
  const date = isReadingDate(selectedDate) && selectedDate <= today ? selectedDate : today;
  const createdAt = now.toISOString();
  const history = book.completions ?? [];
  const snapshot = completionSnapshot(book, `completion-${createdAt}-${history.length}`, date);
  return { ...book, readingPlan: undefined, completedOn: date, completions: [...history, { ...snapshot, createdAt }] };
}

function normalizeCompletions(value: unknown, today: string): BookCompletion[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  return value.flatMap((item: Partial<BookCompletion> | null) => {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)
      || !isReadingDate(item.date) || item.date > today) return [];
    seen.add(item.id);
    return [{
      id: item.id, date: item.date, cardStyle: cardStyle(item.cardStyle),
      createdAt: isValidDate(item.createdAt) ? item.createdAt : undefined,
      rating: normalizeBookRating(item.rating),
      notes: typeof item.notes === 'string' ? item.notes : undefined,
      categoryRatings: normalizeBookCategoryRatings(item.categoryRatings),
    }];
  });
}

const normalizeBook = (value: unknown): Book | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const candidate = value as Partial<Book>;
  const totalPages = candidate.totalPages;
  if (
    typeof candidate.id !== 'string' || !candidate.id.trim()
    || (candidate.source !== 'open-library' && candidate.source !== 'manual')
    || typeof candidate.title !== 'string' || !candidate.title.trim()
    || typeof candidate.author !== 'string'
    || typeof candidate.coverColor !== 'string'
    || !/^#[0-9A-F]{6}$/i.test(candidate.coverColor)
    || typeof totalPages !== 'number' || !Number.isInteger(totalPages) || totalPages < 0
  ) return undefined;

  const status = candidate.status === 'completing' ? 'completed' : isBookStatus(candidate.status) ? candidate.status : 'reading';
  const currentPage = status === 'completed'
    ? totalPages
    : clampPage(typeof candidate.currentPage === 'number' ? candidate.currentPage : 0, totalPages);

  const today = localDateKey(new Date());
  const book: Book = {
    ...candidate,
    addedAt: Number.isSafeInteger(candidate.addedAt) && candidate.addedAt! > 0 ? candidate.addedAt : undefined,
    genres: genresOf(candidate.genres),
    genresConfirmed: candidate.genresConfirmed === true,
    id: candidate.id,
    source: candidate.source,
    authors: Array.isArray(candidate.authors) ? candidate.authors.filter(a => typeof a?.name === 'string' && a.name.trim()) : undefined,
    pendingCatalog: candidate.pendingCatalog === true || undefined,
    publisher: typeof candidate.publisher === 'string' ? candidate.publisher.trim() || undefined : undefined,
    title: candidate.title.trim(),
    author: candidate.author.trim() || 'Autor desconhecido',
    coverColor: candidate.coverColor,
    asin: normalizeAsin(candidate.asin),
    artwork: normalizeBookArtwork(candidate.artwork),
    shelfFace: candidate.shelfFace === 'cover' ? 'cover' : undefined,
    ...(typeof candidate.dominantCoverColor === 'string' && /^#[0-9A-F]{6}$/i.test(candidate.dominantCoverColor)
      ? { dominantCoverColor: candidate.dominantCoverColor } : { dominantCoverColor: undefined }),
    totalPages,
    currentPage,
    currentPercent: validPercent(candidate.currentPercent) ? candidate.currentPercent : undefined,
    readingPlan: status === 'reading' && validPlan(candidate.readingPlan) ? candidate.readingPlan : undefined,
    status,
    completedOn: status === 'completed' && isReadingDate(candidate.completedOn) && candidate.completedOn <= today ? candidate.completedOn : undefined,
    completions: normalizeCompletions(candidate.completions, today),
    categoryRatings: normalizeBookCategoryRatings(candidate.categoryRatings),
    rating: normalizeBookRating(candidate.rating),
    notes: typeof candidate.notes === 'string' ? candidate.notes : undefined,
    readingEntries: Array.isArray(candidate.readingEntries)
      ? candidate.readingEntries.map((entry) => normalizeReadingEntry(entry, totalPages))
        .filter((entry): entry is ReadingEntry => Boolean(entry))
      : [],
  };
  const completions = completionHistory(book);
  return { ...book, completions, isFavorite: candidate.isFavorite === true && (status === 'completed' || completions.length > 0) };
};

const isValidDate = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value));

const normalizeReadingTimer = (value: unknown): ReadingTimer | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const timer = value as Partial<ReadingTimer>;
  if (typeof timer.id !== 'string' || !timer.id.trim()
    || typeof timer.bookId !== 'string' || !timer.bookId.trim()
    || typeof timer.bookTitle !== 'string' || !timer.bookTitle.trim()
    || typeof timer.bookAuthor !== 'string'
    || typeof timer.coverColor !== 'string' || !/^#[0-9A-F]{6}$/i.test(timer.coverColor)
    || !Number.isInteger(timer.totalPages) || (timer.totalPages ?? -1) < 0
    || (timer.startingPercent !== undefined && !validPercent(timer.startingPercent))
    || !Number.isInteger(timer.startingPage) || (timer.startingPage ?? -1) < 0
    || (timer.startingPage ?? 0) > (timer.totalPages ?? 0)
    || !isValidDate(timer.startedAt)
    || !['running', 'paused', 'review'].includes(timer.phase ?? '')
    || typeof timer.elapsedMs !== 'number' || !Number.isFinite(timer.elapsedMs) || timer.elapsedMs < 0) return undefined;
  if (timer.phase === 'running' && !isValidDate(timer.segmentStartedAt)) return undefined;
  if (timer.phase === 'review' && !isValidDate(timer.endedAt)) return undefined;
  return {
    id: timer.id,
    bookId: timer.bookId,
    bookTitle: timer.bookTitle.trim(),
    bookAuthor: timer.bookAuthor.trim() || 'Autor desconhecido',
    coverUrl: typeof timer.coverUrl === 'string' ? timer.coverUrl : undefined,
    coverColor: timer.coverColor,
    totalPages: timer.totalPages!,
    startingPercent: timer.startingPercent,
    startingPage: timer.startingPage!,
    startedAt: timer.startedAt,
    phase: timer.phase as ReadingTimer['phase'],
    elapsedMs: Math.round(timer.elapsedMs),
    segmentStartedAt: isValidDate(timer.segmentStartedAt) ? timer.segmentStartedAt : undefined,
    endedAt: isValidDate(timer.endedAt) ? timer.endedAt : undefined,
  };
};

function validRange(range: PercentRange, total: number) {
  const { startingPercent: start, endingPercent: end } = range;
  if (start === undefined && end === undefined) return total > 0;
  return validPercent(start) && validPercent(end) && end >= start;
}

function advanceBook(book: Book, page: number, date: string, percent?: number) {
  if (page < book.currentPage || (percent !== undefined && percent < bookPercent(book))) return book;
  return { ...withProgress(book, page, date), currentPercent: percent };
}

const normalizeReadingSession = (value: unknown): ReadingSession | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const session = value as Partial<ReadingSession>;
  const name = typeof session.name === 'string' ? session.name.trim().slice(0, 80) : '';
  if (typeof session.id !== 'string' || !session.id.trim()
    || typeof session.bookId !== 'string' || !session.bookId.trim()
    || typeof session.bookTitle !== 'string' || !session.bookTitle.trim()
    || typeof session.bookAuthor !== 'string'
    || typeof session.coverColor !== 'string' || !/^#[0-9A-F]{6}$/i.test(session.coverColor)
    || !Number.isInteger(session.totalPages) || (session.totalPages ?? -1) < 0
    || !validRange(session, session.totalPages!)
    || !name || !Number.isInteger(session.startingPage) || (session.startingPage ?? -1) < 0
    || !Number.isInteger(session.endingPage) || (session.endingPage ?? -1) < (session.startingPage ?? 0)
    || (session.endingPage ?? 0) > (session.totalPages ?? 0)
    || session.pagesRead !== (session.endingPage ?? 0) - (session.startingPage ?? 0)
    || (session.source !== 'manual' && (!isValidDate(session.startedAt) || !isValidDate(session.endedAt)
      || typeof session.durationSeconds !== 'number'))
    || (session.source !== undefined && session.source !== 'timer' && session.source !== 'manual')
    || (session.source === 'manual' && (!isReadingDate(session.readingDate) || !isValidDate(session.createdAt)))
    || (session.durationSeconds !== undefined && (!Number.isSafeInteger(session.durationSeconds) || session.durationSeconds < 0))) return undefined;
  return {
    source: session.source === 'manual' ? 'manual' : 'timer',
    readingDate: isReadingDate(session.readingDate) ? session.readingDate : localDateKey(new Date(session.endedAt!)),
    createdAt: session.createdAt ?? session.endedAt!,
    id: session.id,
    cardStyle: cardStyle(session.cardStyle),
    bookId: session.bookId,
    bookTitle: session.bookTitle.trim(),
    bookAuthor: session.bookAuthor.trim() || 'Autor desconhecido',
    coverUrl: typeof session.coverUrl === 'string' ? session.coverUrl : undefined,
    coverColor: session.coverColor,
    totalPages: session.totalPages!,
    name,
    description: typeof session.description === 'string' ? session.description.trim().slice(0, 500) || undefined : undefined,
    startingPercent: session.startingPercent,
    endingPercent: session.endingPercent,
    startingPage: session.startingPage!,
    endingPage: session.endingPage!,
    pagesRead: session.pagesRead!,
    ...(session.source === 'manual' ? { durationSeconds: session.durationSeconds }
      : { startedAt: session.startedAt!, endedAt: session.endedAt!, durationSeconds: session.durationSeconds! }),
  } as ReadingSession;
};

export const getReadingTimerElapsedMs = (timer: ReadingTimer, now = Date.now()) => {
  const segmentStartedAt = timer.phase === 'running' && timer.segmentStartedAt
    ? Date.parse(timer.segmentStartedAt)
    : now;
  return timer.elapsedMs + (timer.phase === 'running' ? Math.max(0, now - segmentStartedAt) : 0);
};

const normalizeShelfProps = (value: unknown, redemptions: unknown = []): ShelfPropId[] => {
  if (!Array.isArray(value)) return [];
  const validIds = new Set(SHELF_PROPS.map((p) => p.id));
  const result: ShelfPropId[] = [];
  for (const item of value) {
    if (typeof item === 'string' && validIds.has(item as ShelfPropId) && !result.includes(item as ShelfPropId)) {
      if (CHRISTMAS_LIBRARY_PROPS.includes(item as typeof CHRISTMAS_LIBRARY_PROPS[number]) && !hasChristmasGift(Array.isArray(redemptions) ? redemptions : [])) continue;
      result.push(item as ShelfPropId);
      if (result.length >= MAX_SHELF_PROPS) break;
    }
  }
  return result;
};

const normalizePropPlacements = (
  value: unknown,
  activeProps: readonly ShelfPropId[],
): Record<string, ShelfPropPlacement> => {
  if (!value || typeof value !== 'object') return {};
  const activeSet = new Set(activeProps);
  const result: Record<string, ShelfPropPlacement> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!activeSet.has(key as ShelfPropId) || !raw || typeof raw !== 'object') continue;
    const { shelfIndex, position } = raw as { shelfIndex?: unknown; position?: unknown };
    if (typeof shelfIndex === 'number' && Number.isFinite(shelfIndex) && shelfIndex >= 0
      && typeof position === 'number' && Number.isFinite(position) && position >= 0) {
      result[key] = { shelfIndex: Math.floor(shelfIndex), position: Math.floor(position) };
    }
  }
  return result;
};

const normalizeLibraryLightingMode = (value: unknown): LibraryLightingMode =>
  value === 'day' || value === 'sunset' || value === 'night' || value === 'auto'
    ? value
    : DEFAULT_LIBRARY_LIGHTING_MODE;

const normalizeLibraryAdaptMode = (value: unknown): LibraryPaletteAdaptMode =>
  value === 'auto' || value === 'fixed' ? value : DEFAULT_LIBRARY_ADAPT_MODE;

function normalizeOwnedRoomLayout(value: unknown, redemptions: StickerRedemption[], legacy: Parameters<typeof createDefaultRoomLayout>[0] = {}) {
  const input = value && typeof value === 'object' && 'pieces' in value && Array.isArray(value.pieces)
    ? { ...value, pieces: value.pieces.filter(raw => !raw || typeof raw !== 'object' || !decorModel(raw.modelId) || ownsDecor(raw.modelId, redemptions)) }
    : value;
  return normalizeRoomLayout(input, legacy);
}

export const normalizePersistedState = (value: unknown): PersistedLibraryState => {
  const candidate = value && typeof value === 'object' ? value as Partial<PersistedLibraryState> : {};
  // The layout normalizer migrates older pieces without discarding an existing room.
  const palettes = migrateLegacyRoomPaletteSelection(candidate);
  const roomLayoutVersion = candidate.roomLayout && typeof candidate.roomLayout === 'object'
    ? (candidate.roomLayout as { version?: unknown }).version
    : undefined;
  const legacyRoomLayoutBackup = candidate.legacyRoomLayoutBackup ??
    (![2, 3].includes(Number(roomLayoutVersion)) ? candidate.roomLayout : undefined);
  const requestedAmbience = (candidate as { ambienceMode?: unknown }).ambienceMode;
  const books = Array.isArray(candidate.books)
    ? candidate.books.map(normalizeBook).filter((book): book is Book => Boolean(book))
    : [];
  const readingShelves = normalizeShelfIds(candidate.readingShelves, 'reading-default');
  const completedShelves = normalizeShelfIds(candidate.completedShelves, 'completed-default');
  const wantToReadShelves = normalizeShelfIds(candidate.wantToReadShelves, 'want-to-read-default');
  const readingFolders = normalizeReadingFolders(candidate.readingFolders);
  const readingFolderIds = new Set(readingFolders.map((folder) => folder.id));
  const booksWithFolders = books.map((book) => ({
    ...book,
    readingEntries: (book.readingEntries ?? []).map((entry) => ({
      ...entry,
      folderId: entry.folderId && readingFolderIds.has(entry.folderId) ? entry.folderId : undefined,
    })),
  }));
  const shelfIds = new Set([...wantToReadShelves, ...readingShelves, ...completedShelves]);
  const shelfNames = normalizeShelfNames(candidate.shelfNames, shelfIds);
  const initialBooks = booksWithFolders.map((book) => {
    const shelves = shelvesForStatus(book.status, { wantToReadShelves, readingShelves, completedShelves });
    return { ...book, shelfId: shelves.includes(book.shelfId ?? '') ? book.shelfId : shelves[0] };
  });

  // Ensure existing shelves never exceed horizontal width so no shelf row overflows
  const rowAssignedBooks = new Map<number, Book[]>();
  const wishRows = new Map<number, Book[]>();
  const normalizedBooks: Book[] = [];
  for (const book of initialBooks) {
    const assignedRows = book.status === 'want-to-read' ? wishRows : rowAssignedBooks;
    const statusShelves = shelvesForStatus(book.status, { wantToReadShelves, readingShelves, completedShelves });
    let rowIdx = Math.max(0, statusShelves.indexOf(book.shelfId ?? statusShelves[0]));
    while (true) {
      const existingOnRow = assignedRows.get(rowIdx) ?? [];
      if (shelfBooksFit(existingOnRow, book)) break;
      rowIdx += 1;
      if (book.status === 'want-to-read') {
        while (wantToReadShelves.length <= rowIdx) wantToReadShelves.push(createShelfId('want-to-read'));
      } else {
        while (readingShelves.length <= rowIdx) readingShelves.push(createShelfId('reading'));
        while (completedShelves.length <= rowIdx) completedShelves.push(createShelfId('completed'));
      }
    }
    const targetShelfId = statusShelves[rowIdx] ?? statusShelves[0];
    const assigned = book.shelfId === targetShelfId ? book : { ...book, shelfId: targetShelfId };
    normalizedBooks.push(assigned);
    const list = assignedRows.get(rowIdx) ?? [];
    list.push(assigned);
    assignedRows.set(rowIdx, list);
  }
  const readingBooks = normalizedBooks.filter((book) => book.status === 'reading');
  const requestedActive = typeof candidate.activeBookId === 'string'
    ? readingBooks.find((book) => book.id === candidate.activeBookId)
    : undefined;
  const readingBookIds = new Set(readingBooks.map((book) => book.id));
  const requestedDeskIds = Array.isArray(candidate.deskBookIds)
    ? candidate.deskBookIds.filter((id): id is string => typeof id === 'string' && readingBookIds.has(id))
    : readingBooks.filter((book) => book.currentPage > 0).map((book) => book.id);
  const deskBookIds = [...new Set(requestedDeskIds)].slice(-READING_DESK_CAPACITY);
  if (requestedActive && !Array.isArray(candidate.deskBookIds) && requestedActive.currentPage > 0
    && !deskBookIds.includes(requestedActive.id)) {
    deskBookIds.splice(0, Math.max(0, deskBookIds.length - 2), requestedActive.id);
  }
  const activeBookId = requestedActive && deskBookIds.includes(requestedActive.id)
    ? requestedActive.id
    : undefined;

  const readingSessions = Array.isArray(candidate.readingSessions)
    ? candidate.readingSessions.map(normalizeReadingSession).filter((session): session is ReadingSession => Boolean(session)) : [];
  const legacyReadingDays = normalizeReadingDays((candidate.readingHistoryVersion ?? 0) >= 1 ? candidate.legacyReadingDays : candidate.readingDays);
  return {
    readingHistoryVersion: READING_HISTORY_VERSION,
    legacyReadingDays,
    roomCustomizationVersion: ROOM_CUSTOMIZATION_VERSION,
    legacyRoomLayoutBackup,
    profile: normalizeProfile(candidate.profile),
    books: normalizedBooks,
    favoriteBookIds: normalizeFavoriteBookIds(candidate.favoriteBookIds, normalizedBooks),
    readingFolders,
    ...(() => {
      const stickerCreditState = normalizeStickerCreditState({
        books: normalizedBooks,
        rewards: candidate.stickerRewards,
        redemptions: candidate.stickerRedemptions,
        version: candidate.stickerCreditVersion,
        migrationSummary: candidate.stickerCreditMigrationSummary,
      });
      return {
        stickerRewards: stickerCreditState.rewards,
        stickerRedemptions: stickerCreditState.redemptions,
        roomLayout: normalizeOwnedRoomLayout(candidate.roomLayout, stickerCreditState.redemptions, candidate),
        stickerCreditVersion: stickerCreditState.version,
        stickerCreditMigrationSummary: stickerCreditState.migrationSummary,
      };
    })(),
    readingSessions,
    activeReadingTimer: normalizeReadingTimer(candidate.activeReadingTimer),
    focusSessionId: candidate.activeReadingTimer?.id === candidate.focusSessionId ? candidate.focusSessionId : undefined,
    readingDays: readingHistoryDays(legacyReadingDays, readingSessions),
    wantToReadShelves,
    readingShelves,
    completedShelves,
    shelfNames,
    collections: normalizeCollections(candidate.collections, candidate.stickerRedemptions),
    libraryName: normalizeLibraryName(candidate.libraryName),
    newBookPosition: candidate.newBookPosition === 'bottom' ? 'bottom' : 'top',
    libraryBackgroundId: LIBRARY_PALETTES.some((palette) => palette.id === candidate.libraryBackgroundId)
      ? candidate.libraryBackgroundId!
      : DEFAULT_LIBRARY_PALETTE_ID,
    libraryShelfStyleId: SHELF_STYLES.some((style) => style.id === candidate.libraryShelfStyleId)
      ? candidate.libraryShelfStyleId!
      : DEFAULT_SHELF_STYLE_ID,
    libraryWallpaperId: LIBRARY_WALLPAPER_EFFECTS.some((effect) => effect.id === candidate.libraryWallpaperId)
      ? candidate.libraryWallpaperId!
      : DEFAULT_WALLPAPER_EFFECT_ID,
    libraryLightingMode: normalizeLibraryLightingMode(candidate.libraryLightingMode),
    libraryPaletteAdaptMode: normalizeLibraryAdaptMode(candidate.libraryPaletteAdaptMode),
    libraryLightsOn: typeof candidate.libraryLightsOn === 'boolean' ? candidate.libraryLightsOn : true,
    libraryFairyLights: typeof candidate.libraryFairyLights === 'boolean'
      ? candidate.libraryFairyLights
      : candidate.libraryWallpaperId === 'fairylights',
    libraryShelfProps: normalizeShelfProps(candidate.libraryShelfProps, candidate.stickerRedemptions),
    libraryPropPlacements: normalizePropPlacements(
      candidate.libraryPropPlacements,
      normalizeShelfProps(candidate.libraryShelfProps, candidate.stickerRedemptions),
    ),
    libraryThemePresetId: typeof candidate.libraryThemePresetId === 'string'
      && LIBRARY_THEME_PRESETS.some((preset) => preset.id === candidate.libraryThemePresetId)
      ? candidate.libraryThemePresetId
      : null,
    deskBookIds,
    activeBookId,
    isLampOn: typeof candidate.isLampOn === 'boolean' ? candidate.isLampOn : true,
    ambienceMode: requestedAmbience === 'day' || requestedAmbience === 'sunset' || requestedAmbience === 'night'
      ? requestedAmbience
      : 'auto',
    wallPaletteId: WALL_PALETTES.some((palette) => palette.id === candidate.wallPaletteId)
      ? palettes.wallPaletteId!
      : DEFAULT_WALL_PALETTE_ID,
    floorPaletteId: FLOOR_PALETTES.some((palette) => palette.id === candidate.floorPaletteId)
      ? palettes.floorPaletteId!
      : DEFAULT_FLOOR_PALETTE_ID,
    rugPaletteId: RUG_PALETTES.some((palette) => palette.id === candidate.rugPaletteId)
      ? palettes.rugPaletteId!
      : DEFAULT_RUG_PALETTE_ID,
    bookcasePaletteId: BOOKCASE_PALETTES.some((palette) => palette.id === candidate.bookcasePaletteId)
      ? palettes.bookcasePaletteId!
      : DEFAULT_BOOKCASE_PALETTE_ID,
    pet: petSettings(candidate.pet),
    catId: CAT_OPTIONS.some((cat) => cat.id === candidate.catId)
      ? candidate.catId!
      : DEFAULT_CAT_ID,
    leftWallItem: candidate.leftWallItem === 'window' || candidate.leftWallItem === 'poster'
      ? candidate.leftWallItem
      : DEFAULT_LEFT_WALL_ITEM,
    leftWallPosterBookId: typeof candidate.leftWallPosterBookId === 'string' && books.some((b) => b.id === candidate.leftWallPosterBookId)
      ? candidate.leftWallPosterBookId
      : undefined,
    leftWallWindowStyle: WINDOW_STYLES.some((style) => style.id === candidate.leftWallWindowStyle)
      ? candidate.leftWallWindowStyle!
      : DEFAULT_WINDOW_STYLE_ID,
    leftWallFrameColor: POSTER_FRAME_OPTIONS.some((frame) => frame.id === candidate.leftWallFrameColor)
      ? candidate.leftWallFrameColor!
      : DEFAULT_POSTER_FRAME_ID,
    pictureFrameSize:
      candidate.pictureFrameSize === 'none' ||
      candidate.pictureFrameSize === '1:1' ||
      candidate.pictureFrameSize === '2:1'
        ? candidate.pictureFrameSize
        : candidate.pictureFrameSize === ('1:2' as unknown)
          ? '2:1'
          : DEFAULT_PICTURE_FRAME_SIZE,
    pictureFrameStyleId: PICTURE_FRAME_STYLES.some((style) => style.id === candidate.pictureFrameStyleId)
      ? candidate.pictureFrameStyleId!
      : DEFAULT_PICTURE_FRAME_STYLE_ID,
    pictureFramePhotoUri:
      typeof candidate.pictureFramePhotoUri === 'string' &&
      candidate.pictureFramePhotoUri.length > 0 &&
      !candidate.pictureFramePhotoUri.startsWith('data:')
        ? candidate.pictureFramePhotoUri
        : null,
    onboardingVersion: ONBOARDING_VERSION,
    onboardingStatus: candidate.onboardingStatus === 'in_progress'
      || candidate.onboardingStatus === 'completed'
      || candidate.onboardingStatus === 'skipped'
      ? candidate.onboardingStatus
      : 'not_started',
    onboardingStep: normalizeOnboardingStep(candidate.onboardingStep, candidate.onboardingVersion, candidate.onboardingStatus),
    onboardingAnswers: normalizeOnboardingAnswers(candidate.onboardingAnswers),
    onboardingFrameUnlocked: candidate.onboardingFrameUnlocked === true || ['completed', 'skipped'].includes(String(candidate.onboardingStatus)),
    onboardingRewardPending: candidate.onboardingRewardPending === true,
    onboardingPaywallPending: candidate.onboardingPaywallPending === true,
    claimedMilestones: normalizeClaimedMilestones(candidate.claimedMilestones),
  };
};

const normalizeFavoriteBookIds = (value: unknown, books: Book[]) => {
  const ids = new Set(books.map((book) => book.id));
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string' && ids.has(id)))].slice(0, 3) : [];
};

export const createPersistedState = (state: Omit<PersistedLibraryState, 'readingDays' | 'deskBookIds' | 'readingSessions' | 'activeReadingTimer'> & Partial<Pick<PersistedLibraryState, 'readingSessions' | 'activeReadingTimer'>> & { readingDays?: string[]; deskBookIds?: string[]; completingBookId?: string }): PersistedLibraryState => {
  const legacyReadingDays = normalizeReadingDays(
    (state.readingHistoryVersion ?? 0) >= 1 ? state.legacyReadingDays : state.readingDays,
  );
  const readingFolders = normalizeReadingFolders(state.readingFolders);
  const readingFolderIds = new Set(readingFolders.map((folder) => folder.id));
  const stableBooks = state.books.map((book) => book.status === 'completing'
    ? { ...book, currentPage: book.totalPages, status: 'completed' as const }
    : book);
  const readingBooks = stableBooks.filter((book) => book.status === 'reading');
  const readingBookIds = new Set(readingBooks.map((book) => book.id));
  const deskBookIds = [...new Set((state.deskBookIds ?? []).filter((id) => readingBookIds.has(id)))].slice(-READING_DESK_CAPACITY);
  const activeBookId = readingBooks.some((book) => book.id === state.activeBookId)
    && deskBookIds.includes(state.activeBookId!) ? state.activeBookId : undefined;

  const readingShelves = normalizeShelfIds(state.readingShelves, 'reading-default');
  const completedShelves = normalizeShelfIds(state.completedShelves, 'completed-default');
  const wantToReadShelves = normalizeShelfIds(state.wantToReadShelves, 'want-to-read-default');
  const shelfIds = new Set([...wantToReadShelves, ...readingShelves, ...completedShelves]);
  return {
    legacyRoomLayoutBackup: state.legacyRoomLayoutBackup,
    roomCustomizationVersion: state.roomCustomizationVersion ?? ROOM_CUSTOMIZATION_VERSION,
    profile: state.profile,
    readingFolders,
    ...(() => {
      const stickerCreditState = normalizeStickerCreditState({
        books: stableBooks,
        rewards: state.stickerRewards,
        redemptions: state.stickerRedemptions,
        version: state.stickerCreditVersion,
        migrationSummary: state.stickerCreditMigrationSummary,
      });
      return {
        stickerRewards: stickerCreditState.rewards,
        stickerRedemptions: stickerCreditState.redemptions,
        stickerCreditVersion: stickerCreditState.version,
        stickerCreditMigrationSummary: stickerCreditState.migrationSummary,
      };
    })(),
    readingSessions: (state.readingSessions ?? []).map(normalizeReadingSession)
      .filter((session): session is ReadingSession => Boolean(session)),
    activeReadingTimer: normalizeReadingTimer(state.activeReadingTimer),
    focusSessionId: state.activeReadingTimer?.id === state.focusSessionId ? state.focusSessionId : undefined,
    books: stableBooks.map((book) => {
      const shelves = shelvesForStatus(book.status, { wantToReadShelves, readingShelves, completedShelves });
      return {
        ...book,
        shelfId: shelves.includes(book.shelfId ?? '') ? book.shelfId : shelves[0],
        readingEntries: (book.readingEntries ?? []).map((entry) => ({
          ...entry,
          folderId: entry.folderId && readingFolderIds.has(entry.folderId) ? entry.folderId : undefined,
        })),
      };
    }),
    favoriteBookIds: normalizeFavoriteBookIds(state.favoriteBookIds, stableBooks),
    readingHistoryVersion: READING_HISTORY_VERSION,
    legacyReadingDays,
    readingDays: readingHistoryDays(legacyReadingDays, state.readingSessions ?? []),
    wantToReadShelves,
    readingShelves,
    completedShelves,
    shelfNames: normalizeShelfNames(state.shelfNames, shelfIds),
    collections: state.collections ?? {},
    libraryName: normalizeLibraryName(state.libraryName),
    newBookPosition: state.newBookPosition ?? 'top',
    libraryBackgroundId: state.libraryBackgroundId ?? DEFAULT_LIBRARY_PALETTE_ID,
    libraryShelfStyleId: state.libraryShelfStyleId ?? DEFAULT_SHELF_STYLE_ID,
    libraryWallpaperId: state.libraryWallpaperId ?? DEFAULT_WALLPAPER_EFFECT_ID,
    libraryLightingMode: state.libraryLightingMode ?? DEFAULT_LIBRARY_LIGHTING_MODE,
    libraryPaletteAdaptMode: state.libraryPaletteAdaptMode ?? DEFAULT_LIBRARY_ADAPT_MODE,
    libraryLightsOn: state.libraryLightsOn ?? true,
    libraryFairyLights: state.libraryFairyLights ?? false,
    libraryShelfProps: normalizeShelfProps(state.libraryShelfProps, state.stickerRedemptions),
    libraryPropPlacements: normalizePropPlacements(
      state.libraryPropPlacements,
      normalizeShelfProps(state.libraryShelfProps, state.stickerRedemptions),
    ),
    libraryThemePresetId: state.libraryThemePresetId ?? null,
    deskBookIds,
    activeBookId,
    roomLayout: normalizeOwnedRoomLayout(state.roomLayout, state.stickerRedemptions ?? [], state),
    isLampOn: state.isLampOn,
    ambienceMode: state.ambienceMode,
    wallPaletteId: state.wallPaletteId,
    floorPaletteId: state.floorPaletteId,
    rugPaletteId: state.rugPaletteId,
    bookcasePaletteId: state.bookcasePaletteId,
    catId: state.catId, pet: state.pet,
    leftWallItem: state.leftWallItem,
    leftWallPosterBookId: state.leftWallPosterBookId,
    leftWallWindowStyle: state.leftWallWindowStyle,
    leftWallFrameColor: state.leftWallFrameColor,
    pictureFrameSize: state.pictureFrameSize,
    pictureFrameStyleId: state.pictureFrameStyleId,
    pictureFramePhotoUri: state.pictureFramePhotoUri,
    onboardingVersion: state.onboardingVersion ?? ONBOARDING_VERSION,
    onboardingStatus: state.onboardingStatus ?? 'not_started',
    onboardingStep: state.onboardingStep ?? 0,
    onboardingAnswers: normalizeOnboardingAnswers(state.onboardingAnswers),
    onboardingFrameUnlocked: state.onboardingFrameUnlocked ?? ['completed', 'skipped'].includes(state.onboardingStatus ?? 'not_started'),
    onboardingRewardPending: state.onboardingRewardPending ?? false,
    onboardingPaywallPending: state.onboardingPaywallPending ?? false,
    claimedMilestones: normalizeClaimedMilestones(state.claimedMilestones),
  };
};

const BOOK_COLORS = ['#B95F3B', '#4F7480', '#6D7657', '#6A4D61', '#C58A3C', '#2E4057'];

const normalizeShelfIds = (value: unknown, fallback: string): string[] => {
  const ids = Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))]
    : [];
  return ids.length ? ids : [fallback];
};

const normalizeShelfNames = (value: unknown, shelfIds: Set<string>): Record<string, string> => {
  const candidate = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries([...shelfIds].map((id) => {
    const name = candidate[id];
    return [id, typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : ''];
  }).filter(([, name]) => name));
};

export const deriveBookColor = (workKey: string) => {
  let hash = 0;
  for (let index = 0; index < workKey.length; index += 1) {
    hash = ((hash << 5) - hash + workKey.charCodeAt(index)) | 0;
  }
  return BOOK_COLORS[Math.abs(hash) % BOOK_COLORS.length];
};

type LibraryDataState = Pick<
  LibraryState,
  'stickerRewards' | 'stickerRedemptions' | 'stickerCreditVersion' | 'stickerCreditMigrationSummary' | 'claimedMilestones' | 'roomLayout' | 'roomCustomizationVersion' | 'legacyRoomLayoutBackup' | '_hasHydrated' | 'books' | 'favoriteBookIds' | 'deskBookIds' | 'activeBookId' | 'completingBookId' | 'coverRewardBookId' | 'isLampOn'
    | 'readingSessions' | 'activeReadingTimer' | 'focusSessionId'
    | 'ambienceMode' | 'wallPaletteId' | 'floorPaletteId' | 'rugPaletteId' | 'bookcasePaletteId'
    | 'catId' | 'pet' | 'leftWallItem' | 'leftWallPosterBookId' | 'leftWallWindowStyle' | 'leftWallFrameColor'
    | 'pictureFrameSize' | 'pictureFrameStyleId' | 'pictureFramePhotoUri' | 'profile'
    | 'onboardingVersion' | 'onboardingStatus' | 'onboardingStep' | 'onboardingAnswers' | 'onboardingFrameUnlocked' | 'onboardingRewardPending' | 'onboardingPaywallPending' | 'readingDays' | 'legacyReadingDays' | 'readingHistoryVersion'
    | 'wantToReadShelves' | 'readingShelves' | 'completedShelves' | 'shelfNames' | 'libraryName' | 'libraryBackgroundId' | 'libraryShelfStyleId' | 'libraryWallpaperId' | 'libraryLightingMode' | 'libraryPaletteAdaptMode' | 'libraryLightsOn' | 'libraryFairyLights' | 'libraryShelfProps' | 'libraryPropPlacements' | 'libraryThemePresetId' | 'readingFolders' | 'collections' | 'newBookPosition'
>;

const initialState: LibraryDataState = {
  collections: {},
  _hasHydrated: false,
  roomLayout: createDefaultRoomLayout(),
  roomCustomizationVersion: ROOM_CUSTOMIZATION_VERSION,
  legacyRoomLayoutBackup: undefined,
  books: [],
  readingFolders: [],
  stickerRewards: [],
  stickerRedemptions: [],
  stickerCreditVersion: STICKER_CREDIT_VERSION,
  claimedMilestones: {},
  readingSessions: [],
  activeReadingTimer: undefined,
  focusSessionId: undefined,
  readingDays: [],
  legacyReadingDays: [],
  readingHistoryVersion: READING_HISTORY_VERSION,
  wantToReadShelves: ['want-to-read-default'],
  readingShelves: ['reading-default'],
  completedShelves: ['completed-default'],
  shelfNames: {},
  libraryName: '',
  newBookPosition: 'top',
  libraryBackgroundId: DEFAULT_LIBRARY_PALETTE_ID,
  libraryShelfStyleId: DEFAULT_SHELF_STYLE_ID,
  libraryWallpaperId: DEFAULT_WALLPAPER_EFFECT_ID,
  libraryLightingMode: DEFAULT_LIBRARY_LIGHTING_MODE,
  libraryPaletteAdaptMode: DEFAULT_LIBRARY_ADAPT_MODE,
  libraryLightsOn: true,
  libraryFairyLights: false,
  libraryShelfProps: [],
  libraryPropPlacements: {},
  libraryThemePresetId: null,
  deskBookIds: [],
  favoriteBookIds: [],
  activeBookId: undefined,
  completingBookId: undefined,
  coverRewardBookId: undefined,
  isLampOn: true,
  ambienceMode: 'auto',
  wallPaletteId: DEFAULT_WALL_PALETTE_ID,
  floorPaletteId: DEFAULT_FLOOR_PALETTE_ID,
  rugPaletteId: DEFAULT_RUG_PALETTE_ID,
  bookcasePaletteId: DEFAULT_BOOKCASE_PALETTE_ID,
  catId: DEFAULT_CAT_ID, pet: petSettings(),
  leftWallItem: DEFAULT_LEFT_WALL_ITEM,
  leftWallPosterBookId: undefined,
  leftWallWindowStyle: DEFAULT_WINDOW_STYLE_ID,
  leftWallFrameColor: DEFAULT_POSTER_FRAME_ID,
  pictureFrameSize: DEFAULT_PICTURE_FRAME_SIZE,
  pictureFrameStyleId: DEFAULT_PICTURE_FRAME_STYLE_ID,
  pictureFramePhotoUri: null,
  profile: DEFAULT_PROFILE,
  onboardingVersion: ONBOARDING_VERSION,
  onboardingStatus: 'not_started',
  onboardingStep: 0,
  onboardingAnswers: {},
  onboardingFrameUnlocked: false,
  onboardingRewardPending: false,
  onboardingPaywallPending: false,
};

export const isDefaultRoomSnapshot = (snapshot: PersistedLibraryState) => (
  JSON.stringify(snapshot.roomLayout ?? createDefaultRoomLayout()) === JSON.stringify(createDefaultRoomLayout())
  && snapshot.wallPaletteId === DEFAULT_WALL_PALETTE_ID
  && snapshot.floorPaletteId === DEFAULT_FLOOR_PALETTE_ID
  && snapshot.rugPaletteId === DEFAULT_RUG_PALETTE_ID
  && snapshot.bookcasePaletteId === DEFAULT_BOOKCASE_PALETTE_ID
  && snapshot.catId === DEFAULT_CAT_ID
  && JSON.stringify(petSettings(snapshot.pet)) === JSON.stringify(petSettings())
  && snapshot.leftWallItem === DEFAULT_LEFT_WALL_ITEM
  && snapshot.pictureFramePhotoUri === null
);

export const isDefaultLibrarySnapshot = (snapshot: PersistedLibraryState) => (
  isDefaultRoomSnapshot(snapshot)
  && !(snapshot.stickerRewards?.length)
  && !(snapshot.stickerRedemptions?.length)
  && snapshot.books.length === 0
  && (snapshot.readingFolders?.length ?? 0) === 0
  && (snapshot.readingSessions?.length ?? 0) === 0
  && !snapshot.activeReadingTimer
  && snapshot.readingDays.length === 0
  && (snapshot.readingShelves?.length ?? 1) === 1
  && (snapshot.wantToReadShelves?.length ?? 1) === 1
  && (snapshot.completedShelves?.length ?? 1) === 1
  && Object.keys(snapshot.shelfNames ?? {}).length === 0
  && !Object.keys(snapshot.collections ?? {}).length
  && snapshot.newBookPosition !== 'bottom'
  && normalizeLibraryName(snapshot.libraryName) === ''
  && (snapshot.libraryBackgroundId ?? DEFAULT_LIBRARY_PALETTE_ID) === DEFAULT_LIBRARY_PALETTE_ID
  && (snapshot.libraryShelfStyleId ?? DEFAULT_SHELF_STYLE_ID) === DEFAULT_SHELF_STYLE_ID
  && (snapshot.libraryWallpaperId ?? DEFAULT_WALLPAPER_EFFECT_ID) === DEFAULT_WALLPAPER_EFFECT_ID
  && (snapshot.libraryLightingMode ?? DEFAULT_LIBRARY_LIGHTING_MODE) === DEFAULT_LIBRARY_LIGHTING_MODE
  && (snapshot.libraryPaletteAdaptMode ?? DEFAULT_LIBRARY_ADAPT_MODE) === DEFAULT_LIBRARY_ADAPT_MODE
  && (snapshot.libraryLightsOn ?? true) === true
  && (snapshot.libraryFairyLights ?? false) === false
  && (snapshot.libraryShelfProps?.length ?? 0) === 0
  && Object.keys(snapshot.libraryPropPlacements ?? {}).length === 0
  && (snapshot.libraryThemePresetId ?? null) === null
  && !snapshot.profile.avatar
  && !snapshot.profile.banner && !snapshot.profile.annualGoal && !snapshot.profile.habitGoal && !snapshot.profile.annualHistory?.length && !snapshot.profile.habitHistory?.length
  && snapshot.profile.name === DEFAULT_PROFILE.name
  && snapshot.profile.bio === DEFAULT_PROFILE.bio
  && snapshot.profile.bioAttribution === DEFAULT_PROFILE.bioAttribution
  && snapshot.onboardingStatus === 'not_started'
  && snapshot.onboardingStep === 0
  && Object.keys(snapshot.onboardingAnswers ?? {}).length === 0
);

function tourAddedBook(state: Pick<LibraryState, 'onboardingStatus' | 'onboardingStep' | 'deskBookIds'>, book: Book) {
  if (state.onboardingStatus !== 'in_progress' || state.onboardingStep < TOUR.room || state.onboardingStep > TOUR.library
    || book.status !== 'reading' || state.deskBookIds.length >= READING_DESK_CAPACITY) return {};
  return { onboardingStep: TOUR.start, activeBookId: book.id, deskBookIds: [...state.deskBookIds, book.id] };
}

const transitionTimer = (current: ReadingTimer | undefined, next: ReadingTimer | undefined, action: TimerAction): ReadingTimer | undefined => {
  try { return commitNativeTimer(useLibraryStore.persist.getOptions().name!, current, next, action); }
  catch {
    void import('@/src/components/app-dialog').then(({ showAlert }) => showAlert('Sessão não alterada', 'Não foi possível salvar a alteração neste aparelho. Tente novamente.'));
    return current;
  }
};

export const useLibraryStore = create<LibraryState>()(persist((set, get) => ({
  ...initialState,
  setBookGenres: (id, input) => set(state => {
    const genres = genresOf(input);
    const book = state.books.find(item => item.id === id);
    if (!book) return state;
    const workId = book.openLibraryWorkKey || book.id;
    const spent = new Set(state.stickerRedemptions.flatMap(redemption => redemption.creditIds));
    return {
      books: state.books.map(item => item.id === id ? {...item, genres, genresConfirmed:true} : item),
      stickerRewards: state.stickerRewards.map(reward => reward.workId === workId && !spent.has(workId)
        ? {...reward, genres}
        : reward),
    };
  }),
  redeemStickerPack: (packId) => {
    const state = get();
    const pack = STICKER_PACKS.find(item => item.id === packId);
    if (!pack || pack.campaign || pack.id === 'estudo-encantado' || state.stickerRedemptions.some(item => item.packId === packId)) return false;
    const plan = getStickerRedemptionPlan(pack, state.stickerRewards, state.stickerRedemptions);
    if (!plan.complete || plan.cost === 0) return false;
    const redemption: StickerRedemption = {
      id: `redemption:${pack.id}`,
      packId: pack.id,
      date: new Date().toISOString(),
      creditIds: plan.credits.map(credit => credit.workId),
    };
    set({ stickerRedemptions: [...state.stickerRedemptions, redemption] });
    trackEvent('reward_choice_redeemed', { target_type: 'sticker_pack', item_id: pack.id });
    return true;
  },
  redeemRoomDecor: (modelId) => {
    const state = get();
    const model = decorModel(modelId);
    if (!model || model.campaign || model.cost === 0 || ownsDecor(modelId, state.stickerRedemptions)) return false;
    const plan = getStickerRedemptionPlan(model, state.stickerRewards, state.stickerRedemptions);
    if (!plan.complete) return false;
    set({ stickerRedemptions: [...state.stickerRedemptions, {
      id: `decoration:${modelId}`, packId: modelId, targetType: 'decoration',
      date: new Date().toISOString(), creditIds: plan.credits.map(credit => credit.workId),
    }] });
    trackEvent('reward_choice_redeemed', { target_type: 'decoration', item_id: modelId });
    return true;
  },
  claimMilestoneChoice: (milestoneId, optionId) => {
    const state = get();
    const milestone = MILESTONE_BY_ID[milestoneId];
    if (!milestone || state.claimedMilestones[milestoneId]) return { ok: false };
    const achieved = isMilestoneAchieved(milestoneId, {
      books: state.books,
      readingSessions: state.readingSessions,
      readingDays: state.readingDays,
      annualGoal: state.profile.annualGoal,
    });
    if (!achieved) return { ok: false };
    const now = new Date().toISOString();
    const unownedOptions = milestone.options.filter(
      (opt) => !isMilestoneOptionOwned(opt, state.stickerRewards, state.stickerRedemptions),
    );
    if (unownedOptions.length === 0) {
      const bonusCredit = createMilestoneBonusCredit(milestone, now);
      const hasBonus = state.stickerRewards.some((r) => r.workId === bonusCredit.workId);
      set({
        stickerRewards: hasBonus ? state.stickerRewards : [...state.stickerRewards, bonusCredit],
        claimedMilestones: {
          ...state.claimedMilestones,
          [milestoneId]: { choiceId: 'bonus_choice', kind: 'bonus_choice', date: now },
        },
      });
      trackEvent('milestone_claimed', {
        milestone_id: milestoneId,
        choice_id: 'bonus_choice',
        reward_kind: 'bonus_choice',
      });
      return { ok: true, kind: 'bonus_choice' };
    }
    const chosen = (optionId ? unownedOptions.find((opt) => opt.id === optionId) : undefined) ?? unownedOptions[0];
    if (!chosen) return { ok: false };
    const redemption = createMilestoneRedemption(milestoneId, chosen, now);
    set({
      stickerRedemptions: [...state.stickerRedemptions, redemption],
      claimedMilestones: {
        ...state.claimedMilestones,
        [milestoneId]: { choiceId: chosen.id, kind: chosen.kind, date: now },
      },
    });
    trackEvent('milestone_claimed', {
      milestone_id: milestoneId,
      choice_id: chosen.id,
      reward_kind: chosen.kind,
    });
    return { ok: true, kind: chosen.kind, option: chosen };
  },
  setAmbienceMode: (mode) => set({ ambienceMode: mode }),
  toggleLamp: () => set((state) => ({ isLampOn: !state.isLampOn })),
  setRoomLayout: (layout) => set(state => ({ roomLayout: normalizeOwnedRoomLayout(layout, state.stickerRedemptions) })),
  setWallPaletteId: (id) => set({ wallPaletteId: id }),
  setFloorPaletteId: (id) => set({ floorPaletteId: id }),
  setRugPaletteId: (id) => set({ rugPaletteId: id }),
  setBookcasePaletteId: (id) => set({ bookcasePaletteId: id }),
  setCatId: (id, pet) => set({ catId: id, ...(pet && { pet: petSettings(pet) }) }),
  setLeftWallItem: (item) => set(state=>{
    const layout=state.roomLayout;
    const additions=createDefaultRoomLayout({leftWallItem:item,pictureFrameSize:'none',leftWallPosterBookId:state.leftWallPosterBookId}).pieces.filter(p=>p.category==='window'||p.id==='poster');
    const pieces=layout.pieces.filter(p=>item==='none'?p.id!=='window'&&p.id!=='poster':p.id!==(item==='window'?'window':'poster'));
    for(const p of additions) {
      // Legacy toggle uses the same wall slot, while the editor supports both items independently.
      const free=pieces.filter(other=>isRoomPlacementValid(p,[other]));
      pieces.splice(0,pieces.length,...free,p);
    }
    return {leftWallItem:item,roomLayout:normalizeRoomLayout({...layout,pieces})};
  }),
  setLeftWallPosterBookId: (bookId) => set(state=>({ leftWallPosterBookId:bookId,roomLayout:{...state.roomLayout,pieces:state.roomLayout.pieces.map(p=>p.id==='poster'?{...p,bookId:bookId??'first-book'}:p)} })),
  setLeftWallWindowStyle: (styleId) => set({ leftWallWindowStyle: styleId }),
  setLeftWallFrameColor: (frameId) => set({ leftWallFrameColor: frameId }),
  setPictureFrameSize: (size) => set(state=>({ pictureFrameSize:size,roomLayout:{...state.roomLayout,legacyPhoto:state.roomLayout.pieces.find(p=>p.id==='frame')?.photo??state.roomLayout.legacyPhoto,pieces:size==='none'?state.roomLayout.pieces.filter(p=>p.id!=='frame'):state.roomLayout.pieces.some(p=>p.id==='frame')?state.roomLayout.pieces.map(p=>p.id==='frame'?{...p,aspect:size==='2:1'?'portrait' as const:'square' as const}:p):[...state.roomLayout.pieces,{...createDefaultRoomLayout({pictureFramePhotoUri:state.pictureFramePhotoUri}).pieces.find(p=>p.id==='frame')!,photo:state.roomLayout.legacyPhoto}]}})),
  setPictureFrameStyleId: (styleId) => set({ pictureFrameStyleId: styleId }),
  setPictureFramePhotoUri: (uri) => set(state=>({pictureFramePhotoUri:uri,roomLayout:{...state.roomLayout,pieces:state.roomLayout.pieces.map(p=>p.id==='frame'?{...p,photoUri:uri??undefined,photo:uri?undefined:{source:'none' as const,version:`${Date.now()}`,pending:true,previousPath:p.photo?.storagePath??p.photo?.previousPath},bookId:undefined}:p)}})),
  setLibraryName: (name) => set({ libraryName: normalizeLibraryName(name) }),
  setLibraryBackgroundId: (id) => {
    if (LIBRARY_PALETTES.some((palette) => palette.id === id)) {
      set({ libraryBackgroundId: id, libraryThemePresetId: null });
    }
  },
  setLibraryShelfStyleId: (id) => {
    if (SHELF_STYLES.some((style) => style.id === id)) {
      set({ libraryShelfStyleId: id, libraryThemePresetId: null });
    }
  },
  setLibraryWallpaperId: (id) => {
    if (LIBRARY_WALLPAPER_EFFECTS.some((effect) => effect.id === id)) {
      set((state) => ({
        libraryWallpaperId: id,
        libraryFairyLights: id === 'fairylights' ? true : state.libraryFairyLights,
        libraryThemePresetId: null,
      }));
    }
  },
  setLibraryLightingMode: (mode) => set({
    libraryLightingMode: normalizeLibraryLightingMode(mode),
    libraryThemePresetId: null,
  }),
  setLibraryPaletteAdaptMode: (mode) => set({
    libraryPaletteAdaptMode: normalizeLibraryAdaptMode(mode),
    libraryThemePresetId: null,
  }),
  toggleLibraryLights: () => set((state) => ({ libraryLightsOn: !state.libraryLightsOn })),
  setLibraryFairyLights: (enabled) => set({
    libraryFairyLights: Boolean(enabled),
    libraryThemePresetId: null,
  }),
  toggleLibraryShelfProp: (propId) => set((state) => {
    if (!SHELF_PROPS.some((prop) => prop.id === propId) || (CHRISTMAS_LIBRARY_PROPS.includes(propId as typeof CHRISTMAS_LIBRARY_PROPS[number]) && !hasChristmasGift(state.stickerRedemptions))) return state;
    const exists = state.libraryShelfProps.includes(propId);
    const next = exists
      ? state.libraryShelfProps.filter((id) => id !== propId)
      : [...state.libraryShelfProps.slice(-(MAX_SHELF_PROPS - 1)), propId];
    return {
      libraryShelfProps: next,
      libraryPropPlacements: normalizePropPlacements(state.libraryPropPlacements, next),
      libraryThemePresetId: null,
    };
  }),
  moveLibraryShelfProp: (propId, shelfIndex, position) => set((state) => {
    if (!state.libraryShelfProps.includes(propId)) return state;
    const nextShelfIndex = Math.max(0, Math.floor(shelfIndex));
    const nextPosition = Math.max(0, Math.floor(position));
    const prev = state.libraryPropPlacements[propId];
    if (prev && prev.shelfIndex === nextShelfIndex && prev.position === nextPosition) return state;
    return {
      libraryPropPlacements: {
        ...state.libraryPropPlacements,
        [propId]: { shelfIndex: nextShelfIndex, position: nextPosition },
      },
    };
  }),
  reorderLibraryBook: (bookId, row, index) => set(state =>
    reorderShelfBooks(state, { bookId, row, index })),
  applyLibraryThemePreset: (presetId) => {
    const preset = getLibraryThemePreset(presetId);
    if (preset) get().saveLibraryAppearance({ ...preset, themePresetId: preset.id });
  },
  saveLibraryAppearance: (draft, layout) => set(state => {
    const props = normalizeShelfProps(draft.shelfProps, state.stickerRedemptions);
    const main = layout?.moves.length || layout?.sort
      ? arrangeShelves({ ...state, books: mainLibraryBooks(state.books), wantToReadShelves: [] }, layout.moves, layout.sort)
      : undefined;
    return {
      ...(main && {
        readingShelves: main.readingShelves,
        completedShelves: main.completedShelves,
        books: [...main.books, ...state.books.filter(book => book.status === 'want-to-read')],
      }),
      newBookPosition: layout?.position ?? state.newBookPosition,
      libraryBackgroundId: draft.backgroundId,
      libraryWallpaperId: draft.wallpaperId,
      libraryShelfStyleId: draft.shelfStyleId,
      libraryLightingMode: draft.lightingMode,
      libraryPaletteAdaptMode: draft.adaptMode,
      libraryFairyLights: draft.fairyLights,
      libraryLightsOn: draft.lightsOn,
      libraryShelfProps: props,
      libraryPropPlacements: normalizePropPlacements(layout?.placements ?? state.libraryPropPlacements, props),
      libraryThemePresetId: draft.themePresetId,
    };
  }),
  addLibraryShelf: (status) => {
    const id = createShelfId(status);
    set((state) => status === 'reading'
      ? { readingShelves: [...state.readingShelves, id] }
      : status === 'completed'
        ? { completedShelves: [...state.completedShelves, id] }
        : { wantToReadShelves: [...state.wantToReadShelves, id] });
    return id;
  },
  renameLibraryShelf: (shelfId, name) => set((state) => {
    const trimmedName = name.trim().slice(0, 40);
    if (!trimmedName || !state.readingShelves.includes(shelfId)
      && !state.completedShelves.includes(shelfId) && !state.wantToReadShelves.includes(shelfId)) return state;
    return { shelfNames: { ...state.shelfNames, [shelfId]: trimmedName } };
  }),
  removeLibraryShelf: (status, shelfId) => {
    let removed = false;
    set((state) => {
      const shelves = status === 'reading' ? state.readingShelves
        : status === 'completed' ? state.completedShelves : state.wantToReadShelves;
      if (shelves[0] === shelfId || !shelves.includes(shelfId) || state.books.some((book) => book.shelfId === shelfId)) return state;
      const shelfNames = { ...state.shelfNames };
      delete shelfNames[shelfId];
      removed = true;
      return status === 'reading'
        ? { readingShelves: shelves.filter((id) => id !== shelfId), shelfNames }
        : status === 'completed'
          ? { completedShelves: shelves.filter((id) => id !== shelfId), shelfNames }
          : { wantToReadShelves: shelves.filter((id) => id !== shelfId), shelfNames };
    });
    return removed;
  },
  moveBookToShelf: (bookId, shelfId) => set((state) => {
    const book = state.books.find((item) => item.id === bookId);
    if (!book) return state;
    const shelves = shelvesForStatus(book.status, state);
    if (!shelves.includes(shelfId)) return state;
    if (book.shelfId === shelfId) return state;
    const allocation = allocateBookShelf(state, book.status === 'completing' ? 'reading' : book.status, shelfId, bookId);
    return {
      ...allocation,
      books: state.books.map((item) => item.id === bookId ? { ...item, shelfId: allocation.shelfId } : item),
    };
  }),
  updateProfile: (input) => set((state) => {
    if (input.name !== undefined && !input.name.trim()) return state;
    const next = normalizeProfile({ ...state.profile, ...input });
    return { profile: next };
  }),
  setOnboardingAnswers: (answers) => set((state) => ({
    onboardingAnswers: normalizeOnboardingAnswers({ ...state.onboardingAnswers, ...answers }),
  })),
  setOnboardingStep: (step) => set((state) => {
    if (state.onboardingStatus === 'not_started') trackEvent('onboarding_started', { version: ONBOARDING_VERSION });
    return {
      onboardingVersion: ONBOARDING_VERSION,
      onboardingStatus: 'in_progress',
      onboardingStep: normalizeOnboardingStep(step, ONBOARDING_VERSION, 'in_progress'),
    };
  }),
  completeOnboarding: (authenticated) => set((state) => {
    if (state.onboardingStatus === 'completed') return state;
    const path = state.onboardingAnswers.path;
    trackEvent('onboarding_completed', {
      final_step: state.onboardingStep,
      final_step_name: onboardingStepName(state.onboardingStep),
      ...(path ? { path } : {}),
      ...(authenticated !== undefined ? { authenticated } : {}),
    });
    if (!state.onboardingFrameUnlocked) trackEvent('room_item_unlocked', { item: 'frame', source: 'onboarding', outcome: 'completed' });
    return {
      onboardingVersion: ONBOARDING_VERSION,
      onboardingStatus: 'completed',
      onboardingFrameUnlocked: true,
      onboardingRewardPending: state.onboardingRewardPending || !state.onboardingFrameUnlocked,
      onboardingPaywallPending: state.onboardingPaywallPending || !state.onboardingFrameUnlocked,
      onboardingStep: ONBOARDING_STEPS - 1,
    };
  }),
  skipOnboarding: (authenticated) => set((state) => {
    if (state.onboardingStatus === 'skipped') return state;
    const path = state.onboardingAnswers.path;
    trackEvent('onboarding_skipped', {
      final_step: state.onboardingStep,
      final_step_name: onboardingStepName(state.onboardingStep),
      ...(path ? { path } : {}),
      ...(authenticated !== undefined ? { authenticated } : {}),
    });
    if (!state.onboardingFrameUnlocked) trackEvent('room_item_unlocked', { item: 'frame', source: 'onboarding', outcome: 'skipped' });
    return {
      onboardingVersion: ONBOARDING_VERSION,
      onboardingStatus: 'skipped',
      onboardingFrameUnlocked: true,
      onboardingRewardPending: false,
      onboardingPaywallPending: false,
    };
  }),
  restartOnboarding: () => {
    trackEvent('onboarding_started', { version: ONBOARDING_VERSION });
    set({
      onboardingVersion: ONBOARDING_VERSION,
      onboardingStatus: 'in_progress',
      onboardingStep: 0,
    });
  },
  addOpenLibraryBook: (result, options = {}) => set((state) => {
    if (state.books.some((book) => book.id === result.workKey)) return state;
    if (!result.title.trim() || !Number.isInteger(result.totalPages) || result.totalPages < 0 || result.totalPages > 99_999) return state;
    const status = options.status ?? 'reading';
    const newBook: Book = {
      addedAt: Date.now(),
      id: result.workKey,
      source: 'open-library',
      openLibraryWorkKey: result.workKey,
      openLibraryEditionKey: result.editionKey,
      catalogIsbn: result.isbn,
      publisher: result.publisher,
      artwork: result.thickness ? { faces: {}, thickness: result.thickness } : undefined,
      coverId: result.coverId,
      coverUrl: result.coverUrl,
      isbn: result.isbn,
      firstPublishYear: result.firstPublishYear,
      title: result.title.trim(),
      authors: result.authors,
      author: result.author.trim() || 'Autor desconhecido',
      coverColor: deriveBookColor(result.workKey),
      totalPages: result.totalPages,
      currentPage: status === 'completed' ? result.totalPages : 0,
      status,
      isFavorite: status === 'completed' && options.isFavorite === true,
      rating: normalizeBookRating(options.rating),
      categoryRatings: normalizeBookCategoryRatings(options.categoryRatings),
      notes: options.notes?.trim() || undefined,
      ...(result.series ? { series: result.series } : {}),
      ...(options.genres !== undefined ? { genres: genresOf(options.genres), genresConfirmed: true } : {}),
    };
    trackEvent('book_added', { source: 'catalog', status });
    const added = status === 'completed' ? recordCompletion(newBook, options.date) : newBook;
    const layout = placeNewBook(state, added, options.shelfId);
    return { ...layout, ...tourAddedBook(state, newBook), coverRewardBookId: status === 'completed' ? newBook.id : state.coverRewardBookId };
  }),
  addCustomBook: (bookData, requestedShelfId, status = 'reading') => set((state) => {
    if (!bookData.title.trim() || !Number.isInteger(bookData.totalPages)
      || bookData.totalPages < 0 || bookData.totalPages > 99_999) return state;
    const id = `custom-${Date.now()}`;
    const normalizedArtwork = normalizeBookArtwork(bookData.artwork);
    const newBook: Book = {
      addedAt: Date.now(),
      id,
      source: 'manual',
      isbn: bookData.isbn?.trim() || undefined,
      asin: normalizeAsin(bookData.asin),
      artwork: normalizedArtwork,
      coverUrl: bookData.coverUrl,
      openLibraryEditionKey: bookData.openLibraryEditionKey,
      catalogIsbn: bookData.catalogIsbn,
      openLibraryWorkKey: bookData.openLibraryWorkKey,
      publisher: bookData.publisher,
      title: bookData.title.trim(),
      author: bookData.author.trim() || 'Autor desconhecido',
      coverColor: bookData.coverColor || '#B95F3B',
      totalPages: bookData.totalPages,
      currentPage: 0,
      status,
    };
    trackEvent('book_added', { source: 'manual', status });
    const layout = placeNewBook(state, newBook, requestedShelfId);
    return { ...layout, ...tourAddedBook(state, newBook) };
  }),
  updateBookArtwork: (bookId, input) => set(state => ({
    books: state.books.map(book => book.id === bookId ? {
      ...book,
      artwork: input.artwork === undefined ? book.artwork : normalizeBookArtwork(input.artwork),
      ...input.details,
      ...input.catalog,
      coverUrl: input.coverUrl === null ? undefined : input.coverUrl ?? book.coverUrl,
      asin: input.details ? normalizeAsin(input.details.asin) : normalizeAsin(input.asin) ?? book.asin,
    } : book),
  })),
  updateBookSeries: (bookId, series) => set((state) => {
    const current = state.books.find((book) => book.id === bookId);
    if (!current) return state;
    if (
      current.series?.collectionId === series?.collectionId
      && current.series?.title === series?.title
      && current.series?.position === series?.position
      && current.series?.positionLabel === series?.positionLabel
      && current.series?.totalBooks === series?.totalBooks
    ) {
      return state;
    }
    return {
      books: state.books.map((book) => book.id === bookId ? {
        ...book,
        ...(series ? { series } : { series: undefined }),
      } : book),
    };
  }),
  setDominantCoverColor: (bookId, coverUrl, color) => set((state) => {
    if (!/^#[0-9A-F]{6}$/i.test(color)) return state;
    const book = state.books.find(item => item.id === bookId && item.coverUrl === coverUrl);
    if (!book || book.dominantCoverColor === color) return state;
    return { books: state.books.map(item => item === book ? { ...item, dominantCoverColor: color } : item) };
  }),
  updateBookCoverColor: (bookId, color) => set((state) => {
    if (!/^#[0-9A-F]{6}$/i.test(color)) return state;
    return {
      books: state.books.map((book) => book.id === bookId ? { ...book, coverColor: color } : book),
    };
  }),
  setShelfFace: (bookId, face) => set(state => ({
    books: state.books.map(book => book.id === bookId && book.artwork?.faces.spine
      ? { ...book, shelfFace: face === 'cover' ? face : undefined }
      : book),
  })),
  toggleFavoriteBook: (bookId) => set((state) => {
    if (state.favoriteBookIds.includes(bookId)) return { favoriteBookIds: state.favoriteBookIds.filter((id) => id !== bookId) };
    if (state.favoriteBookIds.length >= 3 || !state.books.some((book) => book.id === bookId)) return state;
    return { favoriteBookIds: [...state.favoriteBookIds, bookId] };
  }),
  removeBook: (bookId) => set((state) => {
    const nextBooks = state.books.filter((book) => book.id !== bookId);
    const nextActive = state.activeBookId === bookId ? undefined : state.activeBookId;
    return {
      books: nextBooks,
      favoriteBookIds: state.favoriteBookIds.filter((id) => id !== bookId),
      deskBookIds: state.deskBookIds.filter((id) => id !== bookId),
      activeBookId: nextActive,
      completingBookId: state.completingBookId === bookId ? undefined : state.completingBookId,
    };
  }),
  removeFromDesk: (bookId) => {
    const { deskBookIds, activeBookId, activeReadingTimer } = get();
    if (!deskBookIds.includes(bookId) || activeReadingTimer?.bookId === bookId) return;
    const remaining = deskBookIds.filter(id => id !== bookId);
    const nextActive = activeBookId === bookId ? remaining[0] : activeBookId;
    set({ deskBookIds: remaining, activeBookId: nextActive });

    // Undo only this change, never overwrite a newer selection or account snapshot.
    return () => {
      const current = get();
      if (current.deskBookIds !== remaining || current.activeBookId !== nextActive) return;
      if (!current.books.some(book => book.id === bookId && book.status === 'reading')) return;
      set({ deskBookIds, activeBookId });
    };
  },
  selectActiveBook: (bookId) => {
    let selected = false;
    set((state) => {
      if (state.completingBookId) return state;
      const book = state.books.find((item) => item.id === bookId);
      if (!book || book.status === 'completed' || book.status === 'completing') return state;
      if (!state.deskBookIds.includes(bookId) && state.deskBookIds.length >= READING_DESK_CAPACITY) return state;

      const deskBookIds = state.deskBookIds.includes(bookId)
        ? state.deskBookIds
        : [...state.deskBookIds, bookId];
      selected = true;
      if (book.status === 'want-to-read') {
        const remaining = { ...state, books: state.books.filter(item => item.id !== bookId) };
        return {
          activeBookId: bookId,
          deskBookIds,
          ...insertLibraryBooks(remaining, [{ ...book, status: 'reading' }], state.newBookPosition),
        };
      }
      return book.status === 'reading' ? { activeBookId: bookId, deskBookIds } : state;
    });
    if (selected && get().onboardingStatus === 'in_progress'
      && get().onboardingStep >= TOUR.room && get().onboardingStep <= TOUR.library) {
      get().setOnboardingStep(TOUR.start);
    }
    return selected;
  },
  startReadingTimer: (bookId) => {
    let started = false;
    let startedId = '';
    set((state) => {
      const book = state.books.find((item) => item.id === bookId);
      if (state.activeReadingTimer || !book || book.status !== 'reading' || !state.deskBookIds.includes(bookId)) return state;
      const now = new Date().toISOString();
      started = true;
      startedId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const activeReadingTimer = transitionTimer(undefined, {
        id: startedId,
        bookId: book.id,
        bookTitle: book.title,
        bookAuthor: book.author,
        coverUrl: book.coverUrl,
        coverColor: book.coverColor,
        totalPages: book.totalPages,
        startingPercent: book.totalPages ? book.currentPercent : bookPercent(book),
        startingPage: book.currentPage,
        startedAt: now,
        phase: 'running',
        elapsedMs: 0,
        segmentStartedAt: now,
      }, 'start');
      if (!activeReadingTimer) return state;
      return {
        ...(activeReadingTimer.id === startedId && state.onboardingStatus === 'in_progress' && state.onboardingStep === TOUR.start && state.activeBookId === bookId ? { onboardingStep: TOUR.memory } : {}),
        activeReadingTimer,
        focusSessionId: undefined,
      };
    });
    started = started && get().activeReadingTimer?.id === startedId;
    if (started) trackEvent('reading_session_started');
    return started;
  },
  pauseReadingTimer: () => set((state) => {
    const timer = state.activeReadingTimer;
    if (!timer || timer.phase === 'paused') return state;
    const activeReadingTimer = transitionTimer(timer, {
      ...timer,
      phase: 'paused',
      elapsedMs: timer.phase === 'running' ? getReadingTimerElapsedMs(timer) : timer.elapsedMs,
      segmentStartedAt: undefined,
      endedAt: undefined,
    }, timer.phase === 'review' ? 'return' : 'pause');
    return {
      ...(activeReadingTimer?.id === timer.id && activeReadingTimer.phase === 'paused' && state.onboardingStatus === 'in_progress' && state.onboardingStep === TOUR.pause && state.activeBookId === timer.bookId ? { onboardingStep: TOUR.resume } : {}),
      activeReadingTimer,
    };
  }),
  resumeReadingTimer: () => set((state) => {
    let timer = state.activeReadingTimer;
    if (!timer || timer.phase === 'running') return state;
    // Native controls accept resume only after returning from review to paused.
    if (timer.phase === 'review') {
      const paused = transitionTimer(timer, { ...timer, phase: 'paused', endedAt: undefined }, 'return');
      if (paused?.id !== timer.id || paused.phase !== 'paused') return { activeReadingTimer: paused };
      timer = paused;
    }
    const activeReadingTimer = transitionTimer(timer, {
      ...timer,
      phase: 'running',
      segmentStartedAt: new Date().toISOString(),
      endedAt: undefined,
    }, 'resume');
    if (activeReadingTimer?.phase === 'running' && activeReadingTimer.id === timer.id) trackEvent('reading_session_resumed');
    return {
      ...(activeReadingTimer?.id === timer.id && activeReadingTimer.phase === 'running' && state.onboardingStatus === 'in_progress' && state.onboardingStep === TOUR.resume && state.activeBookId === timer.bookId ? { onboardingStep: TOUR.memory } : {}),
      activeReadingTimer,
    };
  }),
  finishReadingTimer: () => set((state) => {
    const timer = state.activeReadingTimer;
    if (!timer || timer.phase === 'review') return state;
    return {
      activeReadingTimer: transitionTimer(timer, {
        ...timer,
        phase: 'review',
        elapsedMs: getReadingTimerElapsedMs(timer),
        segmentStartedAt: undefined,
        endedAt: new Date().toISOString(),
      }, 'review'),
    };
  }),
  discardReadingTimer: () => set((state) => state.activeReadingTimer
    ? { activeReadingTimer: transitionTimer(state.activeReadingTimer, undefined, 'clear') }
    : state),
  saveReadingSession: (input) => {
    let saved: (ReadingSession & { source: 'timer'; endedAt: string; startedAt: string; durationSeconds: number }) | undefined;
    set((state) => {
      let timer = state.activeReadingTimer;
      try {
        const nativeState = readNativeTimer(useLibraryStore.persist.getOptions().name!, timer);
        if (nativeState) timer = nativeState.timer ?? undefined;
      } catch {
        void import('@/src/components/app-dialog').then(({ showAlert }) => showAlert('Sessão não salva', 'Não foi possível ler a sessão neste aparelho. Tente novamente.'));
        return state;
      }
      if (timer?.id !== state.activeReadingTimer?.id) return { activeReadingTimer: timer };
      const name = input.name.trim().slice(0, 80);
      const book = timer ? state.books.find((item) => item.id === timer.bookId) : undefined;
      if (!timer || timer.phase !== 'review' || !name
        || !validRange(input, timer.totalPages)
        || (input.endingPercent !== undefined && input.startingPercent !== (timer.startingPercent ?? pagePercent(timer.startingPage, timer.totalPages)))
        || !Number.isInteger(input.endingPage)
        || input.endingPage < timer.startingPage || input.endingPage > Math.min(timer.totalPages, book?.totalPages ?? timer.totalPages)
        || !timer.endedAt) return state;

      if (transitionTimer(timer, undefined, 'clear')) return state;
      const description = input.description?.trim().slice(0, 500) || undefined;
      const pagesRead = input.endingPage - timer.startingPage;
      saved = {
        source: 'timer',
        readingDate: localDateKey(new Date(timer.endedAt)),
        createdAt: timer.endedAt,
        id: timer.id,
        bookId: timer.bookId,
        bookTitle: timer.bookTitle,
        bookAuthor: timer.bookAuthor,
        coverUrl: timer.coverUrl,
        coverColor: timer.coverColor,
        totalPages: timer.totalPages,
        name,
        description,
        startingPercent: input.startingPercent,
        endingPercent: input.endingPercent,
        startingPage: timer.startingPage,
        endingPage: input.endingPage,
        pagesRead,
        startedAt: timer.startedAt,
        endedAt: timer.endedAt,
        durationSeconds: Math.floor(timer.elapsedMs / 1000),
      };

      const readingDate = saved.readingDate;
      const books = book && book.status === 'reading'
        ? state.books.map((item) => item.id === book.id ? advanceBook(item, input.endingPage, readingDate, input.endingPercent) : item)
        : state.books;
      const readingDays = readingHistoryDays(state.legacyReadingDays ?? [], [saved, ...state.readingSessions]);
      return {
        activeReadingTimer: undefined,
        readingSessions: [saved, ...state.readingSessions],
        ...(state.onboardingStatus === 'in_progress'
          && state.onboardingStep >= TOUR.start && state.onboardingStep < TOUR.goal
          && state.activeBookId === timer.bookId ? { onboardingStep: TOUR.goal } : {}),
        books,
        readingDays,
      };
    });
    if (saved) trackEvent('reading_session_saved', { ...readingEventProperties(saved, get().readingSessions.length), source: 'timer', duration_seconds: saved.durationSeconds ?? 0, pages_read: saved.pagesRead });
    return saved;
  },
  addManualReading: (bookId, input) => {
    let saved: ReadingSession | undefined;
    set((state) => {
      const book = state.books.find((item) => item.id === bookId);
      if (!book || book.status === 'completing' || state.activeReadingTimer?.bookId === bookId
        || state.readingSessions.some((session) => session.id === input.id)) return state;
      saved = normalizeReadingSession({ ...input, source: 'manual', createdAt: new Date().toISOString(),
        bookId, bookTitle: book.title, bookAuthor: book.author, coverUrl: book.coverUrl,
        coverColor: book.coverColor, totalPages: book.totalPages, name: input.name.trim() || 'Leitura',
        pagesRead: input.endingPage - input.startingPage });
      if (!saved || (saved.durationSeconds !== undefined && saved.durationSeconds <= 0) || saved.readingDate > localDateKey(new Date()) || (saved.pagesRead === 0 && saved.endingPercent === saved.startingPercent && !(saved.durationSeconds && saved.durationSeconds > 0))) { saved = undefined; return state; }
      const readingSessions = [saved, ...state.readingSessions];
      const guided = state.onboardingStatus === 'in_progress' && state.onboardingStep === TOUR.start && state.activeBookId === bookId;
      return { ...(guided ? { onboardingStep: TOUR.goal } : {}), readingSessions, readingDays: readingHistoryDays(state.legacyReadingDays ?? [], readingSessions),
        books: state.books.map((item) => item.id === bookId && item.status === 'reading'
          ? advanceBook(item, input.endingPage, input.readingDate, input.endingPercent) : item) };
    });
    if (saved) trackEvent('reading_session_saved', { ...readingEventProperties(saved, get().readingSessions.length), source: 'manual', pages_read: saved.pagesRead,
      ...(saved.durationSeconds === undefined ? {} : { duration_seconds: saved.durationSeconds }) });
    return saved;
  },
  updateReadingSession: (sessionId, input) => set((state) => {
    const existing = state.readingSessions.find((session) => session.id === sessionId);
    if (!existing) return state;
    const book = state.books.find((item) => item.id === existing.bookId);
    if (book && input.endingPage > book.totalPages) return state;
    const updated = normalizeReadingSession({ ...existing, ...input, name: input.name.trim() || 'Leitura',
      ...(existing.source === 'timer' ? { durationSeconds: existing.durationSeconds } : {}),
      pagesRead: input.endingPage - (input.startingPage ?? existing.startingPage) });
    if (!updated || updated.readingDate > localDateKey(new Date())
      || (updated.pagesRead === 0 && updated.endingPercent === updated.startingPercent && !(updated.durationSeconds && updated.durationSeconds > 0))) return state;
    const readingSessions = state.readingSessions.map((session) => session.id === sessionId ? updated : session);
    return { readingSessions, readingDays: readingHistoryDays(state.legacyReadingDays ?? [], readingSessions),
      books: state.books.map((item) => item.id === existing.bookId && item.status === 'reading'
        ? advanceBook(item, updated.endingPage, updated.readingDate, updated.endingPercent) : item) };
  }),
  removeReadingSession: (sessionId) => set((state) => {
    const readingSessions = state.readingSessions.filter((session) => session.id !== sessionId);
    return { readingSessions, readingDays: readingHistoryDays(state.legacyReadingDays ?? [], readingSessions) };
  }),
  setReadingPlan: (bookId, plan, total) => set(state => {
    const book = state.books.find(item => item.id === bookId);
    if (!book || book.status !== 'reading' || (plan && !validPlan(plan))) return state;
    const totalPages = book.totalPages || total || 0;
    if (plan && (!Number.isInteger(totalPages) || totalPages <= book.currentPage || totalPages > 99999)) return state;
    return { books: state.books.map(item => item === book ? { ...book, totalPages, currentPage: book.totalPages ? book.currentPage : percentPage(bookPercent(book), totalPages), readingPlan: plan } : item) };
  }),
  updateProgress: (bookId, page) => set((state) => {
    if (!Number.isInteger(page)) return state;
    const book = state.books.find((item) => item.id === bookId && item.status === 'reading');
    if (!book || page < 0 || page > book.totalPages || page === book.currentPage) return state;
    trackEvent('reading_marker_corrected');
    return { books: state.books.map((item) => item.id === bookId ? withProgress({ ...item, currentPercent: undefined }, page, localDateKey(new Date())) : item) };
  }),
  reopenBook: (bookId) => set((state) => {
    const book = state.books.find((item) => item.id === bookId);
    if (!book || book.status !== 'completed') return state;
    const allocation = allocateBookShelf(state, 'reading', state.readingShelves[0], bookId);
    return { ...allocation, books: state.books.map((item) => item.id === bookId
      ? { ...item, status: 'reading', completedOn: undefined, completions: completionHistory(item), shelfId: allocation.shelfId } : item) };
  }),
  setCardStyle: (kind, bookId, id, style) => set(state => {
    const saved = cardStyle(style);
    if (!saved) return state;
    if (kind === 'session') return {
      readingSessions: state.readingSessions.map(item => item.id === id && item.bookId === bookId
        ? { ...item, cardStyle: saved } : item),
    };
    return { books: state.books.map(book => book.id === bookId ? {
      ...book, completions: book.completions?.map(item => item.id === id ? { ...item, cardStyle: saved } : item),
    } : book) };
  }),
  updateBookCompletion: (bookId, completionId, input) => set(state => {
    if (!isReadingDate(input.date) || input.date > localDateKey(new Date())
      || (input.rating !== undefined && !isBookRating(input.rating))) return state;
    return { books: state.books.map(book => {
      const history = book.completions;
      if (book.id !== bookId || !history?.some(item => item.id === completionId)) return book;
      const review = {
        rating: input.rating,
        notes: input.notes?.trim() || undefined,
        categoryRatings: normalizeBookCategoryRatings(input.categoryRatings),
      };
      return {
        ...book,
        isFavorite: input.isFavorite ?? book.isFavorite,
        ...(book.status === 'completed' && history.at(-1)?.id === completionId ? { ...review, completedOn: input.date } : {}),
        completions: history.map(item => item.id === completionId ? { ...item, ...review, date: input.date } : item),
      };
    }) };
  }),
  updateCompletedOn: (bookId, date) => set((state) => {
    if (!isReadingDate(date) || date > localDateKey(new Date())) return state;
    return { books: state.books.map(book => {
      if (book.id !== bookId || book.status !== 'completed') return book;
      const history = completionHistory(book);
      const latest = history.at(-1) ?? completionSnapshot(book, 'legacy', date);
      return { ...book, completedOn: date, completions: [...history.slice(0, -1), { ...latest, date }] };
    }) };
  }),
  updateTotalPages: (bookId, totalPages) => set((state) => {
    if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 99_999
      || state.completingBookId === bookId) return state;
    const currentBook = state.books.find((book) => book.id === bookId);
    if (!currentBook || currentBook.totalPages === totalPages) return state;
    return { books: state.books.map((book) => book.id === bookId ? {
      ...book,
      totalPages,
      currentPage: book.status === 'completed' ? totalPages : book.currentPercent !== undefined
        ? percentPage(book.currentPercent, totalPages) : clampPage(book.currentPage, totalPages),
      readingEntries: (book.readingEntries ?? []).map((entry) => entry.page && entry.page > totalPages
        ? { ...entry, page: undefined }
        : entry),
    } : book) };
  }),
  updateOpinion: (bookId, input) => set((state) => ({
    books: state.books.map((book) => book.id === bookId ? {
      ...book,
      isFavorite: book.status === 'completed' || book.completions?.length ? input.isFavorite ?? book.isFavorite : undefined,
      rating: input.rating === undefined ? book.rating
        : input.rating === null ? undefined
          : normalizeBookRating(input.rating),
      categoryRatings: input.categoryRatings === undefined ? book.categoryRatings : normalizeBookCategoryRatings(input.categoryRatings),
      notes: input.notes === undefined ? book.notes : input.notes,
  } : book),
  })),
  dismissCoverReward: () => set({ coverRewardBookId: undefined }),
  completeBook: (bookId, input = {}) => set((state) => {
    const book = state.books.find((item) => item.id === bookId);
    if (!book || book.status === 'completed' || state.completingBookId === bookId) return state;
    trackEvent('book_completed');
    const allocation = allocateBookShelf(state, 'completed', state.completedShelves[0], bookId);
    return {
      coverRewardBookId: bookId,
      activeBookId: state.activeBookId === bookId ? undefined : state.activeBookId,
      deskBookIds: state.deskBookIds.filter((id) => id !== bookId),
      ...allocation,
      books: state.books.map((item) => item.id === bookId ? recordCompletion({
        ...item,
        status: 'completed',
        currentPage: item.totalPages,
        shelfId: allocation.shelfId,
        isFavorite: input.isFavorite ?? item.isFavorite,
        rating: input.rating === undefined ? item.rating
          : input.rating === null ? undefined : normalizeBookRating(input.rating),
        categoryRatings: input.categoryRatings === undefined ? item.categoryRatings : normalizeBookCategoryRatings(input.categoryRatings),
        notes: input.notes === undefined ? item.notes : input.notes.trim() || undefined,
        ...(input.genres !== undefined ? { genres: genresOf(input.genres), genresConfirmed: true } : {}),
      }, input.date) : item),
    };
  }),
  addReadingEntry: (bookId, input) => set((state) => {
    const book = state.books.find((item) => item.id === bookId);
    const title = input.title?.trim() ?? '';
    const text = input.text.trim();
    if (!book || (!title && !text) || (input.page !== undefined
      && (!Number.isInteger(input.page) || input.page < 1 || input.page > book.totalPages))) return state;
  const entry: ReadingEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: title || undefined,
      text,
      createdAt: new Date().toISOString(),
      page: input.page,
      isFavorite: input.isFavorite === true,
      color: READING_NOTE_COLORS.includes(input.color as typeof READING_NOTE_COLORS[number]) ? input.color : undefined,
      stickerIds: allowedStickers(input.stickerIds, state.stickerRewards, 3, state.stickerRedemptions),
      tags: normalizeReadingNoteTags(input.tags),
      folderId: state.readingFolders.some((folder) => folder.id === input.folderId) ? input.folderId : undefined,
    };
    trackEvent('reading_note_created');
    return {
      ...(state.onboardingStatus === 'in_progress' && state.onboardingStep >= TOUR.start
        && state.onboardingStep <= TOUR.memory && state.activeReadingTimer?.bookId === bookId
        && state.activeBookId === bookId ? { onboardingStep: TOUR.finish } : {}),
      books: state.books.map((item) => item.id === bookId
      ? { ...item, readingEntries: [entry, ...(item.readingEntries ?? [])] }
      : item) };
  }),
  updateReadingEntry: (bookId, entryId, input) => set((state) => {
    const book = state.books.find((item) => item.id === bookId);
    const title = input.title?.trim() ?? '';
    const text = input.text.trim();
    if (!book || (!title && !text) || (input.page !== undefined
      && (!Number.isInteger(input.page) || input.page < 1 || input.page > book.totalPages))) return state;
    return { books: state.books.map((item) => item.id === bookId ? {
      ...item,
      readingEntries: (item.readingEntries ?? []).map((entry) => entry.id === entryId
        ? {
          ...entry,
          title: input.title === undefined ? entry.title : title || undefined,
          text,
          page: input.page,
          isFavorite: input.isFavorite ?? entry.isFavorite,
          color: READING_NOTE_COLORS.includes(input.color as typeof READING_NOTE_COLORS[number]) ? input.color : entry.color,
          stickerIds: input.stickerIds === undefined ? entry.stickerIds : allowedStickers(input.stickerIds, state.stickerRewards, 3, state.stickerRedemptions),
          tags: input.tags === undefined ? entry.tags : normalizeReadingNoteTags(input.tags),
          folderId: Object.prototype.hasOwnProperty.call(input, 'folderId')
            ? state.readingFolders.some((folder) => folder.id === input.folderId) ? input.folderId : undefined
            : entry.folderId,
        }
        : entry),
    } : item) };
  }),
  removeReadingEntry: (bookId, entryId) => set((state) => ({
    books: state.books.map((item) => item.id === bookId ? {
      ...item,
      readingEntries: (item.readingEntries ?? []).filter((entry) => entry.id !== entryId),
    } : item),
  })),
  toggleReadingEntryFavorite: (bookId, entryId) => set((state) => ({
    books: state.books.map((item) => item.id === bookId ? {
      ...item,
      readingEntries: (item.readingEntries ?? []).map((entry) => entry.id === entryId
        ? { ...entry, isFavorite: !entry.isFavorite }
        : entry),
  } : item),
  })),
  addReadingFolder: input => {
    const id = `reading-folder-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const [folder] = normalizeReadingFolders([{ ...input, stickerId: allowedStickers([input.stickerId], get().stickerRewards, 1, get().stickerRedemptions)[0], id }]);
    if (!folder) return undefined;
    set(state => ({ readingFolders: [...state.readingFolders, folder] }));
    return id;
  },
  updateReadingFolder: (id, input) => {
    const [folder] = normalizeReadingFolders([{ ...input, stickerId: allowedStickers([input.stickerId], get().stickerRewards, 1, get().stickerRedemptions)[0], id }]);
    if (!folder) return;
    set(state => ({
      readingFolders: state.readingFolders.map(current => current.id === id ? folder : current),
    }));
  },
  removeReadingFolder: id => set(state => ({
    readingFolders: state.readingFolders.filter(folder => folder.id !== id),
    books: state.books.map(book => book.readingEntries?.some(entry => entry.folderId === id)
      ? { ...book, readingEntries: book.readingEntries.map(entry => entry.folderId === id
        ? { ...entry, folderId: undefined } : entry) }
      : book),
  })),
  requestCompletion: (bookId, date, isFavorite) => set((state) => {
    if (state.completingBookId) return state;
    const book = state.books.find((item) => item.id === bookId);
    if (!book || book.status !== 'reading') return state;
    return {
      activeBookId: bookId,
      completingBookId: bookId,
      books: state.books.map((item) => item.id === bookId
        ? recordCompletion({ ...item, isFavorite: isFavorite ?? item.isFavorite, currentPage: item.totalPages, status: 'completing' }, date)
        : item),
    };
  }),
  finalizeCompletion: (bookId) => set((state) => {
    if (state.completingBookId !== bookId) return state;
    const book = state.books.find((item) => item.id === bookId);
    if (!book) return state;
    trackEvent('book_completed');
    const remainingBooks = state.books.filter((item) => item.id !== bookId);
    const allocation = allocateBookShelf(state, 'completed', state.completedShelves[0], bookId);
    return {
      coverRewardBookId: bookId,
      ...allocation,
      activeBookId: undefined,
      deskBookIds: state.deskBookIds.filter((id) => id !== bookId),
      completingBookId: undefined,
      books: [...remainingBooks, { ...book, status: 'completed', shelfId: allocation.shelfId }],
    };
  }),
}), {
  name: GUEST_STORAGE_KEY,
  version: STORAGE_VERSION,
  storage: createJSONStorage(() => storage),
  skipHydration: true,
  partialize: (state): PersistedLibraryState => createPersistedState(state),
  migrate: (persistedState) => normalizePersistedState(persistedState),
  merge: (persistedState, currentState) => ({
    ...currentState,
    ...normalizePersistedState(persistedState),
  }),
  onRehydrateStorage: () => (_state, error) => {
    if (error) console.warn('Não foi possível restaurar os dados locais do Bookroom.', error);
    useLibraryStore.setState({ _hasHydrated: true });
  },
}));

useLibraryStore.subscribe((state, previous) => {
  if (state.books === previous.books && state.stickerRewards === previous.stickerRewards) return;
  // Snapshot membership changes so later preference changes never move existing titles.
  if (state.books !== previous.books && state.collections === previous.collections) {
    const collections = { ...state.collections };
    let changed = false;
    for (const id of ['favorites', 'want-to-read'] as const) {
      const saved = collections[id];
      if (!saved) continue;
      const members = state.books.filter(book => belongsToCollection(id, book));
      const known = new Set(saved.rows.flat());
      if (members.length === known.size && members.every(book => known.has(book.id))) continue;
      const layout = collectionShelves(id, members, saved.rows, saved.newBookPosition);
      collections[id] = { ...saved, rows: collectionRows(layout) };
      changed = true;
    }
    if (changed) useLibraryStore.setState({ collections });
  }
  const records = reconcileRewards(state.books, state.stickerRewards);
  if (records.length !== state.stickerRewards.length) useLibraryStore.setState({stickerRewards: records});
});

export const getCurrentLibrarySnapshot = () => createPersistedState(useLibraryStore.getState());

export const readLibraryStorageScope = async (scope: LibraryStorageScope) => {
  const stored = await storage.getItem(storageKeyForScope(scope));
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored) as { state?: unknown };
    return normalizePersistedState(parsed.state);
  } catch {
    return null;
  }
};

export const overwriteLibraryStorageScope = async (
  scope: LibraryStorageScope,
  snapshot: PersistedLibraryState,
) => {
  await storage.setItem(storageKeyForScope(scope), JSON.stringify({
    state: normalizePersistedState(snapshot),
    version: STORAGE_VERSION,
  }), true);
};

export const replaceLibrarySnapshot = (snapshot: unknown, preservePhoto = false) => {
  preservePhoto = preservePhoto && Boolean(snapshot && typeof snapshot === 'object'
    && (snapshot as Partial<PersistedLibraryState>).roomCustomizationVersion === ROOM_CUSTOMIZATION_VERSION);
  const current = useLibraryStore.getState();
  const currentPhoto = useLibraryStore.getState().pictureFramePhotoUri;
  const localPieces = useLibraryStore.getState().roomLayout.pieces;
  const normalized = normalizePersistedState(snapshot);
  // Completing onboarding belongs to this installation, even when an older backup is restored.
  if ((current.onboardingStatus === 'completed' || current.onboardingStatus === 'skipped')
    && (normalized.onboardingStatus === 'not_started' || normalized.onboardingStatus === 'in_progress')) {
    normalized.onboardingStatus = current.onboardingStatus;
    normalized.onboardingStep = current.onboardingStep;
    normalized.onboardingVersion = current.onboardingVersion;
  }
  useLibraryStore.setState({
    ...normalized,
    claimedMilestones: preservePhoto
      ? mergeClaimedMilestones(current.claimedMilestones, normalized.claimedMilestones ?? {})
      : (normalized.claimedMilestones ?? {}),
    onboardingFrameUnlocked: current.onboardingFrameUnlocked || normalized.onboardingFrameUnlocked,
    onboardingRewardPending: current.onboardingRewardPending,
    onboardingPaywallPending: current.onboardingPaywallPending,
    legacyRoomLayoutBackup: normalized.legacyRoomLayoutBackup,
    pictureFramePhotoUri: preservePhoto ? currentPhoto : normalized.pictureFramePhotoUri,
    roomLayout: preservePhoto ? { ...normalized.roomLayout!, pieces:normalized.roomLayout!.pieces.map(piece=>({...piece,photoUri:localPieces.find(local=>local.id===piece.id)?.photoUri})) } : normalized.roomLayout!,
    completingBookId: undefined,
    coverRewardBookId: undefined,
    _hasHydrated: true,
  });
};

export const isLibraryStorageScope = (scope: LibraryStorageScope) =>
  useLibraryStore.persist.getOptions().name === storageKeyForScope(scope);

export const switchLibraryStorageScope = async (
  scope: LibraryStorageScope,
  fallback?: PersistedLibraryState,
) => {
  const name = storageKeyForScope(scope);
  beginHomeWidgetScope(name);
  try {
    const snapshot = await readLibraryStorageScope(scope);
    useLibraryStore.persist.setOptions({ name });
    // Read before changing scope: resetting the store would overwrite the saved account.
    // Account switches must also keep the root navigator and AuthProvider mounted.
    replaceLibrarySnapshot(snapshot ?? fallback ?? initialState);
  } finally { finishHomeWidgetScope(); }
};

// Apply a confirmed preview once, without replaying interactive book rewards.
export function commitImportedBooks(original: Book[], changes: Book[]) {
  const state = useLibraryStore.getState();
  if (state.books !== original) throw Error('Sua biblioteca mudou. Revise a prévia atualizada.');
  const originals = new Map(original.map(book => [book.id, book]));
  const now = Date.now();
  const updates = new Map(changes.map((book, index) => [book.id, {
    ...book, addedAt: originals.has(book.id) ? originals.get(book.id)?.addedAt : now + index,
  }]));
  if ([state.activeReadingTimer?.bookId, state.completingBookId].some(id => id && updates.has(id))) {
    throw Error('Finalize a leitura em andamento antes de atualizar este livro.');
  }
  const shelves = {
    wantToReadShelves: state.wantToReadShelves,
    readingShelves: state.readingShelves,
    completedShelves: state.completedShelves,
  };
  const books: Book[] = [];
  for (const old of original) {
    const next = updates.get(old.id);
    if (!next) books.push(old);
    else if (next.status === old.status) {
      books.push(next);
      updates.delete(old.id);
    }
  }
  const additions: Book[] = [];
  for (const book of updates.values()) {
    if (!originals.has(book.id) && book.status !== 'want-to-read' && book.status !== 'completing') {
      additions.push(book);
      continue;
    }
    if (book.status === 'completing') continue;
    const group = book.status === 'want-to-read' ? shelves.wantToReadShelves
      : book.status === 'completed' ? shelves.completedShelves : shelves.readingShelves;
    const { shelfId, ...layout } = allocateBookShelf({ books, ...shelves }, book.status, group.at(-1), undefined, book);
    Object.assign(shelves, layout);
    books.push({ ...book, shelfId });
  }
  const deskBookIds = state.deskBookIds.filter(id => books.some(b => b.id === id && b.status === 'reading'));
  useLibraryStore.setState({ ...insertLibraryBooks({ books, ...shelves }, additions, state.newBookPosition), deskBookIds,
    activeBookId: state.activeBookId && deskBookIds.includes(state.activeBookId) ? state.activeBookId : deskBookIds[0] });
  return latestWriteResult;
}
