import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import type { ProfileTheme } from '@/src/profile-theme';
import { PrimaryButton } from '@/src/components/primary-button';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import { StickerPicker, StickerRow } from './sticker-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type BoxShadowValue } from 'react-native';

import { showAlert } from '@/src/components/app-dialog';
import { AppTextInput, useFormFieldStyles } from '@/src/components/app-text-input';
import { LibrarySheet } from '@/src/components/library-sheet';
import { useLibraryStore } from '@/src/store/library-store';
import { radii, typography } from '@/src/theme';
import type { ReadingFolder } from '@/src/types/book';
import { READING_FOLDER_COLORS } from '@/src/utils/reading-note';

const extraColors = [
  { name: 'Rosa antigo', hex: '#D9889B' }, { name: 'Terracota', hex: '#D47E62' },
  { name: 'Mel', hex: '#E6B85C' }, { name: 'Oliva', hex: '#A9B468' },
  { name: 'Sálvia', hex: '#6EB58B' }, { name: 'Azul névoa', hex: '#68A8CC' },
  { name: 'Lavanda', hex: '#A792D6' }, { name: 'Areia', hex: '#D4BC9C' },
  { name: 'Vinho', hex: '#A35269' }, { name: 'Cacau', hex: '#9E6B4F' },
  { name: 'Mostarda', hex: '#C29032' }, { name: 'Musgo', hex: '#708A4B' },
  { name: 'Pinheiro', hex: '#3E8A7C' }, { name: 'Petróleo', hex: '#3D799C' },
  { name: 'Ametista', hex: '#7D69A8' }, { name: 'Grafite', hex: '#657482' },
];

function getFolderPaperPalette(themeId: ProfileTheme) {
  switch (themeId) {
    case 'bound':
      return { backSheet: '#E8D3B3', frontSheet: '#FAF0DD', line: 'rgba(116, 68, 42, 0.16)', border: 'rgba(92, 44, 56, 0.20)' };
    case 'night':
      return { backSheet: '#C8D8EE', frontSheet: '#EDF4FC', line: 'rgba(34, 54, 86, 0.16)', border: 'rgba(26, 38, 56, 0.22)' };
    case 'notebook':
      return { backSheet: '#EDE0C4', frontSheet: '#FFFBF0', line: 'rgba(108, 86, 56, 0.17)', border: 'rgba(108, 86, 56, 0.20)' };
    case 'gold':
    case 'goldDark':
      return { backSheet: '#EAE0CA', frontSheet: '#FDF9F0', line: 'rgba(122, 96, 46, 0.16)', border: 'rgba(122, 96, 46, 0.20)' };
    default:
      return { backSheet: '#EDE2CF', frontSheet: '#FFFBF4', line: 'rgba(74, 56, 44, 0.14)', border: 'rgba(50, 37, 31, 0.15)' };
  }
}

const FOLDER_FRONT_SHADOW: BoxShadowValue[] = [
  { offsetX: 0, offsetY: 1.5, blurRadius: 0, color: 'rgba(255, 255, 255, 0.34)', inset: true },
  { offsetX: 0, offsetY: -3, blurRadius: 0, color: 'rgba(0, 0, 0, 0.24)', inset: true },
  { offsetX: 0, offsetY: -2, blurRadius: 6, color: 'rgba(0, 0, 0, 0.18)' },
];

const COLLECTION_MENU_ICONS = {
  pencil: 'create-outline',
  'plus.circle': 'add-circle-outline',
  trash: 'trash-outline',
} as const;
type CollectionMenuSymbol = keyof typeof COLLECTION_MENU_ICONS;
let collectionMenuAndroidIcons: Promise<Partial<Record<CollectionMenuSymbol, MenuAction['image']>>> | undefined;

function loadCollectionMenuAndroidIcons() {
  return (collectionMenuAndroidIcons ??= Promise.all(
    Object.entries(COLLECTION_MENU_ICONS).map(async ([symbol, iconName]) => [
      symbol,
      await Ionicons.getImageSource(iconName, 24, 'black'),
    ]),
  ).then(Object.fromEntries));
}

