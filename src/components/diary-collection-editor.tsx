import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { StickerPicker, StickerRow } from './sticker-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { showAlert } from '@/src/components/app-dialog';
import { AppTextInput, useFormFieldStyles } from '@/src/components/app-text-input';
import { LibrarySheet } from '@/src/components/library-sheet';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii } from '@/src/theme';
import type { ReadingFolder } from '@/src/types/book';
import { READING_FOLDER_COLORS } from '@/src/utils/reading-note';

const extraColors = [
  { name: 'Rosa antigo', hex: '#C48B98' }, { name: 'Terracota', hex: '#BE816A' },
  { name: 'Mel', hex: '#D5AE68' }, { name: 'Oliva', hex: '#A2A671' },
  { name: 'Sálvia', hex: '#84A18E' }, { name: 'Azul névoa', hex: '#80A6BC' },
  { name: 'Lavanda', hex: '#A99BC7' }, { name: 'Areia', hex: '#C4B39F' },
  { name: 'Vinho', hex: '#784856' }, { name: 'Cacau', hex: '#795644' },
  { name: 'Mostarda', hex: '#9D742F' }, { name: 'Musgo', hex: '#626E45' },
  { name: 'Pinheiro', hex: '#3E6A61' }, { name: 'Petróleo', hex: '#385B70' },
  { name: 'Ametista', hex: '#615579' }, { name: 'Grafite', hex: '#52585C' },
];

