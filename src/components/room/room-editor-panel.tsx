import { useAppTheme } from '@/src/app-theme';
import { showAlert } from '@/src/components/app-dialog';
import { BookCover } from '@/src/components/book-cover';
import { PrimaryButton } from '@/src/components/primary-button';
import { RoomAppearanceOptions, RoomColorCategories, RoomColorSwatch } from '@/src/components/room/room-customization-overlay';
import { COLLECTION_PREVIEWS, COLLECTION_SHOWCASES, RUG_PREVIEWS } from '@/src/components/room/room-collection-assets';
import { showSaveFailure, showSaveFeedback } from '@/src/components/save-feedback';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { trackEvent } from '@/src/services/analytics';
import { lockedCollection, useCollectionPurchases } from '@/src/services/collection-access';
import { openCollectionPaywall } from '@/src/services/collection-purchases';
import { cacheAvatar, prepareAvatar } from '@/src/services/profile-avatar';
import { ROOM_PHOTOS_BUCKET } from '@/src/services/room-photos';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import { useRoomEditor } from '@/src/store/room-editor-store';
import { controls, radii, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { ROOM_COLOR_CATEGORIES } from '@/src/types/room-customization';
import { decorModel, type DecorModel } from '@/src/types/room-decor';
import {
  getRugVariant,
  isRoomPlacementValid,
  MAX_EXTRA_DECORATIONS,
  nudgeRoomPiece,
  PLANT_VARIANTS,
  ROOM_CATEGORIES,
  ROOM_ROTATION_STEP,
  roomDeskHeight,
  roomPieceMoveStep,
  RUG_SHAPES,
  RUG_VARIANTS,
  snapRoomRotation,
  type RoomCategory,
  type RoomPiece,
  type RugShape,
  WALL_FINISHES,
} from '@/src/types/room-layout';
import { findSupportPlacement, localSupportPosition, worldRoomPiece } from '@/src/types/room-supports';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn, ReduceMotion, useAnimatedStyle, withSpring, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DECOR_PREVIEWS } from './room-decor-assets';
import { RoomDecorCatalog, RoomSupportPicker } from './room-decor-catalog';

type Tool = 'pieces' | 'position' | 'model' | 'environment';
type ModeTab = 'items' | 'add' | 'collectibles' | 'environment';
type Icon = React.ComponentProps<typeof Ionicons>['name'];

const ROOM_PREVIEWS: Record<RoomCategory, number> = {
  decoration: DECOR_PREVIEWS['study-clasp-book'],
  support: DECOR_PREVIEWS['side-table-support'],
  desk: require('@/assets/room-previews/desk.webp'),
  seat: require('@/assets/room-previews/seat.webp'),
  bookcase: require('@/assets/room-previews/bookcase.webp'),
  lamp: require('@/assets/room-previews/lamp.webp'),
  plant: require('@/assets/room-previews/plant.webp'),
  rug: require('@/assets/room-previews/rug.webp'),
  pillow: require('@/assets/room-previews/pillow.webp'),
  window: require('@/output/room-collections/library-window.png'),
  frame: require('@/assets/room-previews/frame.webp'),
  poster: require('@/output/room-collections/poster.png'),
  cat: require('@/assets/room-previews/cat.webp'),
};

const COLLECTION_PALETTES = [
  { id: 'isometric', name: 'Original', wallPaletteId: 'mist-blue', floorPaletteId: 'ash-wood' },
  { id: 'botanic', name: 'Botânica', wallPaletteId: 'botanic-sage', floorPaletteId: 'botanic-birch' },
  { id: 'atelier', name: 'Ateliê', wallPaletteId: 'atelier-clay', floorPaletteId: 'atelier-honey' },
  { id: 'library', name: 'Biblioteca', wallPaletteId: 'library-parchment', floorPaletteId: 'library-walnut' },
  { id: 'observatory', name: 'Observatório', wallPaletteId: 'observatory-blue', floorPaletteId: 'observatory-oak' },
  { id: 'teahouse', name: 'Casa de Chá', wallPaletteId: 'teahouse-sand', floorPaletteId: 'teahouse-wood' },
] as const;

const WALL_FINISH_PREVIEWS = {
  isometric: require('@/assets/room-previews/wall-finishes/isometric.webp'),
  botanic: require('@/assets/room-previews/wall-finishes/botanic.webp'),
  atelier: require('@/assets/room-previews/wall-finishes/atelier.webp'),
  library: require('@/assets/room-previews/wall-finishes/library.webp'),
  observatory: require('@/assets/room-previews/wall-finishes/observatory.webp'),
  teahouse: require('@/assets/room-previews/wall-finishes/teahouse.webp'),
};

const COLLECTION_MARKS = Object.fromEntries(
  ROOM_COLOR_CATEGORIES.map((category) => [
    category.id === 'base' ? 'isometric' : category.id,
    category.id === 'base' ? { name: 'Original', colors: ['#CCD6DD', '#A49C90', '#8E8492'] } : category,
  ]),
);

const MODE_OPTIONS: readonly { id: ModeTab; label: string; icon: Icon }[] = [
  { id: 'items', label: 'Na sala', icon: 'cube-outline' },
  { id: 'add', label: 'Adicionar', icon: 'add-circle-outline' },
  { id: 'collectibles', label: 'Colecionáveis', icon: 'gift-outline' },
  { id: 'environment', label: 'Ambiente', icon: 'layers-outline' },
];

const collectionMark = (modelId: string) => {
  const collection = COLLECTION_MARKS[modelId.split('-')[0]];
  return collection ? (
    <View accessible accessibilityLabel={`Coleção ${collection.name}`} style={styles.collectionMarkRow}>
      {collection.colors.map((color) => (
        <View key={color} style={[styles.collectionDot, { backgroundColor: color }]} />
      ))}
    </View>
  ) : null;
};

const nextDecorationId = (category: string) => `${category}-${Date.now()}`;

const categoryName = (category: RoomCategory) =>
  category === 'poster'
    ? 'Pôster'
    : category === 'frame'
      ? 'Quadro'
      : category === 'plant'
        ? 'Planta'
        : (ROOM_CATEGORIES.find((c) => c.id === category)?.name ?? category);

const surfaceName = (piece: RoomPiece) =>
  ({
    floor: 'No piso',
    desk: 'Sobre a mesa',
    support: 'Sobre um apoio',
    'back-wall': 'Parede do fundo',
    'left-wall': 'Parede esquerda',
  })[piece.surface];

