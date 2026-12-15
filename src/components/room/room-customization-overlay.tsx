import { AppTextInput, useFormFieldStyles } from '../app-text-input';
import { SegmentedTabs } from '../segmented-tabs';
import { petAssets } from './pet-assets';
import { useAppTheme } from '@/src/app-theme';
import { tactileReliefStyle } from '@/src/components/tactile-card';
import { lockedCollection, useCollectionPurchases } from '@/src/services/collection-access';
import { openCollectionPaywall } from '@/src/services/collection-purchases';
import { radii, typography } from "@/src/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Image, Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRoomEditor } from "@/src/store/room-editor-store";
import {
  CAT_OPTIONS, getCatOption, petSettings, type PetSettings,
  ROOM_COLOR_CATEGORIES,
  FLOOR_PALETTES,
  RUG_PALETTES,
  WALL_PALETTES,
} from "@/src/types/room-customization";

export function RoomColorCategories({ selected, onSelect, isNight }: { selected: string; onSelect: (id: string) => void; isNight: boolean }) {
  const owned = useCollectionPurchases(state => state.owned);
  const { colors, darkTheme } = useAppTheme();
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const border = isNight ? darkTheme.border : colors.lineSubtle;
  return <ScrollView accessibilityRole="tablist" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
    {ROOM_COLOR_CATEGORIES.map(category => {
      const active = selected === category.id;
      const locked = Boolean(lockedCollection(category.id, owned));
      const color = active ? accent : muted;
      return <Pressable key={category.id} accessibilityRole="tab"
        accessibilityLabel={locked ? `${category.name}, coleção bloqueada` : category.name}
        accessibilityState={{ selected: active }} onPress={() => onSelect(category.id)}
        style={({ pressed }) => [
          styles.category,
          { backgroundColor: active ? (isNight ? darkTheme.selection : colors.sageSoft) : (isNight ? darkTheme.surface : colors.paper) },
          tactileReliefStyle(isNight, { borderColor: active ? accent : border, compact: true }),
          pressed && styles.pressed,
        ]}>
        {locked || active ? <Ionicons name={locked ? "lock-closed-outline" : "checkmark"} size={14} color={color} accessible={false} /> : null}
        <Text style={[styles.categoryLabel, { color }]}>{category.name}</Text>
      </Pressable>;
    })}
  </ScrollView>;
}

export function RoomColorSwatch({ label, color, selected, locked, isNight, onPress }: {
  label: string; color: string; selected: boolean; locked: boolean; isNight: boolean; onPress: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const border = isNight ? darkTheme.border : colors.lineSubtle;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={locked ? `${label}, coleção bloqueada` : label}
      accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => [
        styles.colorOption,
        { backgroundColor: isNight ? darkTheme.surface : colors.paper },
        tactileReliefStyle(isNight, { borderColor: selected ? accent : border, compact: true, allowOverflow: true }),
        pressed && styles.pressed,
      ]}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      {locked || selected ? <View style={[styles.swatchMark, {
        backgroundColor: locked ? (isNight ? darkTheme.surfaceElevated : colors.paper) : accent,
        borderColor: isNight ? darkTheme.surface : colors.paper,
      }]}>
        <Ionicons name={locked ? "lock-closed" : "checkmark"} size={11} color={locked ? accent : (isNight ? darkTheme.bg : colors.paper)} accessible={false} />
      </View> : null}
    </Pressable>
  );
}

const personalities = [
  { id: 'sleepy', title: 'Dorminhoco', hint: 'Prefere a almofada.', icon: 'moon-outline' },
  { id: 'companion', title: 'Companheiro', hint: 'Fica por perto enquanto você lê.', icon: 'book-outline' },
  { id: 'explorer', title: 'Explorador', hint: 'Passeia mais pelo Refúgio.', icon: 'compass-outline' },
] as const;