export function CollectionOptionsMenu({
  folderName,
  isNight,
  variant = 'header',
  onEdit,
  onNewMemory,
  onDelete,
}: {
  folderName: string;
  isNight: boolean;
  variant?: 'header' | 'card';
  onEdit: () => void;
  onNewMemory: () => void;
  onDelete: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const [androidIcons, setAndroidIcons] = useState<Partial<Record<CollectionMenuSymbol, MenuAction['image']>>>({});

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void loadCollectionMenuAndroidIcons()
      .then(setAndroidIcons)
      .catch(() => {
        collectionMenuAndroidIcons = undefined;
      });
  }, []);

  const iconFor = (symbol: CollectionMenuSymbol): MenuAction['image'] =>
    Platform.OS === 'android' ? androidIcons[symbol] : symbol;
  const dangerColor = isNight ? darkTheme.danger : colors.danger;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const border = isNight ? darkTheme.border : colors.line;

  const actions: MenuAction[] = [
    {
      id: 'edit',
      title: 'Editar nome e capa',
      image: iconFor('pencil'),
    },
    {
      id: 'new_memory',
      title: 'Nova memória',
      image: iconFor('plus.circle'),
    },
    {
      id: 'delete',
      title: 'Excluir coleção',
      image: iconFor('trash'),
      imageColor: dangerColor,
      attributes: { destructive: true },
    },
  ];

  const isHeader = variant === 'header';

  return (
    <MenuView
      style={isHeader ? styles.menuHeaderTrigger : styles.menuCardTrigger}
      colorScheme={isNight ? 'dark' : 'light'}
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        if (Platform.OS === 'ios') void Haptics.selectionAsync();
        if (nativeEvent.event === 'edit') onEdit();
        else if (nativeEvent.event === 'new_memory') onNewMemory();
        else if (nativeEvent.event === 'delete') onDelete();
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Opções de ${folderName}`}
        style={
          isHeader
            ? [
                styles.menuHeaderButton,
                { backgroundColor: isNight ? darkTheme.surface : colors.paper },
                tactileReliefStyle(isNight, { borderColor: border, compact: true }),
              ]
            : [
                styles.menuCardButton,
                {
                  backgroundColor: isNight ? darkTheme.surfaceElevated : colors.softFill,
                  borderColor: isNight ? darkTheme.borderSubtle : colors.lineSubtle,
                },
              ]
        }
      >
        <Ionicons
          name="ellipsis-horizontal"
          size={isHeader ? 20 : 17}
          color={isHeader ? ink : muted}
          accessible={false}
        />
      </View>
    </MenuView>
  );
}

export function FolderCover({ folder, isNight, width }: {
  folder: Pick<ReadingFolder, 'colorId' | 'coverImage' | 'stickerId' | 'stickerPosition'>;
  isNight: boolean;
  width: number;
}) {
  const { id: themeId } = useAppTheme();
  const styles = useStyles();
  const palette = READING_FOLDER_COLORS.find(item => item.id === folder.colorId);
  const position = folder.stickerPosition ?? (folder.coverImage ? 'right' : 'center');
  const tint = palette ? (isNight ? palette.dark : palette.light) : folder.colorId;
  const paper = getFolderPaperPalette(themeId);

  return (
    <View accessible={false} style={{ width, height: width * 0.72 }}>
      <View
        style={[
          styles.tab,
          {
            backgroundColor: tint,
            boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255, 255, 255, 0.22)', inset: true }],
          },
        ]}
      >
        <View pointerEvents="none" style={styles.folderBackShade} />
      </View>
      <View
        style={[
          styles.back,
          {
            backgroundColor: tint,
            boxShadow: isNight ? '0px 8px 16px rgba(0, 0, 0, 0.34)' : '0px 6px 14px rgba(32, 20, 14, 0.14)',
          },
        ]}
      >
        <View pointerEvents="none" style={styles.folderBackShade} />
      </View>
      <View
        style={[
          styles.sheet,
          styles.backSheet,
          {
            backgroundColor: paper.backSheet,
            borderColor: paper.border,
          },
        ]}
      />
      <View
        style={[
          styles.sheet,
          styles.frontSheet,
          {
            backgroundColor: paper.frontSheet,
            borderColor: paper.border,
          },
        ]}
      >
        <View pointerEvents="none" style={styles.sheetLines}>
          <View style={[styles.sheetRule, { backgroundColor: paper.line }]} />
          <View style={[styles.sheetRule, styles.sheetRuleShort, { backgroundColor: paper.line }]} />
        </View>
      </View>
      <View style={[styles.folder, { backgroundColor: tint, boxShadow: FOLDER_FRONT_SHADOW }]}>
        {folder.coverImage && <Image source={folder.coverImage} contentFit="cover" style={styles.photo} />}
        {folder.stickerId && (
          <View style={[styles.folderSticker, position === 'center' ? styles.centerSticker : { [position]: 6, bottom: 5 }]}>
            <StickerRow ids={[folder.stickerId]} size={Math.round(width * (folder.coverImage ? 0.36 : 0.46))} />
          </View>
        )}
      </View>
    </View>
  );
}

export function CollectionEditor({ folder, isNight, onClose }: {
  folder?: ReadingFolder;
  isNight: boolean;
  onClose: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const formFieldStyles = useFormFieldStyles();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const [name, setName] = useState(folder?.name ?? '');
  const [colorId, setColorId] = useState(folder?.colorId ?? READING_FOLDER_COLORS[0].id);
  const [showMoreColors, setShowMoreColors] = useState(Boolean(folder?.colorId.startsWith('#')));
  const [coverImage, setCoverImage] = useState(folder?.coverImage);
  const [stickerPosition, setStickerPosition] = useState(folder?.stickerPosition);
  const [stickerIds, setStickerIds] = useState(folder?.stickerId ? [folder.stickerId] : []);
  const [picking, setPicking] = useState(false);
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const dividerColor = isNight ? darkTheme.borderSubtle : colors.lineSubtle;
  const iconChipBg = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const selectionBg = isNight ? darkTheme.selection : colors.sageSoft;
  const danger = isNight ? darkTheme.danger : colors.danger;
  const disabled = !name.trim() || picking;
  const savedTint = folder?.colorId.toUpperCase();
  const extraSwatches = savedTint?.startsWith('#') && !extraColors.some(color => color.hex === savedTint)
    ? [{ name: 'Cor salva', hex: savedTint }, ...extraColors] : extraColors;

  const choosePhoto = async () => {
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3] });
      if (result.canceled) return;
      const asset = result.assets[0];
      const image = await ImageManipulator.manipulate(asset.uri)
        .resize(asset.width >= asset.height ? { width: 320 } : { height: 320 })
        .renderAsync();
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.68, base64: true });
      if (!saved.base64 || saved.base64.length > 99_000) throw new Error('Invalid folder cover');
      setCoverImage(`data:image/jpeg;base64,${saved.base64}`);
    } catch {
      showAlert('Foto indisponível', 'Não foi possível preparar a foto. Escolha outra imagem.');
    } finally {
      setPicking(false);
    }
  };

  const save = () => {
    if (disabled) return;
    const store = useLibraryStore.getState();
    const input = { name, colorId, coverImage, stickerId: stickerIds[0], stickerPosition };
    if (folder) store.updateReadingFolder(folder.id, input);
    else if (!store.addReadingFolder(input)) return;
    onClose();
  };

  const footer = (
    <View style={[styles.sheetFooter, { borderTopColor: dividerColor }]}>
      <PrimaryButton
        label={folder ? 'Salvar alterações' : 'Criar coleção'}
        disabled={disabled}
        loading={picking}
        isNight={isNight}
        onPress={save}
      />
    </View>
  );

  return (
    <LibrarySheet
      visible
      height={Math.round(height * 0.86)}
      hasForm
      onClose={onClose}
      title={folder ? 'Editar coleção' : 'Nova coleção'}
      backgroundColor={isNight ? darkTheme.bg : colors.cream}
      textColor={ink}
      mutedColor={muted}
      footer={footer}
    >
      <View style={styles.form}>
        <TactileCard compact isNight={isNight} radius={20} style={styles.previewCard}>
          <FolderCover
            folder={{ colorId, coverImage, stickerId: stickerIds[0], stickerPosition }}
            isNight={isNight}
            width={144}
          />
          <Text
            numberOfLines={2}
            style={[
              styles.previewTitle,
              { color: name.trim() ? ink : muted },
              !name.trim() && styles.previewTitlePlaceholder,
            ]}
          >
            {name.trim() || 'Nova coleção'}
          </Text>
          {stickerIds.length > 0 ? (
            <View
              style={[
                styles.positionSegmented,
                { backgroundColor: isNight ? darkTheme.bg : colors.softFill, borderColor: dividerColor },
              ]}
            >
              {(['left', 'center', 'right'] as const).map((position, index) => {
                const label = (['Esquerda', 'Centro', 'Direita'] as const)[index];
                const selected = (stickerPosition ?? (coverImage ? 'right' : 'center')) === position;
                return (
                  <Pressable
                    key={position}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Posição do sticker: ${label}`}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setStickerPosition(position);
                    }}
                    style={[
                      styles.positionSegment,
                      selected && {
                        backgroundColor: isNight ? selectionBg : colors.paper,
                        borderColor: dividerColor,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.positionSegmentText,
                        { color: selected ? accent : muted },
                        selected && styles.positionSegmentTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </TactileCard>

        <TactileCard compact isNight={isNight} radius={18} style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionLabel, { color: muted }]}>Nome da coleção</Text>
            {name.length >= 18 ? (
              <Text style={[styles.sectionHint, { color: muted }]}>{name.length}/32</Text>
            ) : null}
          </View>
          <AppTextInput
            accessibilityLabel="Nome da coleção"
            value={name}
            onChangeText={setName}
            style={[formFieldStyles.field, isNight && formFieldStyles.night, styles.nameInput]}
            maxLength={32}
            returnKeyType="done"
            keyboardAppearance={isNight ? 'dark' : 'light'}
            placeholder="Ex.: Trechos favoritos"
          />
        </TactileCard>

        <TactileCard compact isNight={isNight} radius={18} style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionLabel, { color: muted }]}>Cor da pasta</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showMoreColors }}
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                Keyboard.dismiss();
                setShowMoreColors((value) => !value);
              }}
              style={({ pressed }) => [styles.moreColorsToggle, pressed && styles.pressed]}
            >
              <Text style={[styles.moreColorsText, { color: accent }]}>
                {showMoreColors ? 'Recolher' : 'Mais cores'}
              </Text>
              <Ionicons name={showMoreColors ? 'chevron-up' : 'chevron-down'} size={15} color={accent} accessible={false} />
            </Pressable>
          </View>
          <View style={styles.swatches}>
            {READING_FOLDER_COLORS.map((color) => {
              const selected = colorId === color.id;
              return (
                <Pressable
                  key={color.id}
                  accessibilityRole="button"
                  accessibilityLabel={color.name}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                    setColorId(color.id);
                  }}
                  style={({ pressed }) => [
                    styles.swatchButton,
                    {
                      backgroundColor: isNight ? color.dark : color.light,
                      borderColor: selected ? accent : dividerColor,
                      borderWidth: selected ? 2.5 : StyleSheet.hairlineWidth,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  {selected ? (
                    <Ionicons name="checkmark" size={18} color={isNight ? color.darkText : color.text} accessible={false} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {showMoreColors ? (
            <View style={[styles.extraSwatchesWrap, { borderTopColor: dividerColor }]}>
              <View style={styles.extraSwatches}>
                {extraSwatches.map(({ name: label, hex }) => {
                  const selected = colorId.toUpperCase() === hex;
                  return (
                    <Pressable
                      key={hex}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                        setColorId(hex);
                      }}
                      style={({ pressed }) => [
                        styles.extraSwatchButton,
                        {
                          backgroundColor: hex,
                          borderColor: selected ? (isNight ? darkTheme.text : colors.ink) : 'rgba(50, 37, 31, 0.14)',
                          borderWidth: selected ? 2.5 : StyleSheet.hairlineWidth,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      {selected ? (
                        <Ionicons name="checkmark" size={16} color={colors.paper} style={styles.swatchCheck} accessible={false} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </TactileCard>

        <TactileCard compact isNight={isNight} radius={18} style={styles.groupedCard}>
          <View style={styles.groupedRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={coverImage ? 'Trocar foto da capa' : 'Adicionar foto à capa'}
              disabled={picking}
              onPress={() => {
                Keyboard.dismiss();
                void choosePhoto();
              }}
              style={({ pressed }) => [styles.photoRowMain, pressed && styles.pressed]}
            >
              <View style={[styles.rowThumb, { backgroundColor: iconChipBg }]}>
                {coverImage ? (
                  <Image source={coverImage} contentFit="cover" style={StyleSheet.absoluteFill} />
                ) : (
                  <Ionicons name="image-outline" size={19} color={accent} accessible={false} />
                )}
              </View>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowTitle, { color: ink }]}>Foto na capa</Text>
                <Text style={[styles.rowSubtitle, { color: muted }]}>
                  {picking ? 'Preparando imagem…' : coverImage ? 'Toque para trocar' : 'Opcional · recorte 4:3'}
                </Text>
              </View>
              {!coverImage ? (
                <Ionicons name="chevron-forward" size={18} color={muted} accessible={false} />
              ) : null}
            </Pressable>
            {coverImage ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remover foto da capa"
                disabled={picking}
                hitSlop={6}
                onPress={() => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  setCoverImage(undefined);
                }}
                style={({ pressed }) => [styles.removePhotoButton, pressed && styles.pressed]}
              >
                <Ionicons name="trash-outline" size={18} color={danger} accessible={false} />
              </Pressable>
            ) : null}
          </View>
          <View style={[styles.rowDivider, { backgroundColor: dividerColor }]} />
          <StickerPicker inline bare value={stickerIds} onChange={setStickerIds} limit={1} isNight={isNight} onBeforeNavigate={onClose} />
        </TactileCard>
      </View>
    </LibrarySheet>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  tab: { width: '45%', height: '35%', borderRadius: radii.small, borderCurve: 'continuous', overflow: 'hidden' },
  back: { position: 'absolute', top: '12%', bottom: 0, width: '100%', borderRadius: radii.small, borderCurve: 'continuous', overflow: 'hidden' },
  folderBackShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.22)' },
  sheet: {
    position: 'absolute',
    top: '17%',
    left: '6%',
    width: '88%',
    height: '60%',
    borderRadius: 5,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  backSheet: {
    transform: [{ rotate: '-3.5deg' }],
    boxShadow: '0px 2px 5px rgba(15, 10, 8, 0.20)',
  },
  frontSheet: {
    transform: [{ rotate: '2.2deg' }],
    boxShadow: '0px 2px 6px rgba(15, 10, 8, 0.22)',
  },
  sheetLines: { marginTop: '5%', paddingHorizontal: '10%', gap: 3 },
  sheetRule: { height: 1.5, borderRadius: 1 },
  sheetRuleShort: { width: '68%' },
  folder: {
    position: 'absolute',
    top: '25%',
    bottom: 0,
    width: '100%',
    borderRadius: radii.small,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    overflow: 'hidden',
  },
  centerSticker: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] },
  folderSticker: { position: 'absolute' },
  photo: { position: 'absolute', top: '12%', bottom: '12%', left: '8%', right: '22%', borderRadius: 4, borderColor: colors.paper, borderWidth: 3, transform: [{ rotate: '-4deg' }] },
  form: { gap: 14, paddingBottom: 12 },
  sheetFooter: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  previewCard: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 16,
    gap: 12,
  },
  previewTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
  },
  previewTitlePlaceholder: { opacity: 0.65 },
  positionSegmented: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 3,
    alignSelf: 'stretch',
  },
  positionSegment: {
    flex: 1,
    minHeight: 34,
    borderRadius: 9,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  positionSegmentText: { fontSize: 13, fontWeight: '500' },
  positionSegmentTextActive: { fontWeight: '600' },
  sectionCard: {
    padding: 14,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionLabel: { fontSize: 13, fontWeight: '600' },
  sectionHint: { fontSize: 12, fontVariant: ['tabular-nums'] },
  nameInput: { minHeight: 46, borderRadius: 12 },
  moreColorsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  moreColorsText: { fontSize: 13, fontWeight: '600' },
  swatches: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  swatchButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extraSwatchesWrap: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  extraSwatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  extraSwatchButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchCheck: { textShadowColor: colors.ink, textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  groupedCard: { padding: 0 },
  groupedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  photoRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowThumb: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowSubtitle: { fontSize: 12 },
  removePhotoButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 66,
  },
  menuHeaderTrigger: {
    width: 42,
    height: 42,
  },
  menuHeaderButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCardTrigger: {
    width: 34,
    height: 34,
  },
  menuCardButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
}));