const feedback = (valid = true) => {
  if (process.env.EXPO_OS !== 'web') {
    void (valid
      ? Haptics.selectionAsync()
      : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
  }
};

function RoomPreviewStage({
  source,
  isPoster = false,
  size = 'card',
  stageBg,
  cardBg,
  border,
  muted,
}: {
  source?: number;
  isPoster?: boolean;
  size?: 'card' | 'thumb';
  stageBg: string;
  cardBg: string;
  border: string;
  muted: string;
}) {
  const thumb = size === 'thumb';
  return (
    <View
      style={[
        thumb ? styles.stageThumb : styles.stageCard,
        { backgroundColor: stageBg },
      ]}
    >
      {isPoster ? (
        <View
          style={[
            thumb ? styles.posterThumbFrame : styles.posterCardFrame,
            { backgroundColor: cardBg, borderColor: border },
          ]}
        >
          <Ionicons name="image-outline" size={thumb ? 16 : 22} color={muted} accessible={false} />
        </View>
      ) : source ? (
        <Image source={source} style={styles.stageImage} contentFit="contain" />
      ) : (
        <Ionicons name="cube-outline" size={thumb ? 18 : 24} color={muted} accessible={false} />
      )}
    </View>
  );
}

export function RoomEditorPanel({
  posterBookId,
  unlockedCollection,
  onUnlockTargetHandled,
  isNight,
  onClose,
  loadingCatId,
  panelHeight,
  progress,
  onPanelOpen,
}: {
  posterBookId?: string;
  unlockedCollection?: string;
  onUnlockTargetHandled?: () => void;
  isNight: boolean;
  onClose: () => void;
  panelHeight: number;
  progress: SharedValue<number>;
  onPanelOpen: () => void;
  initialCategory?: RoomCategory;
  loadingCatId?: string | null;
}) {
  const insets = useSafeAreaInsets();
  const {
    draft,
    appearance,
    setAppearance,
    setWallFinish,
    setCameraMode,
    selectedId,
    invalid,
    past,
    future,
    select,
    update,
    add,
    remove,
    close,
    undo,
    redo,
  } = useRoomEditor();
  const owned = useCollectionPurchases((state) => state.owned);
  const purchaseBusy = useCollectionPurchases((state) => state.busy);
  const books = useLibraryStore((state) => state.books);
  const completedBooks = books.filter((book) => book.status === 'completed');
  const setLayout = useLibraryStore((state) => state.setRoomLayout);
  const [busy, setBusy] = useState(false);
  const [supportPiece, setSupportPiece] = useState<RoomPiece>();
  const [tool, setTool] = useState<Tool>(() => (selectedId ? 'position' : 'pieces'));
  const [emptyCategory, setEmptyCategory] = useState<RoomCategory | null>(null);
  const [piecesTab, setPiecesTab] = useState<'items' | 'add' | 'collectibles'>('items');
  const [collapsed, setCollapsed] = useState(() => !selectedId);
  const [colorFilter, setColorFilter] = useState<{ selection: string; category: string } | null>(null);
  const [collectionId, setCollectionId] = useState<string | null>(null);
  const openCollection = (id: string) => {
    setCollectionId(id);
    setCollapsed(false);
  };
  const collection = COLLECTION_PALETTES.find((item) => item.id === collectionId);
  const [environmentTab, setEnvironmentTab] = useState<'collections' | 'size' | 'colors' | 'finishes'>('collections');
  const selectedModelId = draft?.pieces.find((piece) => piece.id === selectedId)?.modelId;
  const rugSelectionKey = `${selectedId}:${selectedModelId}`;
  const colorCategory =
    colorFilter?.selection === rugSelectionKey
      ? colorFilter.category
      : ROOM_COLOR_CATEGORIES.find(
          (category) => category.id !== 'base' && selectedModelId?.startsWith(`${category.id}-`),
        )?.id ?? 'base';
  const [rugFilter, setRugFilter] = useState<{ selection: string; shape: RugShape } | null>(null);
  const rugShape =
    rugFilter?.selection === rugSelectionKey
      ? rugFilter.shape
      : getRugVariant(selectedModelId ?? '')?.shape ?? 'rectangle';
  const previousSelection = useRef(selectedId);

  useEffect(() => {
    if (selectedId && selectedId !== previousSelection.current) {
      setTool(draft?.pieces.find((piece) => piece.id === selectedId)?.category === 'poster' ? 'model' : 'position');
      setCollapsed(false);
    }
    if (!selectedId && previousSelection.current && tool !== 'environment') setTool('pieces');
    previousSelection.current = selectedId;
    // Changing tools keeps the selected item on its current page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    setCameraMode(collapsed || tool !== 'position');
  }, [collapsed, selectedId, tool, setCameraMode]);

  useEffect(() => {
    if (!collapsed) onPanelOpen();
    progress.set(
      withSpring(collapsed ? 0 : 1, {
        damping: 30,
        stiffness: 300,
        overshootClamping: true,
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [collapsed, onPanelOpen, progress]);

  const panelMotion = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * 24 }],
  }));

  const heldArrow = useRef(false);
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopRepeat = () => {
    if (repeat.current) clearInterval(repeat.current);
    repeat.current = null;
    useRoomEditor.getState().endMove();
  };

  useEffect(
    () => () => {
      if (repeat.current) clearInterval(repeat.current);
      useRoomEditor.getState().endMove();
    },
    [],
  );

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (collectionId) {
        setCollectionId(null);
        return true;
      }
      if (!collapsed) {
        select(null);
        setCollapsed(true);
        return true;
      }
      useRoomEditor.getState().close();
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose, collectionId, collapsed, select]);

  const placeNew = (piece: RoomPiece) => {
    if (!draft) return false;
    // Find a free slot rather than creating overlapping duplicates.
    if (piece.surface === 'support') {
      const candidate = findSupportPlacement(piece, draft.pieces);
      if (candidate) return add(candidate);
    } else if (piece.surface === 'desk') {
      for (const z of [-0.2, 0.2])
        for (const x of [0.5, 0, -0.5]) {
          const candidate = {
            ...piece,
            position: [
              x,
              roomDeskHeight(draft.pieces.find((item) => item.category === 'desk')?.modelId ?? '') * Math.sqrt(2 / 3),
              z,
            ] as [number, number, number],
          };
          if (isRoomPlacementValid(candidate, draft.pieces, draft.roomSize)) return add(candidate);
        }
    } else if (piece.surface === 'floor') {
      for (let z = -draft.roomSize / 2 + 0.5; z < draft.roomSize / 2; z += 0.5)
        for (let x = -draft.roomSize / 2 + 0.5; x < draft.roomSize / 2; x += 0.5) {
          const candidate = {
            ...piece,
            position: [Math.round(x * 10) / 10, 0, Math.round(z * 10) / 10] as [number, number, number],
          };
          if (isRoomPlacementValid(candidate, draft.pieces, draft.roomSize)) return add(candidate);
        }
    } else {
      for (const surface of ['back-wall', 'left-wall'] as const)
        for (let h = -draft.roomSize / 2 + 0.5; h < draft.roomSize / 2; h += 0.5)
          for (let y = 1; y <= 2.5; y += 0.5) {
            const candidate = {
              ...piece,
              surface,
              rotation: surface === 'left-wall' ? Math.PI / 2 : 0,
              position: (surface === 'left-wall'
                ? [-draft.roomSize / 2 + 0.12, y, h]
                : [h, y, -draft.roomSize / 2 + 0.12]) as [number, number, number],
            };
            if (isRoomPlacementValid(candidate, draft.pieces, draft.roomSize)) return add(candidate);
          }
    }
    showAlert(
      piece.surface === 'support' ? 'Sem apoio disponível' : 'Sem espaço',
      piece.surface === 'support'
        ? 'Adicione um apoio ou libere espaço em uma mesa ou prateleira. O modelo continua disponível.'
        : 'Mova algumas peças para abrir espaço.',
    );
    return false;
  };

  function addDecoration(category: RoomCategory, surface?: 'floor' | 'desk', modelId?: string, bookId?: string) {
    if (!draft) return;
    const currentSelected = draft.pieces.find((piece) => piece.id === selectedId);
    const extraCount = draft.pieces.filter((piece) => piece.category !== 'poster').length;
    if (category !== 'poster' && extraCount >= MAX_EXTRA_DECORATIONS) {
      showAlert('Limite de peças', 'Remova uma peça para adicionar outra.');
      return;
    }
    const existing = draft.pieces.find((p) => p.category === category);
    const piece: RoomPiece = {
      id: category === 'window' && !existing ? 'window' : nextDecorationId(category),
      category,
      modelId:
        modelId ??
        (currentSelected?.category === category ? currentSelected.modelId : existing?.modelId) ??
        `isometric-${category}`,
      finish: existing?.finish ?? 'original',
      bookId,
      surface:
        surface ??
        (category === 'plant' ? 'desk' : ['window', 'frame', 'poster'].includes(category) ? 'back-wall' : 'floor'),
      position: [0, 0, 0],
      rotation: 0,
    };
    if (category === 'frame' && !useLibraryStore.getState().onboardingFrameUnlocked) return;
    if (piece.surface === 'desk') piece.surface = 'support';
    if (placeNew(piece)) {
      setEmptyCategory(null);
      setTool(category === 'poster' ? 'model' : 'position');
      setCollapsed(false);
      feedback();
    }
  }

  function placeDecor(model: DecorModel) {
    if (!draft) return;
    const piece: RoomPiece = {
      id: nextDecorationId(model.id),
      category: model.id.endsWith('-support') ? 'support' : 'decoration',
      modelId: model.id,
      finish: 'original',
      surface: model.placement === 'support' ? 'support' : model.placement === 'wall' ? 'back-wall' : 'floor',
      position: [0, 0, 0],
      rotation: 0,
    };
    if (placeNew(piece)) {
      setEmptyCategory(null);
      setTool('position');
      setCollapsed(false);
    }
  }

  useEffect(() => {
    if (!draft || (!posterBookId && !unlockedCollection)) return;
    const frame = requestAnimationFrame(() => {
      if (unlockedCollection && (owned as readonly string[]).includes(unlockedCollection)) openCollection(unlockedCollection);
      if (posterBookId && completedBooks.some((book) => book.id === posterBookId)) {
        const existing = draft.pieces.find((piece) => piece.category === 'poster' && piece.bookId === posterBookId);
        if (existing) {
          select(existing.id);
          setTool('model');
          setCollapsed(false);
        } else {
          addDecoration('poster', undefined, 'isometric-poster', posterBookId);
        }
      }
      onUnlockTargetHandled?.();
    });
    return () => cancelAnimationFrame(frame);
    // The route target is consumed once the editor mounts with a draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posterBookId, unlockedCollection]);

  const { colors, darkTheme } = useAppTheme();
  if (!draft) return null;
  const selected = draft.pieces.find((p) => p.id === selectedId);
  const sheetBg = isNight ? darkTheme.bg : colors.cream;
  const cardBg = isNight ? darkTheme.surface : colors.paper;
  const stageBg = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const tactileBorder = isNight ? darkTheme.border : colors.lineSubtle;
  const divider = isNight ? darkTheme.borderSubtle : colors.line;
  const ink = isNight ? darkTheme.text : colors.ink;
  const mutedInk = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selectionBg = isNight ? darkTheme.selection : colors.sageSoft;
  const primaryBg = isNight ? darkTheme.primary : colors.ink;
  const primaryFg = isNight ? darkTheme.actionText : colors.paper;
  const dangerColor = isNight ? darkTheme.danger : colors.danger;

  const finish = () => {
    close();
    onClose();
  };

  const saveRoomChanges = (shouldClose: boolean) => {
    useRoomEditor.getState().endMove();
    const editor = useRoomEditor.getState();
    if (!editor.draft) {
      showSaveFailure('Não foi possível salvar o Ambiente. Abra a personalização e tente novamente.');
      return;
    }
    const previous = useLibraryStore.getState();
    const changed =
      JSON.stringify(previous.roomLayout) !== JSON.stringify(editor.draft) ||
      Boolean(
        editor.appearance &&
          (previous.wallPaletteId !== editor.appearance.wallPaletteId ||
            previous.floorPaletteId !== editor.appearance.floorPaletteId ||
            previous.rugPaletteId !== editor.appearance.rugPaletteId ||
            previous.catId !== editor.appearance.catId),
      );
    setLayout(editor.draft);
    if (editor.appearance) {
      const store = useLibraryStore.getState();
      store.setWallPaletteId(editor.appearance.wallPaletteId);
      store.setFloorPaletteId(editor.appearance.floorPaletteId);
      store.setRugPaletteId(editor.appearance.rugPaletteId);
      store.setCatId(editor.appearance.catId);
    }
    if (changed) {
      trackEvent('room_customization_saved', { piece_count: editor.draft.pieces.length });
      showSaveFeedback('Alterações do Ambiente salvas');
    }
    feedback();
    if (shouldClose) finish();
  };

  const choosePhoto = async () => {
    if (!selected || busy) return;
    const id = selected.id;
    setBusy(true);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: selected.category !== 'poster',
        aspect: selected.category === 'poster' ? [1, 2] : selected.aspect === 'portrait' ? [1, 1.4] : [1, 1],
        quality: 0.85,
      });
      if (picked.canceled) return;
      const storageName = useLibraryStore.persist.getOptions().name ?? '';
      const scope = storageName.includes('user:') ? storageName.split('user:')[1] : 'guest';
      const photo = await prepareAvatar(picked.assets[0].uri, scope, selected.photo, ROOM_PHOTOS_BUCKET, 1024);
      const current = useRoomEditor.getState().draft?.pieces.find((p) => p.id === id);
      if (current) update({ ...current, photo, photoUri: photo.localUri, bookId: undefined });
    } catch {
      showAlert('Foto indisponível', 'Não foi possível abrir esta foto. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  const requireAccess = (id: string | undefined) => {
    const locked = lockedCollection(id, owned);
    if (locked) {
      openCollection(locked);
      return false;
    }
    return true;
  };

  const apply = (piece: RoomPiece) => {
    if (selected?.modelId !== piece.modelId && lockedCollection(piece.color, owned)) {
      piece = { ...piece, color: undefined };
    }
    if (requireAccess(piece.modelId) && requireAccess(piece.color)) feedback(update(piece));
  };

  const canRemove =
    selected &&
    selected.category !== 'cat' &&
    !(selected.category === 'pillow' && selected.id === draft.pieces.find((piece) => piece.category === 'pillow')?.id) &&
    (!(selected.category === 'desk' || selected.category === 'bookcase') ||
      draft.pieces.filter((p) => p.category === selected.category).length > 1);

  const move = (direction: 'left' | 'right' | 'up' | 'down') => {
    const state = useRoomEditor.getState();
    const piece = state.draft?.pieces.find((p) => p.id === state.selectedId);
    if (piece) {
      const parent = state.draft?.pieces.find((p) => p.id === piece.supportId);
      if (parent && state.draft) {
        const world = worldRoomPiece(piece, state.draft.pieces);
        const next = nudgeRoomPiece({ ...world, surface: 'floor' }, direction, roomPieceMoveStep(piece));
        apply({ ...piece, position: localSupportPosition(next.position, parent, state.draft.pieces) });
      } else {
        apply(nudgeRoomPiece(piece, direction, roomPieceMoveStep(piece)));
      }
    }
  };

  const arrow = (direction: 'left' | 'right' | 'up' | 'down', label: string, icon: Icon) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Mantenha pressionado para mover continuamente"
      onPress={() => {
        if (heldArrow.current) {
          heldArrow.current = false;
          return;
        }
        move(direction);
      }}
      onPressIn={() => {
        heldArrow.current = false;
      }}
      onLongPress={() => {
        heldArrow.current = true;
        useRoomEditor.getState().beginMove();
        move(direction);
        repeat.current = setInterval(() => move(direction), 150);
      }}
      onPressOut={stopRepeat}
      style={({ pressed }) => [
        styles.dpadBtn,
        { backgroundColor: pressed ? selectionBg : stageBg },
        tactileReliefStyle(isNight, { borderColor: pressed ? accent : tactileBorder, compact: true }),
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} color={ink} size={20} />
    </Pressable>
  );

  const rotate = (direction: number) => {
    if (selected) {
      apply({
        ...selected,
        rotation: snapRoomRotation(selected.rotation + direction * ROOM_ROTATION_STEP),
      });
    }
  };

  const collectionLocked = collection ? lockedCollection(collection.id, owned) : null;
  const addableCategories = (Object.keys(ROOM_PREVIEWS) as RoomCategory[]).filter(
    (category) =>
      category !== 'cat' &&
      category !== 'decoration' &&
      (category !== 'plant' ||
        ['desk', 'floor'].some((surface) => !draft.pieces.some((piece) => piece.category === 'plant' && piece.surface === surface))),
  );
  const catalogCategory = selected?.category ?? emptyCategory;
  const canColor = Boolean(
    selected &&
      !['cat', 'desk', 'bookcase', 'poster', 'decoration', 'support'].includes(selected.category) &&
      (selected.category !== 'lamp' || ['observatory-lamp', 'atelier-lamp'].includes(selected.modelId)),
  );
  const activeTool = tool;
  const activeMode: ModeTab = activeTool === 'environment' ? 'environment' : piecesTab;

  const selectMode = (id: ModeTab) => {
    stopRepeat();
    setCollectionId(null);
    select(null);
    setEmptyCategory(null);
    setCameraMode(true);
    if (id !== 'environment') setPiecesTab(id);
    setTool(id === 'environment' ? 'environment' : 'pieces');
    setCollapsed(false);
    feedback();
  };

  const closePanel = () => {
    setCollectionId(null);
    setEmptyCategory(null);
    select(null);
    setCollapsed(true);
  };

  const selectedColor =
    selected?.color ??
    (selected?.modelId.startsWith('teahouse-') && ['seat', 'pillow'].includes(selected.category)
      ? '#8C9275'
      : selected?.category === 'rug'
        ? getRugVariant(selected.modelId)?.theme.color
        : selected?.modelId.startsWith('observatory-') && ['desk', 'seat', 'pillow', 'lamp'].includes(selected.category)
          ? '#34465E'
          : selected?.modelId === 'atelier-lamp'
            ? '#C08A72'
            : undefined);

  const showModeNavigation = !collection && (!selected || activeTool === 'pieces' || activeTool === 'environment') && !emptyCategory;

  const requestRemoveSelected = () => {
    if (!selected) return;
    const children = draft.pieces.filter((p) => p.supportId === selected.id);
    if (children.length) {
      showAlert(
        'Guardar objetos do apoio?',
        `${children.length} objeto(s) serão retirados da sala e continuarão disponíveis para colocar novamente.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Guardar e remover',
            onPress: () => {
              remove(selected.id);
              feedback();
            },
          },
        ],
      );
    } else {
      remove(selected.id);
      feedback();
    }
  };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {/* Clean floating top bar */}
      <View
        pointerEvents="box-none"
        style={[
          styles.topBar,
          {
            top: insets.top + 8,
            left: Math.max(insets.left, 16),
            right: Math.max(insets.right, 16),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancelar edição"
          onPress={finish}
          style={({ pressed }) => [
            styles.topSquircle,
            { backgroundColor: cardBg },
            tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="close" size={20} color={ink} accessible={false} />
        </Pressable>

        <View
          style={[
            styles.undoPill,
            { backgroundColor: cardBg },
            tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Desfazer"
            accessibilityState={{ disabled: !past.length }}
            disabled={!past.length}
            onPress={() => {
              undo();
              feedback();
            }}
            style={({ pressed }) => [styles.undoBtn, !past.length && styles.disabled, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-undo-outline" size={18} color={past.length ? ink : mutedInk} accessible={false} />
          </Pressable>
          <View style={[styles.undoDivider, { backgroundColor: divider }]} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refazer"
            accessibilityState={{ disabled: !future.length }}
            disabled={!future.length}
            onPress={() => {
              redo();
              feedback();
            }}
            style={({ pressed }) => [styles.undoBtn, !future.length && styles.disabled, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-redo-outline" size={18} color={future.length ? ink : mutedInk} accessible={false} />
          </Pressable>
          {__DEV__ ? (
            <>
              <View style={[styles.undoDivider, { backgroundColor: divider }]} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Abrir menu do Expo"
                onPress={() => {
                  void import('expo-dev-client').then((devClient) => devClient.openMenu()).catch(() => undefined);
                }}
                style={({ pressed }) => [styles.undoBtn, pressed && styles.pressed]}
              >
                <Ionicons name="code-slash-outline" size={17} color={ink} accessible={false} />
              </Pressable>
            </>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Salvar cantinho"
          onPress={() => saveRoomChanges(true)}
          style={({ pressed }) => [
            styles.topSquircle,
            { backgroundColor: primaryBg },
            tactileReliefStyle(isNight, { borderColor: primaryBg, compact: true }),
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="checkmark" size={20} color={primaryFg} accessible={false} />
        </Pressable>
      </View>

      {/* Collapsed quick bottom dock */}
      {collapsed ? (
        <View
          pointerEvents="box-none"
          style={[styles.collapsedDockWrap, { bottom: Math.max(insets.bottom, 14) }]}
        >
          <TactileCard
            isNight={isNight}
            compact
            backgroundColor={cardBg}
            borderColor={tactileBorder}
            radius={20}
            style={styles.collapsedDock}
          >
            {MODE_OPTIONS.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={() => selectMode(item.id)}
                style={({ pressed }) => [styles.collapsedDockItem, pressed && styles.pressed]}
              >
                <View style={[styles.collapsedDockIcon, { backgroundColor: stageBg }]}>
                  <Ionicons name={item.icon} size={18} color={accent} accessible={false} />
                </View>
                <Text numberOfLines={1} style={[styles.collapsedDockLabel, { color: ink }]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </TactileCard>
        </View>
      ) : null}

      {/* Expanded tactile sheet */}
      <Animated.View
        pointerEvents={collapsed ? 'none' : 'auto'}
        accessibilityElementsHidden={collapsed}
        importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
        style={[
          styles.panel,
          panelMotion,
          {
            backgroundColor: sheetBg,
            height: panelHeight + Math.max(insets.bottom, 12) + 56,
            borderColor: divider,
            paddingBottom: Math.max(insets.bottom, 12),
            paddingLeft: Math.max(insets.left, 16),
            paddingRight: Math.max(insets.right, 16),
          },
        ]}
      >
        <View pointerEvents="none" style={[styles.grabber, { backgroundColor: divider }]} />

        {showModeNavigation ? (
          <View style={styles.modeBar}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.modeScrollView}
              contentContainerStyle={styles.modeScroll}
            >
              {MODE_OPTIONS.map((item) => {
                const selectedMode = activeMode === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="tab"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: selectedMode }}
                    onPress={() => selectMode(item.id)}
                    style={({ pressed }) => [
                      styles.modePill,
                      { backgroundColor: selectedMode ? selectionBg : cardBg },
                      tactileReliefStyle(isNight, {
                        borderColor: selectedMode ? accent : tactileBorder,
                        compact: true,
                      }),
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={item.icon}
                      size={16}
                      color={selectedMode ? accent : mutedInk}
                      accessible={false}
                    />
                    <Text
                      style={[
                        styles.modePillLabel,
                        { color: selectedMode ? accent : ink },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Recolher painel"
              onPress={closePanel}
              style={({ pressed }) => [
                styles.collapseBtn,
                { backgroundColor: cardBg },
                tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="chevron-down" size={18} color={ink} accessible={false} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.summary}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={collection ? 'Voltar às coleções' : 'Voltar aos itens'}
              onPress={() => {
                if (collection) {
                  setCollectionId(null);
                  return;
                }
                stopRepeat();
                select(null);
                setEmptyCategory(null);
                setTool('pieces');
                setCameraMode(false);
              }}
              style={({ pressed }) => [
                styles.headerSquircle,
                { backgroundColor: cardBg },
                tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="chevron-back" size={18} color={ink} accessible={false} />
            </Pressable>

            {!collection && selected ? (
              <RoomPreviewStage
                source={DECOR_PREVIEWS[selected.modelId] ?? COLLECTION_PREVIEWS[selected.modelId] ?? ROOM_PREVIEWS[selected.category]}
                isPoster={selected.category === 'poster' && !selected.bookId && !selected.photoUri && selected.photo?.source === 'none'}
                size="thumb"
                stageBg={stageBg}
                cardBg={cardBg}
                border={tactileBorder}
                muted={mutedInk}
              />
            ) : !collection && emptyCategory ? (
              <RoomPreviewStage
                source={ROOM_PREVIEWS[emptyCategory]}
                isPoster={emptyCategory === 'poster'}
                size="thumb"
                stageBg={stageBg}
                cardBg={cardBg}
                border={tactileBorder}
                muted={mutedInk}
              />
            ) : null}

            <View style={styles.flex}>
              <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: ink }]}>
                {collection
                  ? collection.name
                  : emptyCategory
                    ? categoryName(emptyCategory)
                    : selected
                      ? decorModel(selected.modelId)?.name ??
                        (selected.modelId === 'library-seat' ? 'Poltrona' : categoryName(selected.category))
                      : 'Peça'}
              </Text>
              <Text numberOfLines={1} style={[styles.caption, { color: mutedInk }]}>
                {collection
                  ? 'Visão da coleção'
                  : selected
                    ? surfaceName(selected)
                    : emptyCategory && emptyCategory !== 'plant'
                      ? 'Escolha um modelo'
                      : 'Escolha onde posicionar'}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Recolher painel"
              onPress={closePanel}
              style={({ pressed }) => [
                styles.collapseBtn,
                { backgroundColor: cardBg },
                tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="chevron-down" size={18} color={ink} accessible={false} />
            </Pressable>
          </View>
        )}

        {!collection && selected && (activeTool === 'position' || activeTool === 'model') ? (
          <SegmentedTabs
            items={[
              { id: 'position', label: 'Mover', icon: 'move-outline' },
              {
                id: 'model',
                label: selected.category === 'poster' ? 'Imagem' : 'Estilo',
                icon: selected.category === 'poster' ? 'image-outline' : 'color-palette-outline',
              },
            ]}
            selected={activeTool}
            isNight={isNight}
            onSelect={(next) => setTool(next)}
          />
        ) : null}

        {invalid && activeTool !== 'environment' ? (
          <Text accessibilityLiveRegion="polite" style={[styles.error, { color: dangerColor }]}>
            Não cabe aqui. A última posição válida foi mantida.
          </Text>
        ) : null}

        <Animated.ScrollView
          entering={FadeIn.duration(140).reduceMotion(ReduceMotion.System)}
          showsVerticalScrollIndicator
          contentContainerStyle={styles.body}
          style={styles.scroll}
        >
          {collection ? (
            <>
              <TactileCard isNight={isNight} backgroundColor={cardBg} borderColor={tactileBorder} radius={20} style={styles.collectionHeroCard}>
                <Image
                  source={COLLECTION_SHOWCASES[collection.id][0]}
                  contentFit="contain"
                  accessibilityLabel={`Vista da sala da coleção ${collection.name}`}
                  style={styles.collectionHero}
                />
                {collectionLocked ? (
                  <Text style={[styles.hint, { color: mutedInk }]}>
                    A compra libera os móveis e acabamentos desta coleção para personalizar sua sala.
                  </Text>
                ) : null}
              </TactileCard>

              <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={18} style={styles.collectionDetailCard}>
                <Text style={[styles.sectionSubheading, { color: ink }]}>Acabamento da parede</Text>
                <Image
                  source={WALL_FINISH_PREVIEWS[collection.id]}
                  contentFit="cover"
                  accessibilityLabel={`Detalhe da parede da coleção ${collection.name}`}
                  style={styles.collectionWallDetail}
                />
              </TactileCard>

              <Text style={[styles.sectionSubheading, { color: ink }]}>Móveis e detalhes</Text>
              <View style={styles.grid}>
                {(['desk', 'seat', 'bookcase', 'lamp', 'window', 'frame', 'rug', 'pillow'] as const).map((category) => {
                  const modelId = `${collection.id}-${category}`;
                  const source = category === 'rug' ? RUG_PREVIEWS[modelId] : COLLECTION_PREVIEWS[modelId];
                  return (
                    <TactileCard
                      key={category}
                      isNight={isNight}
                      compact
                      backgroundColor={cardBg}
                      borderColor={tactileBorder}
                      radius={18}
                      style={styles.pieceCard}
                    >
                      <View style={styles.pieceCardInner}>
                        <RoomPreviewStage
                          source={source ?? ROOM_PREVIEWS[category]}
                          stageBg={stageBg}
                          cardBg={cardBg}
                          border={tactileBorder}
                          muted={mutedInk}
                        />
                        <Text numberOfLines={1} style={[styles.buttonText, { color: ink }]}>
                          {categoryName(category)}
                        </Text>
                      </View>
                    </TactileCard>
                  );
                })}
              </View>
            </>
          ) : (
            <>
              {activeTool === 'model' &&
              selected &&
              !['plant', 'cat', 'poster', 'decoration', 'support'].includes(selected.category) ? (
                <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={16} style={styles.inlineLinkCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Ver coleção completa"
                    onPress={() => openCollection(selected.modelId.split('-')[0])}
                    style={({ pressed }) => [styles.inlineLinkRow, pressed && styles.pressed]}
                  >
                    <Ionicons name="images-outline" size={18} color={accent} accessible={false} />
                    <Text style={[styles.inlineLinkText, { color: ink }]}>Ver coleção completa</Text>
                    <Ionicons name="chevron-forward" size={16} color={mutedInk} accessible={false} />
                  </Pressable>
                </TactileCard>
              ) : null}

              {activeTool === 'pieces' ? (
                <>
                  {piecesTab === 'items' ? (
                    <View style={styles.grid}>
                      {draft.pieces.map((p, i) => {
                        const isSelected = p.id === selectedId;
                        const locked = Boolean(lockedCollection(p.modelId, owned));
                        const sameCount = draft.pieces.filter((other) => other.category === p.category).length;
                        const ordinal =
                          sameCount > 1
                            ? ` ${draft.pieces.filter((other) => other.category === p.category).findIndex((other) => other.id === p.id) + 1}`
                            : '';
                        return (
                          <TactileCard
                            key={p.id}
                            isNight={isNight}
                            compact
                            backgroundColor={isSelected ? selectionBg : cardBg}
                            borderColor={isSelected ? accent : tactileBorder}
                            radius={18}
                            style={styles.pieceCard}
                          >
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Selecionar ${decorModel(p.modelId)?.name ?? (p.modelId === 'library-seat' ? 'Poltrona' : categoryName(p.category))} ${i + 1}, ${surfaceName(p)}`}
                              accessibilityState={{ selected: isSelected }}
                              onPress={() => {
                                if (!requireAccess(p.modelId)) return;
                                select(p.id);
                                setTool(p.category === 'poster' ? 'model' : 'position');
                                feedback();
                              }}
                              style={({ pressed }) => [styles.pieceCardInner, pressed && styles.pressed]}
                            >
                              <RoomPreviewStage
                                source={DECOR_PREVIEWS[p.modelId] ?? COLLECTION_PREVIEWS[p.modelId] ?? ROOM_PREVIEWS[p.category]}
                                isPoster={p.category === 'poster' && !p.bookId && !p.photoUri && (!p.photo || p.photo.source === 'none')}
                                stageBg={stageBg}
                                cardBg={cardBg}
                                border={tactileBorder}
                                muted={mutedInk}
                              />
                              <View style={styles.cardMetaCopy}>
                                {p.category !== 'poster' ? collectionMark(p.modelId) : null}
                                <View style={styles.collectionHeading}>
                                  <Text numberOfLines={1} style={[styles.buttonText, styles.flex, { color: ink }]}>
                                    {(decorModel(p.modelId)?.name ?? (p.modelId === 'library-seat' ? 'Poltrona' : categoryName(p.category))) + ordinal}
                                  </Text>
                                  {isSelected || locked ? (
                                    <Ionicons
                                      name={isSelected ? 'checkmark-circle' : 'lock-closed-outline'}
                                      size={16}
                                      color={accent}
                                      accessible={false}
                                    />
                                  ) : null}
                                </View>
                                <Text numberOfLines={1} style={[styles.caption, { color: mutedInk }]}>
                                  {surfaceName(p)}
                                </Text>
                              </View>
                            </Pressable>
                          </TactileCard>
                        );
                      })}
                    </View>
                  ) : piecesTab === 'collectibles' ? (
                    <RoomDecorCatalog night={isNight} onPlace={placeDecor} />
                  ) : addableCategories.length ? (
                    <View style={styles.grid}>
                      {addableCategories.map((category) => (
                        <TactileCard
                          key={category}
                          isNight={isNight}
                          compact
                          backgroundColor={cardBg}
                          borderColor={tactileBorder}
                          radius={18}
                          style={styles.pieceCard}
                        >
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Adicionar ${categoryName(category)}`}
                            onPress={() => {
                              if (category === 'poster') {
                                addDecoration('poster');
                              } else {
                                select(null);
                                setEmptyCategory(category);
                                setTool('model');
                              }
                              feedback();
                            }}
                            style={({ pressed }) => [styles.pieceCardInner, pressed && styles.pressed]}
                          >
                            <RoomPreviewStage
                              source={ROOM_PREVIEWS[category]}
                              isPoster={category === 'poster'}
                              stageBg={stageBg}
                              cardBg={cardBg}
                              border={tactileBorder}
                              muted={mutedInk}
                            />
                            <View style={styles.cardMetaCopy}>
                              <View style={styles.collectionHeading}>
                                <Text numberOfLines={1} style={[styles.buttonText, styles.flex, { color: ink }]}>
                                  {categoryName(category)}
                                </Text>
                                <Ionicons name="add-circle-outline" size={17} color={accent} accessible={false} />
                              </View>
                            </View>
                          </Pressable>
                        </TactileCard>
                      ))}
                    </View>
                  ) : (
                    <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} style={styles.emptyCard}>
                      <Text style={[styles.hint, { color: mutedInk }]}>Nenhuma peça disponível para adicionar.</Text>
                    </TactileCard>
                  )}
                </>
              ) : null}

              {!selected && emptyCategory === 'plant' && activeTool === 'model' ? (
                <View style={styles.row}>
                  {(['desk', 'floor'] as const).map((surface) => {
                    const occupied = draft.pieces.some((piece) => piece.category === 'plant' && piece.surface === surface);
                    return (
                      <Pressable
                        key={surface}
                        accessibilityRole="button"
                        accessibilityLabel={surface === 'desk' ? 'Colocar na mesa' : 'Colocar no chão'}
                        disabled={occupied}
                        onPress={() => addDecoration('plant', surface)}
                        style={({ pressed }) => [
                          styles.surfaceChoiceBtn,
                          { backgroundColor: cardBg },
                          tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                          occupied && styles.disabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons name="add" size={18} color={accent} accessible={false} />
                        <Text style={[styles.buttonText, { color: ink }]}>{surface === 'desk' ? 'Mesa' : 'Chão'}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {!selected && !emptyCategory && activeTool !== 'pieces' && activeTool !== 'environment' ? (
                <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} style={styles.emptyCard}>
                  <PrimaryButton label="Escolher uma peça" tone="secondary" isNight={isNight} onPress={() => setTool('pieces')} />
                </TactileCard>
              ) : null}

              {activeTool === 'model' && (catalogCategory === 'decoration' || catalogCategory === 'support') ? (
                <RoomDecorCatalog
                  night={isNight}
                  free={catalogCategory === 'support'}
                  onPlace={(model) => {
                    if (selected?.category === 'support' && model.cost === 0) {
                      if (!update({ ...selected, modelId: model.id })) {
                        showAlert(
                          'Os objetos não cabem',
                          'Mova ou guarde os objetos deste apoio antes de trocar o móvel.',
                        );
                      }
                    } else {
                      placeDecor(model);
                    }
                  }}
                />
              ) : null}

              {selected && activeTool === 'position' ? (
                <>
                  <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={20} style={styles.positionCard}>
                    <Text style={[styles.caption, { color: mutedInk }]}>Arraste na sala ou use os controles</Text>
                    <View style={styles.positionGrid}>
                      <View style={styles.directionPad}>
                        {arrow(
                          'up',
                          selected.surface === 'floor' || selected.surface === 'desk' || selected.surface === 'support'
                            ? 'Mover para o fundo'
                            : 'Mover para cima',
                          'chevron-up',
                        )}
                        <View style={styles.directionRow}>
                          {arrow('left', 'Mover para a esquerda', 'chevron-back')}
                          <View style={styles.directionCenter}>
                            <Ionicons name="move-outline" size={16} color={mutedInk} accessible={false} />
                          </View>
                          {arrow('right', 'Mover para a direita', 'chevron-forward')}
                        </View>
                        {arrow(
                          'down',
                          selected.surface === 'floor' || selected.surface === 'desk' || selected.surface === 'support'
                            ? 'Mover para a frente'
                            : 'Mover para baixo',
                          'chevron-down',
                        )}
                      </View>

                      <View style={[styles.positionVerticalDivider, { backgroundColor: divider }]} />

                      <View style={styles.positionSideActions}>
                        {selected.surface === 'floor' || selected.surface === 'support' ? (
                          <View style={styles.rotateGroup}>
                            <View>
                              <Text style={[styles.positionLabel, { color: ink }]}>Girar</Text>
                              <Text style={[styles.caption, { color: mutedInk }]}>45° por toque</Text>
                            </View>
                            <View style={styles.rotationStrip}>
                              {([-1, 1] as const).map((direction) => (
                                <Pressable
                                  key={direction}
                                  accessibilityRole="button"
                                  accessibilityLabel={direction < 0 ? 'Girar 45° à esquerda' : 'Girar 45° à direita'}
                                  onPress={() => rotate(direction)}
                                  style={({ pressed }) => [
                                    styles.rotateBtn,
                                    { backgroundColor: stageBg },
                                    tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <MaterialCommunityIcons
                                    name={direction < 0 ? 'rotate-left' : 'rotate-right'}
                                    size={22}
                                    color={ink}
                                    accessible={false}
                                  />
                                </Pressable>
                              ))}
                            </View>
                            {selected.surface === 'support' ? (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Colocar em outro apoio"
                                onPress={() => setSupportPiece(selected)}
                                style={({ pressed }) => [
                                  styles.compactActionBtn,
                                  { backgroundColor: selectionBg },
                                  tactileReliefStyle(isNight, { borderColor: accent, compact: true }),
                                  pressed && styles.pressed,
                                ]}
                              >
                                <Ionicons name="layers-outline" size={16} color={accent} accessible={false} />
                                <Text numberOfLines={1} style={[styles.compactActionLabel, { color: accent }]}>
                                  Colocar em…
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>
                        ) : selected.surface === 'back-wall' || selected.surface === 'left-wall' ? (
                          <View style={styles.rotateGroup}>
                            <View>
                              <Text style={[styles.positionLabel, { color: ink }]}>Parede</Text>
                              <Text style={[styles.caption, { color: mutedInk }]}>{surfaceName(selected)}</Text>
                            </View>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Trocar parede"
                              onPress={() => placeWall(selected, draft.roomSize, apply)}
                              style={({ pressed }) => [
                                styles.compactActionBtn,
                                { backgroundColor: stageBg },
                                tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                                pressed && styles.pressed,
                              ]}
                            >
                              <Ionicons name="swap-horizontal" size={16} color={accent} accessible={false} />
                              <Text numberOfLines={1} style={[styles.compactActionLabel, { color: ink }]}>
                                Trocar parede
                              </Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </TactileCard>

                  {selected.category === 'plant' ? (
                    <View style={styles.row}>
                      {(['desk', 'floor'] as const).map((surface) => {
                        const occupied = draft.pieces.some((piece) => piece.category === 'plant' && piece.surface === surface);
                        return (
                          <Pressable
                            key={surface}
                            accessibilityRole="button"
                            accessibilityLabel={surface === 'desk' ? 'Adicionar planta na mesa' : 'Adicionar planta no chão'}
                            disabled={occupied}
                            onPress={() => addDecoration('plant', surface)}
                            style={({ pressed }) => [
                              styles.surfaceChoiceBtn,
                              { backgroundColor: cardBg },
                              tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                              occupied && styles.disabled,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons name="add" size={18} color={accent} accessible={false} />
                            <Text style={[styles.buttonText, { color: ink }]}>{surface === 'desk' ? 'Mesa' : 'Chão'}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  {canRemove ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Remover peça da sala"
                      onPress={requestRemoveSelected}
                      style={({ pressed }) => [
                        styles.removeBtn,
                        { backgroundColor: cardBg },
                        tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="trash-outline" size={17} color={dangerColor} accessible={false} />
                      <Text style={[styles.removeLabel, { color: dangerColor }]}>Remover peça</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : null}

              {selected?.category === 'cat' ? (
                <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={16} style={styles.inlineLinkCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Personalizar almofada do Niko"
                    onPress={() => {
                      const pillow = draft.pieces.find((piece) => piece.category === 'pillow');
                      if (pillow) {
                        select(pillow.id);
                        setTool('model');
                      }
                    }}
                    style={({ pressed }) => [styles.inlineLinkRow, pressed && styles.pressed]}
                  >
                    <Ionicons name="color-palette-outline" size={18} color={accent} accessible={false} />
                    <Text style={[styles.inlineLinkText, { color: ink }]}>Personalizar almofada</Text>
                    <Ionicons name="chevron-forward" size={16} color={mutedInk} accessible={false} />
                  </Pressable>
                </TactileCard>
              ) : null}

              {selected && canColor && activeTool === 'model' ? (
                <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={18} style={styles.colorBlockCard}>
                  <Text style={[styles.sectionSubheading, { color: ink }]}>
                    {selected.category === 'lamp'
                      ? 'Base'
                      : selected.category === 'plant'
                        ? 'Vaso'
                        : selected.modelId === 'observatory-desk'
                          ? 'Tampo'
                          : selected.modelId === 'observatory-seat'
                            ? 'Encosto'
                            : 'Cor'}
                  </Text>
                  <RoomColorCategories
                    selected={colorCategory}
                    onSelect={(category) => setColorFilter({ selection: rugSelectionKey, category })}
                    isNight={isNight}
                  />
                  <View style={styles.swatchGrid}>
                    {(ROOM_COLOR_CATEGORIES.find((category) => category.id === colorCategory)?.colors ?? []).map((color) => (
                      <RoomColorSwatch
                        key={color}
                        label={`Cor ${color}`}
                        color={color}
                        selected={selectedColor === color}
                        locked={Boolean(lockedCollection(color, owned))}
                        isNight={isNight}
                        onPress={() => {
                          apply({ ...selected, color });
                          feedback();
                        }}
                      />
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Restaurar cor do modelo"
                      disabled={!selected.color}
                      onPress={() => {
                        apply({ ...selected, color: undefined });
                        feedback();
                      }}
                      style={({ pressed }) => [
                        styles.restoreSwatchBtn,
                        { backgroundColor: stageBg },
                        tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                        !selected.color && styles.disabled,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="refresh-outline" size={19} color={ink} accessible={false} />
                    </Pressable>
                  </View>
                </TactileCard>
              ) : null}

              {selected?.category === 'plant' && activeTool === 'model' ? (
                <View style={styles.grid}>
                  {[{ id: 'isometric-plant', name: 'Original' }, ...PLANT_VARIANTS].map((plant) => {
                    const isSelected = selected.modelId === plant.id;
                    return (
                      <TactileCard
                        key={plant.id}
                        isNight={isNight}
                        compact
                        backgroundColor={isSelected ? selectionBg : cardBg}
                        borderColor={isSelected ? accent : tactileBorder}
                        radius={18}
                        style={styles.pieceCard}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={plant.name}
                          accessibilityState={{ selected: isSelected }}
                          onPress={() => {
                            apply({ ...selected, modelId: plant.id });
                            feedback();
                          }}
                          style={({ pressed }) => [styles.pieceCardInner, pressed && styles.pressed]}
                        >
                          <RoomPreviewStage
                            source={COLLECTION_PREVIEWS[plant.id] ?? ROOM_PREVIEWS.plant}
                            stageBg={stageBg}
                            cardBg={cardBg}
                            border={tactileBorder}
                            muted={mutedInk}
                          />
                          <View style={styles.cardMetaCopy}>
                            <View style={styles.collectionHeading}>
                              <Text numberOfLines={1} style={[styles.buttonText, styles.flex, { color: ink }]}>
                                {plant.name}
                              </Text>
                              {isSelected ? (
                                <Ionicons name="checkmark-circle" size={16} color={accent} accessible={false} />
                              ) : null}
                            </View>
                          </View>
                        </Pressable>
                      </TactileCard>
                    );
                  })}
                </View>
              ) : null}

              {activeTool === 'environment' ? (
                <>
                  <SegmentedTabs
                    items={[
                      { id: 'collections', label: 'Coleções', icon: 'grid-outline' },
                      { id: 'colors', label: 'Cores', icon: 'color-palette-outline' },
                      { id: 'finishes', label: 'Texturas', accessibilityLabel: 'Acabamentos das paredes', icon: 'layers-outline' },
                      { id: 'size', label: 'Tamanho', accessibilityLabel: 'Tamanho da sala', icon: 'resize-outline' },
                    ]}
                    selected={environmentTab}
                    isNight={isNight}
                    onSelect={setEnvironmentTab}
                  />

                  {environmentTab === 'size' ? (
                    <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} style={styles.comingSoonCard}>
                      <Ionicons name="resize-outline" size={30} color={mutedInk} accessible={false} />
                      <Text style={[styles.title, { color: ink }]}>Em breve</Text>
                      <Text style={[styles.hint, styles.centerText, { color: mutedInk }]}>
                        Novas opções para ajustar o tamanho da sala estão a caminho.
                      </Text>
                    </TactileCard>
                  ) : null}

                  {environmentTab === 'collections' ? (
                    <View style={styles.grid}>
                      {COLLECTION_PALETTES.map((col) => {
                        const chosen =
                          appearance?.wallPaletteId === col.wallPaletteId &&
                          appearance?.floorPaletteId === col.floorPaletteId &&
                          (draft.wallFinish ?? 'isometric') === col.id;
                        const locked = Boolean(lockedCollection(col.id, owned));
                        return (
                          <TactileCard
                            key={col.id}
                            isNight={isNight}
                            compact
                            backgroundColor={chosen ? selectionBg : cardBg}
                            borderColor={chosen ? accent : tactileBorder}
                            radius={18}
                            style={styles.pieceCard}
                          >
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Ver coleção ${col.name}${locked ? ', bloqueada' : ''}`}
                              accessibilityState={{ selected: chosen }}
                              onPress={() => {
                                openCollection(col.id);
                                feedback();
                              }}
                              style={({ pressed }) => [styles.collectionCardInner, pressed && styles.pressed]}
                            >
                              <View style={[styles.collectionPreviewStage, { backgroundColor: stageBg }]}>
                                <Image
                                  source={COLLECTION_SHOWCASES[col.id][0]}
                                  contentFit="contain"
                                  style={styles.stageImage}
                                  accessible={false}
                                />
                              </View>
                              <View style={styles.collectionCopy}>
                                <View style={styles.collectionHeading}>
                                  <Text numberOfLines={1} style={[styles.collectionName, styles.flex, { color: ink }]}>
                                    {col.name}
                                  </Text>
                                  <Ionicons
                                    name={locked ? 'lock-closed-outline' : chosen ? 'checkmark-circle' : 'chevron-forward'}
                                    size={16}
                                    color={accent}
                                    accessible={false}
                                  />
                                </View>
                                {collectionMark(col.id)}
                              </View>
                            </Pressable>
                          </TactileCard>
                        );
                      })}
                    </View>
                  ) : null}

                  {environmentTab === 'finishes' ? (
                    <View style={styles.grid}>
                      {WALL_FINISHES.map((finishItem) => {
                        const locked = Boolean(lockedCollection(finishItem.id, owned));
                        const chosen = (draft.wallFinish ?? 'isometric') === finishItem.id;
                        return (
                          <TactileCard
                            key={finishItem.id}
                            isNight={isNight}
                            compact
                            backgroundColor={chosen ? selectionBg : cardBg}
                            borderColor={chosen ? accent : tactileBorder}
                            radius={18}
                            style={styles.pieceCard}
                          >
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={locked ? `${finishItem.name}, coleção bloqueada` : finishItem.name}
                              accessibilityState={{ selected: chosen }}
                              onPress={() => {
                                if (requireAccess(finishItem.id)) {
                                  setWallFinish(finishItem.id);
                                  feedback();
                                }
                              }}
                              style={({ pressed }) => [styles.pieceCardInner, pressed && styles.pressed]}
                            >
                              <Image
                                source={WALL_FINISH_PREVIEWS[finishItem.id]}
                                style={styles.wallFinishPreview}
                                contentFit="cover"
                                accessible={false}
                              />
                              <View style={styles.collectionHeading}>
                                <Text numberOfLines={1} style={[styles.collectionName, styles.flex, { color: ink }]}>
                                  {finishItem.name}
                                </Text>
                                {locked || chosen ? (
                                  <Ionicons
                                    name={locked ? 'lock-closed-outline' : 'checkmark-circle'}
                                    size={16}
                                    color={accent}
                                    accessible={false}
                                  />
                                ) : null}
                              </View>
                            </Pressable>
                          </TactileCard>
                        );
                      })}
                    </View>
                  ) : null}

                  {environmentTab === 'colors' ? (
                    <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={18} style={styles.colorBlockCard}>
                      <RoomAppearanceOptions category="environment" isNight={isNight} />
                    </TactileCard>
                  ) : null}
                </>
              ) : null}

              {catalogCategory === 'rug' && activeTool === 'model' ? (
                <>
                  <View style={styles.shapeRow}>
                    {RUG_SHAPES.map((shape) => {
                      const activeShape = rugShape === shape.id;
                      return (
                        <Pressable
                          key={shape.id}
                          accessibilityRole="button"
                          accessibilityLabel={shape.name}
                          accessibilityState={{ selected: activeShape }}
                          onPress={() => setRugFilter({ selection: rugSelectionKey, shape: shape.id })}
                          style={({ pressed }) => [
                            styles.shapeChoice,
                            { backgroundColor: activeShape ? selectionBg : cardBg },
                            tactileReliefStyle(isNight, {
                              borderColor: activeShape ? accent : tactileBorder,
                              compact: true,
                            }),
                            pressed && styles.pressed,
                          ]}
                        >
                          <View
                            style={[
                              styles.shapeIcon,
                              { borderColor: activeShape ? accent : ink },
                              shape.id === 'round' && styles.roundShape,
                              shape.id === 'oval' && styles.ovalShape,
                              shape.id === 'runner' && styles.runnerShape,
                            ]}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={styles.grid}>
                    {RUG_VARIANTS.filter((variant) => variant.shape === rugShape)
                      .sort(
                        (a, b) =>
                          ['isometric', 'botanic', 'atelier', 'library', 'observatory', 'teahouse'].indexOf(a.theme.id) -
                          ['isometric', 'botanic', 'atelier', 'library', 'observatory', 'teahouse'].indexOf(b.theme.id),
                      )
                      .map((variant) => {
                        const isSelected = selected?.modelId === variant.id;
                        const locked = Boolean(lockedCollection(variant.id, owned));
                        return (
                          <TactileCard
                            key={variant.id}
                            isNight={isNight}
                            compact
                            backgroundColor={isSelected ? selectionBg : cardBg}
                            borderColor={isSelected ? accent : tactileBorder}
                            radius={18}
                            style={styles.pieceCard}
                          >
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${variant.theme.name}, ${RUG_SHAPES.find((shape) => shape.id === variant.shape)?.name}`}
                              accessibilityState={{ selected: isSelected }}
                              onPress={() => {
                                if (selected) apply({ ...selected, modelId: variant.id });
                                else if (requireAccess(variant.id)) addDecoration('rug', 'floor', variant.id);
                              }}
                              style={({ pressed }) => [styles.pieceCardInner, pressed && styles.pressed]}
                            >
                              <RoomPreviewStage
                                source={RUG_PREVIEWS[variant.id]}
                                stageBg={stageBg}
                                cardBg={cardBg}
                                border={tactileBorder}
                                muted={mutedInk}
                              />
                              <View style={styles.cardMetaCopy}>
                                {collectionMark(variant.id)}
                                <View style={styles.collectionHeading}>
                                  <Text numberOfLines={1} style={[styles.buttonText, styles.flex, { color: ink }]}>
                                    {variant.theme.name}
                                  </Text>
                                  {locked || isSelected ? (
                                    <Ionicons
                                      name={locked ? 'lock-closed-outline' : 'checkmark-circle'}
                                      size={16}
                                      color={accent}
                                      accessible={false}
                                    />
                                  ) : null}
                                </View>
                              </View>
                            </Pressable>
                          </TactileCard>
                        );
                      })}
                  </View>
                </>
              ) : null}

              {catalogCategory &&
              !['rug', 'plant', 'cat', 'decoration', 'support'].includes(catalogCategory) &&
              activeTool === 'model' ? (
                <>
                  <Text style={[styles.hint, { color: mutedInk }]}>
                    {selected ? 'Toque em um modelo para trocar a peça.' : 'Escolha um modelo para adicionar à sala.'}
                  </Text>
                  <View style={styles.grid}>
                    {[
                      { id: `isometric-${catalogCategory}`, name: 'Original', image: ROOM_PREVIEWS[catalogCategory] },
                      ...['botanic', 'atelier', 'library', 'observatory', 'teahouse']
                        .filter((theme) => COLLECTION_PREVIEWS[`${theme}-${catalogCategory}`])
                        .map((theme) => ({
                          id: `${theme}-${catalogCategory}`,
                          name: ({
                            botanic: 'Botânica',
                            library: 'Biblioteca',
                            atelier: 'Ateliê',
                            observatory: 'Observatório',
                            teahouse: 'Casa de Chá',
                          } as Record<string, string>)[theme],
                          image: COLLECTION_PREVIEWS[`${theme}-${catalogCategory}`],
                        })),
                    ].map((model) => {
                      const isSelected = selected?.modelId === model.id;
                      const locked = Boolean(lockedCollection(model.id, owned));
                      return (
                        <TactileCard
                          key={model.id}
                          isNight={isNight}
                          compact
                          backgroundColor={isSelected ? selectionBg : cardBg}
                          borderColor={isSelected ? accent : tactileBorder}
                          radius={18}
                          style={styles.pieceCard}
                        >
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${model.name}${locked ? ', bloqueado' : ''}`}
                            accessibilityState={{ selected: isSelected }}
                            onPress={() => {
                              if (selected) {
                                apply({ ...selected, modelId: model.id });
                                feedback();
                              } else if (requireAccess(model.id)) {
                                addDecoration(catalogCategory, undefined, model.id);
                              }
                            }}
                            style={({ pressed }) => [styles.pieceCardInner, pressed && styles.pressed]}
                          >
                            <RoomPreviewStage
                              source={model.image}
                              isPoster={catalogCategory === 'poster'}
                              stageBg={stageBg}
                              cardBg={cardBg}
                              border={tactileBorder}
                              muted={mutedInk}
                            />
                            <View style={styles.cardMetaCopy}>
                              {collectionMark(model.id)}
                              <View style={styles.collectionHeading}>
                                <Text numberOfLines={1} style={[styles.buttonText, styles.flex, { color: ink }]}>
                                  {model.name}
                                </Text>
                                {locked || isSelected || !selected ? (
                                  <Ionicons
                                    name={locked ? 'lock-closed-outline' : selected ? 'checkmark-circle' : 'add-circle-outline'}
                                    size={16}
                                    color={accent}
                                    accessible={false}
                                  />
                                ) : null}
                              </View>
                            </View>
                          </Pressable>
                        </TactileCard>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {selected?.category === 'cat' && activeTool === 'model' ? (
                <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={18} style={styles.colorBlockCard}>
                  <RoomAppearanceOptions category="cat" isNight={isNight} loadingCatId={loadingCatId} />
                </TactileCard>
              ) : null}

              {selected && ['frame', 'poster'].includes(selected.category) && activeTool === 'model' ? (
                <>
                  <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={18} style={styles.artCard}>
                    <RoomArtPreview
                      piece={selected}
                      book={completedBooks.find((book) => book.id === selected.bookId)}
                      isNight={isNight}
                      actions={
                        <View style={styles.artActionsRow}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={busy ? 'Abrindo galeria…' : 'Escolher foto da galeria'}
                            disabled={busy}
                            onPress={() => void choosePhoto()}
                            style={({ pressed }) => [
                              styles.artActionBtn,
                              { backgroundColor: selectionBg },
                              tactileReliefStyle(isNight, { borderColor: accent, compact: true }),
                              busy && styles.disabled,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons name="images-outline" size={16} color={accent} accessible={false} />
                            <Text style={[styles.artActionLabel, { color: accent }]}>
                              {busy ? 'Abrindo…' : 'Galeria'}
                            </Text>
                          </Pressable>
                          {selected.bookId || (selected.photo?.source !== 'none' && (selected.photo || selected.photoUri)) ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={selected.category === 'poster' ? 'Remover imagem' : 'Voltar à arte original'}
                              disabled={busy}
                              onPress={() =>
                                apply({
                                  ...selected,
                                  photoUri: '',
                                  photo: {
                                    source: 'none',
                                    version: nextDecorationId('photo'),
                                    pending: true,
                                    previousPath: selected.photo?.storagePath ?? selected.photo?.previousPath,
                                  },
                                  bookId: undefined,
                                })
                              }
                              style={({ pressed }) => [
                                styles.artActionBtn,
                                { backgroundColor: stageBg },
                                tactileReliefStyle(isNight, { borderColor: tactileBorder, compact: true }),
                                busy && styles.disabled,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Ionicons name="trash-outline" size={16} color={dangerColor} accessible={false} />
                              <Text style={[styles.artActionLabel, { color: dangerColor }]}>
                                {selected.category === 'poster' ? 'Remover' : 'Original'}
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                      }
                    />
                  </TactileCard>

                  {selected.category === 'frame' ? (
                    <View style={styles.row}>
                      {(['square', 'portrait'] as const).map((aspect) => {
                        const activeAspect = (selected.aspect ?? 'square') === aspect;
                        return (
                          <Pressable
                            key={aspect}
                            accessibilityRole="button"
                            accessibilityState={{ selected: activeAspect }}
                            onPress={() => apply({ ...selected, aspect })}
                            style={({ pressed }) => [
                              styles.surfaceChoiceBtn,
                              { backgroundColor: activeAspect ? selectionBg : cardBg },
                              tactileReliefStyle(isNight, {
                                borderColor: activeAspect ? accent : tactileBorder,
                                compact: true,
                              }),
                              pressed && styles.pressed,
                            ]}
                          >
                            <Text numberOfLines={1} style={[styles.buttonText, { color: activeAspect ? accent : ink }]}>
                              {aspect === 'square' ? 'Quadrado' : 'Retrato'}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  {selected.category === 'poster' ? (
                    <TactileCard isNight={isNight} compact backgroundColor={cardBg} borderColor={tactileBorder} radius={18} style={styles.coversCard}>
                      <Text style={[styles.sectionSubheading, { color: ink }]}>Capas desbloqueadas</Text>
                      {completedBooks.length ? (
                        <View style={styles.coversList}>
                          {completedBooks.map((book, index) => {
                            const activeBook = selected.bookId === book.id;
                            return (
                              <View key={book.id}>
                                {index > 0 ? <View style={[styles.coverDivider, { backgroundColor: divider }]} /> : null}
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`Usar capa de ${book.title}`}
                                  accessibilityState={{ selected: activeBook }}
                                  onPress={() =>
                                    apply({
                                      ...selected,
                                      bookId: book.id,
                                      photoUri: undefined,
                                      photo: {
                                        source: 'none',
                                        version: nextDecorationId('photo'),
                                        pending: true,
                                        previousPath: selected.photo?.storagePath ?? selected.photo?.previousPath,
                                      },
                                    })
                                  }
                                  disabled={busy}
                                  style={({ pressed }) => [styles.bookRow, pressed && styles.pressed]}
                                >
                                  <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.bookCover} />
                                  <View style={styles.flex}>
                                    <Text numberOfLines={1} style={[styles.buttonText, { color: ink }]}>
                                      {book.title}
                                    </Text>
                                    {book.author ? (
                                      <Text numberOfLines={1} style={[styles.caption, { color: mutedInk }]}>
                                        {book.author}
                                      </Text>
                                    ) : null}
                                  </View>
                                  <Ionicons
                                    name={activeBook ? 'checkmark-circle' : 'chevron-forward'}
                                    size={18}
                                    color={activeBook ? accent : mutedInk}
                                    accessible={false}
                                  />
                                </Pressable>
                              </View>
                            );
                          })}
                        </View>
                      ) : (
                        <Text style={[styles.hint, { color: mutedInk }]}>
                          Conclua um livro para desbloquear sua capa nos pôsteres.
                        </Text>
                      )}
                    </TactileCard>
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </Animated.ScrollView>

        {collection ? (
          <View style={styles.collectionFooter}>
            <PrimaryButton
              label={collectionLocked ? 'Comprar coleção' : 'Aplicar coleção'}
              isNight={isNight}
              disabled={Boolean(collectionLocked && purchaseBusy)}
              onPress={() => {
                if (collectionLocked) {
                  void openCollectionPaywall(collectionLocked);
                  return;
                }
                setAppearance({ wallPaletteId: collection.wallPaletteId, floorPaletteId: collection.floorPaletteId });
                setWallFinish(collection.id);
                saveRoomChanges(false);
                setCollectionId(null);
              }}
            />
          </View>
        ) : null}
      </Animated.View>

      <RoomSupportPicker
        piece={supportPiece}
        layout={draft}
        night={isNight}
        onClose={() => setSupportPiece(undefined)}
        onPlace={(piece) => {
          apply(piece);
        }}
      />
    </View>
  );
}

function placeWall(piece: RoomPiece, roomSize: number, apply: (p: RoomPiece) => void) {
  const surface = piece.surface === 'back-wall' ? 'left-wall' : 'back-wall';
  apply({
    ...piece,
    surface,
    rotation: surface === 'left-wall' ? Math.PI / 2 : 0,
    position:
      surface === 'left-wall'
        ? [-roomSize / 2 + 0.12, piece.position[1], piece.position[0]]
        : [piece.position[2], piece.position[1], -roomSize / 2 + 0.12],
  });
}

function RoomArtPreview({
  piece,
  book,
  isNight,
  actions,
}: {
  piece: RoomPiece;
  book?: Book;
  isNight: boolean;
  actions: React.ReactNode;
}) {
  const photo = piece.photo?.source === 'none' ? undefined : piece.photo;
  const localUri = piece.photo?.source === 'none' ? undefined : photo?.localUri || piece.photoUri || photo?.providerUrl;
  const [cached, setCached] = useState<{ photo: NonNullable<RoomPiece['photo']>; uri: string }>();

  useEffect(() => {
    if (book || localUri || !photo?.storagePath) return;
    let active = true;
    void cacheAvatar(supabase, 'room', photo, ROOM_PHOTOS_BUCKET)
      .then((uri) => {
        if (active && uri) setCached({ photo, uri });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [book, localUri, photo]);

  const photoUri = localUri ?? (photo && cached?.photo === photo ? cached.uri : undefined);
  const bookCover = useBookCoverUri(book);
  const source = book ? bookCover : photoUri;
  const poster = piece.category === 'poster';
  const label = book ? book.title : photoUri || photo ? 'Foto da galeria' : poster ? 'Sem imagem' : 'Arte original';
  const { colors, darkTheme } = useAppTheme();
  const textColor = isNight ? darkTheme.text : colors.ink;
  const mutedColor = isNight ? darkTheme.textMuted : colors.muted;
  const surfaceBg = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const borderColor = isNight ? darkTheme.border : colors.lineSubtle;

  return (
    <View style={styles.artRow}>
      <View
        style={[
          styles.artMat,
          {
            width: poster ? 64 : 72,
            height: poster ? 96 : piece.aspect === 'portrait' ? 92 : 72,
            backgroundColor: book?.coverColor ?? surfaceBg,
            borderColor,
          },
        ]}
      >
        {source ? (
          <Image source={source} contentFit="cover" recyclingKey={source} style={StyleSheet.absoluteFill} accessible={false} />
        ) : book ? (
          <Ionicons name="book-outline" size={22} color={colors.paper} accessible={false} />
        ) : poster ? (
          <Ionicons name="image-outline" size={24} color={mutedColor} accessible={false} />
        ) : (
          <Image
            source={COLLECTION_PREVIEWS[piece.modelId] ?? ROOM_PREVIEWS[piece.category]}
            contentFit="contain"
            style={StyleSheet.absoluteFill}
            accessible={false}
          />
        )}
      </View>
      <View style={styles.artCopy}>
        <Text numberOfLines={2} accessibilityLabel={`Prévia: ${label}`} style={[styles.artTitle, { color: textColor }]}>
          {label}
        </Text>
        <Text style={[styles.caption, { color: mutedColor }]}>
          {poster ? 'Exibido na parede do cantinho' : 'Moldura personalizável'}
        </Text>
        {actions}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  topSquircle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoPill: {
    height: 42,
    borderRadius: 14,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  undoBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  undoDivider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
  },
  collapsedDockWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  collapsedDock: {
    width: '100%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 4,
  },
  collapsedDockItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  collapsedDockIcon: {
    width: 38,
    height: 32,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collapsedDockLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  panel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderCurve: 'continuous',
    gap: 10,
    boxShadow: '0px -10px 28px rgba(0, 0, 0, 0.18)',
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
  },
  modeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeScrollView: {
    marginVertical: -3,
  },
  modeScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    paddingHorizontal: 2,
  },
  modePill: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modePillLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  collapseBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSquircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 25,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
  },
  hint: {
    fontSize: 13,
    lineHeight: 19,
  },
  sectionSubheading: {
    fontFamily: typography.editorial,
    fontSize: 17,
    lineHeight: 22,
  },
  centerText: {
    textAlign: 'center',
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
  },
  flex: { flex: 1 },
  scroll: { flex: 1 },
  body: {
    gap: 12,
    paddingBottom: 14,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  pieceCard: {
    width: '48%',
    padding: 0,
    overflow: 'hidden',
  },
  pieceCardInner: {
    padding: 8,
    gap: 8,
  },
  stageCard: {
    height: 86,
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageThumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageImage: {
    width: '100%',
    height: '100%',
  },
  posterCardFrame: {
    width: 44,
    height: 62,
    borderRadius: 6,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterThumbFrame: {
    width: 24,
    height: 32,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardMetaCopy: {
    paddingHorizontal: 2,
    paddingBottom: 2,
    gap: 2,
  },
  collectionMarkRow: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 2,
  },
  collectionDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  buttonText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  emptyCard: {
    padding: 16,
    gap: 10,
  },
  comingSoonCard: {
    alignItems: 'center',
    paddingVertical: 26,
    paddingHorizontal: 20,
    gap: 8,
  },
  collectionHeroCard: {
    padding: 12,
    gap: 10,
  },
  collectionHero: {
    width: '100%',
    height: 210,
    borderRadius: 14,
  },
  collectionDetailCard: {
    padding: 12,
    gap: 10,
  },
  collectionWallDetail: {
    width: '100%',
    aspectRatio: 2.5,
    borderRadius: 12,
  },
  collectionCardInner: {
    padding: 8,
    gap: 8,
  },
  collectionPreviewStage: {
    height: 104,
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectionCopy: {
    paddingHorizontal: 2,
    gap: 4,
  },
  collectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  collectionName: {
    fontFamily: typography.editorial,
    fontSize: 16,
  },
  wallFinishPreview: {
    width: '100%',
    aspectRatio: 1.85,
    borderRadius: 12,
  },
  collectionFooter: {
    paddingTop: 4,
  },
  inlineLinkCard: {
    padding: 0,
    overflow: 'hidden',
  },
  inlineLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inlineLinkText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  positionCard: {
    padding: 14,
    gap: 10,
  },
  positionGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  directionPad: {
    alignItems: 'center',
    gap: 4,
  },
  directionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dpadBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  directionCenter: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionVerticalDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  positionSideActions: {
    flex: 1,
    justifyContent: 'center',
  },
  rotateGroup: {
    gap: 10,
  },
  positionLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  rotationStrip: {
    flexDirection: 'row',
    gap: 8,
  },
  rotateBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactActionBtn: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  compactActionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  surfaceChoiceBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  removeBtn: {
    height: 44,
    borderRadius: 14,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  removeLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  colorBlockCard: {
    padding: 14,
    gap: 10,
  },
  restoreSwatchBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shapeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shapeChoice: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shapeIcon: {
    width: 28,
    height: 20,
    borderWidth: 2,
    borderRadius: 3,
  },
  roundShape: { width: 23, height: 23, borderRadius: 12 },
  ovalShape: { width: 30, height: 20, borderRadius: 15 },
  runnerShape: { width: 34, height: 14, borderRadius: 7 },
  artCard: {
    padding: 14,
  },
  artRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  artMat: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  artCopy: {
    flex: 1,
    gap: 6,
  },
  artTitle: {
    fontFamily: typography.editorial,
    fontSize: 17,
    lineHeight: 22,
  },
  artActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  artActionBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  artActionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  coversCard: {
    padding: 14,
    gap: 10,
  },
  coversList: {
    gap: 2,
  },
  coverDivider: {
    height: StyleSheet.hairlineWidth,
  },
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  bookCover: {
    width: 36,
    height: 52,
    borderRadius: 5,
  },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
});