export function RoomAppearanceOptions({
  category,
  isNight,
}: {
  category: "environment" | "rug" | "cat";
  isNight: boolean;
}) {
  const owned = useCollectionPurchases(state => state.owned);
  const fields = useFormFieldStyles();
  const appearance = useRoomEditor((state) => state.appearance);
  const setAppearance = useRoomEditor((state) => state.setAppearance);
  const { colors, darkTheme } = useAppTheme();
  if (!appearance) return null;
  const color = isNight ? darkTheme.text : colors.ink;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const border = isNight ? darkTheme.border : colors.lineSubtle;
  if (category === 'cat') {
    const coat = getCatOption(appearance.catId);
    const pet = appearance.pet ?? petSettings();
    const patch = (change: Partial<PetSettings>) => setAppearance({ pet: { ...pet, ...change } });
    const muted = isNight ? darkTheme.textMuted : colors.muted;
    return <View style={styles.petSection}>
      <SegmentedTabs isNight={isNight} selected={coat.species}
        items={[{ id: 'cat', label: 'Gato' }, { id: 'dog', label: 'Cachorro' }, { id: 'rabbit', label: 'Coelho' }]}
        onSelect={species => {
          const first = CAT_OPTIONS.find(item => item.species === species);
          if (first && species !== coat.species) setAppearance({ catId: first.id });
        }} />
      <View style={styles.groups}>
        <Text style={[styles.title, { color }]}>Pelagem · {coat.name}</Text>
        <View style={styles.options}>
          {CAT_OPTIONS.filter(item => item.species === coat.species).map(item =>
            <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={item.name}
              accessibilityState={{ checked: item.id === coat.id }}
              style={({ pressed }) => [styles.coat, {
                backgroundColor: item.id === coat.id ? (isNight ? darkTheme.selection : colors.sageSoft) : 'transparent',
                borderColor: item.id === coat.id ? accent : border,
                borderWidth: item.id === coat.id ? 2 : StyleSheet.hairlineWidth,
              }, pressed && styles.pressed]}
              onPress={() => item.id !== coat.id && setAppearance({ catId: item.id })}>
              <Image source={petAssets[item.id].thumb} style={styles.portrait} resizeMode="contain" />
              {item.id === coat.id && <Ionicons name="checkmark-circle" size={16} color={accent} style={styles.tick} />}
            </Pressable>)}
        </View>
      </View>
      <View style={styles.groups}>
        <View style={styles.nameHeader}>
          <Text style={[styles.title, { color }]}>Nome do pet</Text>
          <Text style={[styles.hint, { color: muted }]}>{pet.name.length}/20</Text>
        </View>
        <AppTextInput
          accessibilityLabel="Nome do pet"
          placeholder="Opcional"
          placeholderTextColor={muted}
          keyboardAppearance={isNight ? 'dark' : 'light'}
          selectionColor={accent}
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={20}
          returnKeyType="done"
          onSubmitEditing={() => Keyboard.dismiss()}
          value={pet.name}
          onChangeText={name => patch({ name })}
          style={[fields.field, isNight && fields.night, { color }]}
        />
      </View>
      <View>
        <Text style={[styles.title, { color }]}>Personalidade</Text>
        {personalities.map(({ id, title, hint, icon }) => {
          const checked = pet.personality === id;
          return <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked }}
            onPress={() => !checked && patch({ personality: id })}
            style={({ pressed }) => [styles.trait, { borderBottomColor: border }, pressed && styles.pressed]}>
            <Ionicons name={icon} size={21} color={checked ? accent : muted} />
            <View style={styles.copy}>
              <Text style={[styles.traitName, { color }]}>{title}</Text>
              <Text style={[styles.hint, { color: muted }]}>{hint}</Text>
            </View>
            <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={checked ? accent : muted} />
          </Pressable>;
        })}
      </View>
      <View style={styles.groups}>
        <Text style={[styles.title, { color }]}>Presença</Text>
        <SegmentedTabs isNight={isNight} selected={pet.presence}
          items={[{ id: 'subtle', label: 'Discreto' }, { id: 'natural', label: 'Natural' }, { id: 'bold', label: 'Destaque' }]}
          onSelect={presence => presence !== pet.presence && patch({ presence })} />
      </View>
    </View>;
  }
  const groups =
    category === "environment"
      ? [
          {
            title: "Paredes",
            field: "wallPaletteId" as const,
            options: WALL_PALETTES.map((p) => ({
              id: p.id,
              name: p.name,
              color: p.previewColor,
            })),
          },
          {
            title: "Piso",
            field: "floorPaletteId" as const,
            options: FLOOR_PALETTES.map((p) => ({
              id: p.id,
              name: p.name,
              color: p.plankColor,
            })),
          },
        ]
      : [
            {
              title: "Tapete",
              field: "rugPaletteId" as const,
              options: RUG_PALETTES.map((p) => ({
                id: p.id,
                name: p.name,
                color: p.mainColor,
              })),
            },
          ];
  return (
    <View style={styles.groups}>
      {groups.map((group) => (
        <View key={group.field} style={styles.groups}>
          {category === "environment" ? (
            <Text style={[styles.title, { color }]}>{group.title}</Text>
          ) : null}
          <View style={styles.options}>
            {group.options.map((option) => {
              const selected = appearance[group.field] === option.id;
              const locked = group.field === "wallPaletteId" || group.field === "floorPaletteId" ? null : lockedCollection(option.id, owned);
              const choose = () => {
                if (locked) { void openCollectionPaywall(locked); return; }
                setAppearance({ [group.field]: option.id });
                if (category === "rug") {
                  const editor = useRoomEditor.getState();
                  const rug = editor.draft?.pieces.find((p) => p.category === "rug");
                  if (rug) editor.update({ ...rug, finish: "original" });
                }
              };
              return <RoomColorSwatch key={option.id} label={option.name}
                color={option.color} selected={selected} locked={Boolean(locked)} isNight={isNight} onPress={choose} />;
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  categories: { gap: 8, paddingVertical: 5, paddingHorizontal: 2 },
  category: { height: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, borderRadius: 12, borderCurve: 'continuous' },
  categoryLabel: { fontSize: 13, fontWeight: '600' },
  pressed: { opacity: 0.72 },
  groups: { gap: 12 },
  title: { fontFamily: typography.editorial, fontSize: 18, lineHeight: 24 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  petSection: { gap: 20 },
  nameHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  coat: {
    width: '22%', aspectRatio: 1, minHeight: 44, borderRadius: radii.medium, borderCurve: 'continuous',
    alignItems: 'center', justifyContent: 'center',
  },
  portrait: { width: '90%', height: '90%' },
  tick: { position: 'absolute', right: 2, bottom: 2 },
  trait: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  copy: { flex: 1, gap: 2 },
  traitName: { fontFamily: typography.ui, fontSize: 16, fontWeight: '600' },
  hint: { fontFamily: typography.ui, fontSize: 14 },
  colorOption: {
    width: 48, height: 48, borderRadius: radii.full,
    alignItems: "center", justifyContent: "center",
  },
  swatchMark: { position: "absolute", right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1, fontSize: 14, fontWeight: "600" },
});