export function FolderCover({ folder, isNight, width }: {
  folder: Pick<ReadingFolder, 'colorId' | 'coverImage' | 'stickerId' | 'stickerPosition'>;
  isNight: boolean;
  width: number;
}) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const palette = READING_FOLDER_COLORS.find(item => item.id === folder.colorId);
  const position = folder.stickerPosition ?? (folder.coverImage ? 'right' : 'center');
  const tint = palette ? (isNight ? palette.dark : palette.light) : folder.colorId;

  return (
    <View accessible={false} style={{ width, height: width * 0.72 }}>
      <View style={[styles.tab, { backgroundColor: tint }]} />
      <View style={[styles.back, { backgroundColor: tint }]} />
      <View style={[styles.sheet, { backgroundColor: colors.softFill, transform: [{ rotate: '-3deg' }] }]} />
      <View style={[styles.sheet, { backgroundColor: colors.paper, transform: [{ rotate: '2deg' }] }]} />
      <View style={[styles.folder, { backgroundColor: tint }]}>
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
  const actionText = isNight ? darkTheme.actionText : colors.paper;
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

  return (
    <LibrarySheet visible height={Math.round(height * 0.84)} hasForm onClose={onClose}
      title={folder ? 'Editar coleção' : 'Nova coleção'}
      backgroundColor={isNight ? darkTheme.surface : colors.paper} textColor={ink} mutedColor={muted}>
      <View style={styles.form}>
        <Text style={[styles.fieldLabel, { color: ink }]}>Nome da coleção</Text>
        <AppTextInput accessibilityLabel="Nome da coleção" value={name} onChangeText={setName}
          style={[formFieldStyles.field, isNight && formFieldStyles.night]}
          maxLength={32} returnKeyType="done" keyboardAppearance={isNight ? 'dark' : 'light'} placeholder="Ex.: Trechos favoritos" />
        <View style={styles.preview}><FolderCover folder={{ colorId, coverImage, stickerId: stickerIds[0], stickerPosition }} isNight={isNight} width={156} /></View>
        {stickerIds.length > 0 && (
          <View style={styles.actions}>
            {(['left', 'center', 'right'] as const).map((position, index) => {
              const selected = (stickerPosition ?? (coverImage ? 'right' : 'center')) === position;
              return (
                <Pressable key={position} accessibilityRole="button" accessibilityState={{ selected }}
                  accessibilityLabel={`Posição do sticker, ${['esquerda', 'central', 'direita'][index]}`}
                  onPress={() => setStickerPosition(position)}
                  style={[controls.iconButton, selected && { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft }]}>
                  <Ionicons name={(['arrow-back', 'locate-outline', 'arrow-forward'] as const)[index]} size={19} color={accent} />
                </Pressable>
              );
            })}
          </View>
        )}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={picking} onPress={choosePhoto} style={controls.button}>
            <Text style={[controls.buttonText, { color: accent }]}>{picking ? 'Preparando…' : coverImage ? 'Trocar foto' : 'Adicionar foto'}</Text>
          </Pressable>
          {coverImage && <Pressable accessibilityRole="button" disabled={picking} onPress={() => setCoverImage(undefined)} style={controls.button}>
            <Text style={[controls.buttonText, { color: isNight ? darkTheme.danger : colors.danger }]}>Remover foto</Text>
          </Pressable>}
        </View>
        <StickerPicker inline value={stickerIds} onChange={setStickerIds} limit={1} isNight={isNight} onBeforeNavigate={onClose} />
        <Text style={{ color: ink }}>Cor da pasta</Text>
        <View style={styles.swatches}>
          {READING_FOLDER_COLORS.map(color => (
            <Pressable key={color.id} accessibilityRole="button" accessibilityLabel={color.name}
              accessibilityState={{ selected: colorId === color.id }}
              onPress={() => setColorId(color.id)}
              style={[controls.iconButton, { backgroundColor: isNight ? color.dark : color.light }]}>
              {colorId === color.id && <Ionicons name="checkmark" size={20} color={isNight ? color.darkText : color.text} />}
            </Pressable>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showMoreColors }}
          onPress={() => { Keyboard.dismiss(); setShowMoreColors(value => !value); }}
          style={({ pressed }) => [controls.button, styles.moreColors, pressed && controls.buttonPressed]}>
          <Ionicons name="color-palette-outline" size={20} color={accent} />
          <Text style={[controls.buttonText, { color: accent }]}>{showMoreColors ? 'Recolher paleta' : 'Mais cores'}</Text>
          <Ionicons name={showMoreColors ? 'chevron-up' : 'chevron-down'} size={16} color={accent} />
        </Pressable>
        {showMoreColors && <View style={styles.swatches}>
          {extraSwatches.map(({ name: label, hex }) => {
            const selected = colorId.toUpperCase() === hex;
            return (
              <Pressable key={hex} accessibilityRole="button" accessibilityLabel={label}
                accessibilityState={{ selected }} onPress={() => setColorId(hex)}
                style={({ pressed }) => [controls.iconButton, { backgroundColor: hex }, pressed && controls.buttonPressed]}>
                {selected && <Ionicons name="checkmark-circle" size={22} color={colors.paper} style={styles.swatchCheck} />}
              </Pressable>
            );
          })}
        </View>}
        <Pressable accessibilityRole="button" disabled={disabled} onPress={save}
          style={({ pressed }) => [controls.button, { backgroundColor: isNight ? darkTheme.primary : colors.ink }, disabled && controls.buttonDisabled, pressed && controls.buttonPressed]}>
          <Text style={[controls.buttonText, { color: actionText }]}>{folder ? 'Salvar alterações' : 'Criar coleção'}</Text>
        </Pressable>
      </View>
    </LibrarySheet>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  tab: { width: '45%', height: '35%', borderRadius: radii.small },
  back: { position: 'absolute', top: '12%', bottom: 0, width: '100%', borderRadius: radii.small },
  sheet: { position: 'absolute', top: '17%', left: '6%', width: '88%', height: '60%', borderRadius: 5 },
  folder: { position: 'absolute', top: '25%', bottom: 0, width: '100%', borderRadius: radii.small, borderWidth: StyleSheet.hairlineWidth, borderColor: '#30251F35', overflow: 'hidden' },
  centerSticker: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] },
  folderSticker: { position: 'absolute' },
  photo: { position: 'absolute', top: '12%', bottom: '12%', left: '8%', right: '22%', borderRadius: 4, borderColor: colors.paper, borderWidth: 3, transform: [{ rotate: '-4deg' }] },
  form: { gap: 12 },
  fieldLabel: { fontSize: 14, fontWeight: '600' },
  preview: { alignItems: 'center', paddingTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  moreColors: { flexDirection: 'row', gap: 8 },
  swatchCheck: { textShadowColor: colors.ink, textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
