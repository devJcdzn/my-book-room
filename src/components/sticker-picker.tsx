import { useAppTheme } from '@/src/app-theme';
import type { profilePalette } from '@/src/profile-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
import { DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { useLibraryStore } from '@/src/store/library-store';
import { radii, typography } from '@/src/theme';
import { evaluateMilestones, READING_MILESTONES } from '@/src/utils/reading-milestones';
import {
  getStickerProgress,
  STICKER_PACKS,
} from '@/src/utils/sticker-rewards';

const STICKER_LABEL_MAP = new Map(
  STICKER_PACKS.flatMap((pack) => pack.stickers.map((s) => [s.id, s.label] as const)),
);

export function getStickerLabel(id: string): string | undefined {
  return STICKER_LABEL_MAP.get(id);
}

const SCRAPBOOK_TILTS = ['-4.5deg', '3.8deg', '-2.8deg', '4.2deg', '-3.2deg'] as const;

const stickerHash = (id: string) =>
  id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

export function StickerRow({
  ids = [],
  size = 30,
  gap,
  scrapbook = false,
}: {
  ids?: string[];
  size?: number;
  gap?: number;
  scrapbook?: boolean;
}) {
  const valid = ids.filter((id) => Boolean(STICKER_ASSETS[id]));
  if (!valid.length) return null;
  const resolvedGap = gap ?? (size <= 32 ? 6 : 10);

  return (
    <View style={[styles.row, { gap: resolvedGap }]}>
      {valid.map((id, index) => {
        const tilt = scrapbook
          ? SCRAPBOOK_TILTS[(index + stickerHash(id)) % SCRAPBOOK_TILTS.length]
          : undefined;
        const offsetY = scrapbook && valid.length > 1 ? (index % 2 === 0 ? -1.5 : 1.5) : 0;
        const image = (
          <Image
            key={scrapbook ? undefined : id}
            source={STICKER_ASSETS[id]}
            accessibilityLabel={STICKER_LABEL_MAP.get(id)}
            style={{ width: size, height: size }}
            contentFit="contain"
          />
        );
        if (!scrapbook) return image;
        return (
          <View
            key={id}
            style={[
              styles.scrapbookWrap,
              { transform: [{ rotate: tilt! }, { translateY: offsetY }] },
            ]}
          >
            {image}
          </View>
        );
      })}
    </View>
  );
}

function StickerPickerContent({
  value,
  onChange,
  limit,
  isNight,
  onNavigateRewards,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  limit: number;
  isNight: boolean;
  onNavigateRewards: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const rewards = useLibraryStore((s) => s.stickerRewards);
  const redemptions = useLibraryStore((s) => s.stickerRedemptions);
  const { unlockedPackIds, lockedCount, creditBalance } = getStickerProgress(rewards, redemptions);
  const unlockedPacks = STICKER_PACKS.filter((p) => unlockedPackIds.has(p.id));

  const ink = isNight ? darkTheme.text : colors.ink;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const tileBg = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const selectedBg = isNight ? darkTheme.selection : colors.sageSoft;
  const border = isNight ? darkTheme.border : colors.line;

  const toggle = (id: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    if (value.includes(id)) {
      onChange(value.filter((v) => v !== id));
    } else if (limit === 1) {
      onChange([id]);
    } else if (value.length < limit) {
      onChange([...value, id]);
    }
  };

  return (
    <View style={styles.sheetBody}>
      {creditBalance.total > 0 && lockedCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onNavigateRewards}
          style={({ pressed }) => [
            styles.unlockBanner,
            { backgroundColor: selectedBg, borderColor: border },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="gift-outline" size={18} color={accent} accessible={false} />
          <Text style={[styles.unlockBannerText, { color: ink }]}>
            {creditBalance.total === 1
              ? '1 escolha livre para liberar stickers'
              : `${creditBalance.total} escolhas livres para liberar stickers`}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={accent} accessible={false} />
        </Pressable>
      ) : null}

      {unlockedPacks.map((pack) => (
        <View key={pack.id} style={styles.packSection}>
          <Text style={[styles.packTitle, { color: ink }]}>{pack.name}</Text>
          <View style={styles.grid}>
            {pack.stickers.map((sticker) => {
              const selected = value.includes(sticker.id);
              const disabled = !selected && limit > 1 && value.length >= limit;
              return (
                <Pressable
                  key={sticker.id}
                  accessibilityRole="checkbox"
                  accessibilityLabel={sticker.label}
                  accessibilityState={{ checked: selected, disabled }}
                  disabled={disabled}
                  onPress={() => toggle(sticker.id)}
                  style={({ pressed }) => [
                    styles.stickerTile,
                    {
                      backgroundColor: selected ? selectedBg : tileBg,
                      borderColor: selected ? accent : 'transparent',
                      opacity: disabled ? 0.42 : 1,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Image
                    source={STICKER_ASSETS[sticker.id]}
                    style={styles.stickerImage}
                    contentFit="contain"
                  />
                  {selected ? (
                    <View style={[styles.checkBadge, { backgroundColor: accent }]}>
                      <Ionicons
                        name="checkmark"
                        size={11}
                        color={isNight ? darkTheme.actionText : colors.paper}
                        accessible={false}
                      />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      {lockedCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onNavigateRewards}
          style={({ pressed }) => [
            styles.moreRow,
            { borderColor: border },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="albums-outline" size={17} color={accent} accessible={false} />
          <Text style={[styles.moreText, { color: accent }]}>
            Ver todos os conjuntos ({unlockedPacks.length}/{STICKER_PACKS.length})
          </Text>
          <Ionicons name="chevron-forward" size={16} color={accent} accessible={false} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function StickerPickerSheet({
  visible,
  onClose,
  value,
  onChange,
  limit = 3,
  isNight: nightOverride,
}: {
  visible: boolean;
  onClose: () => void;
  value: string[];
  onChange: (ids: string[]) => void;
  limit?: number;
  isNight?: boolean;
}) {
  const { colors, darkTheme, isNight: appNight } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const { height } = useWindowDimensions();

  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const surface = isNight ? darkTheme.surface : colors.paper;

  return (
    <LibrarySheet
      visible={visible}
      onClose={onClose}
      title="Stickers"
      height={Math.min(Math.round(height * 0.78), 640)}
      backgroundColor={surface}
      textColor={ink}
      mutedColor={muted}
      description={
        limit === 1
          ? 'Escolha um sticker para a capa da coleção.'
          : `Escolha até ${limit} stickers para esta memória.`
      }
      footer={
        <View style={styles.sheetFooter}>
          {value.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                onChange([]);
              }}
              style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}
            >
              <Text style={[styles.clearText, { color: muted }]}>Limpar seleção</Text>
            </Pressable>
          ) : null}
          <PrimaryButton
            label={value.length > 0 ? `Aplicar · ${value.length}/${limit}` : 'Concluir'}
            isNight={isNight}
            onPress={onClose}
          />
        </View>
      }
    >
      <StickerPickerContent
        value={value}
        onChange={onChange}
        limit={limit}
        isNight={isNight}
        onNavigateRewards={() => {
          onClose();
          router.push({ pathname: '/sticker-rewards', params: { tab: 'stickers' } });
        }}
      />
    </LibrarySheet>
  );
}

/** Compact row trigger for CollectionEditor and simple form contexts */
export function StickerPicker({
  value,
  onChange,
  limit = 1,
  isNight: nightOverride,
  inline = false,
  bare = false,
  onBeforeNavigate,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  limit?: number;
  isNight?: boolean;
  inline?: boolean;
  bare?: boolean;
  onBeforeNavigate?: () => void;
}) {
  const { colors, darkTheme, isNight: appNight } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const [open, setOpen] = useState(false);
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const bg = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const border = isNight ? darkTheme.border : colors.line;

  const firstId = value[0];
  const summary = value.length === 1 && firstId
    ? getStickerLabel(firstId) ?? '1 sticker'
    : value.length > 1
      ? `${value.length} selecionados`
      : 'Nenhum selecionado';

  return (
    <View style={styles.pickerContainer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Escolher sticker"
        accessibilityState={inline ? { expanded: open } : undefined}
        onPress={() => setOpen((current) => !current)}
        style={({ pressed }) => [
          styles.compactTrigger,
          bare ? styles.compactTriggerBare : { backgroundColor: bg, borderColor: border },
          pressed && styles.pressed,
        ]}
      >
        <View
          style={[
            styles.triggerThumb,
            bare && styles.triggerThumbBare,
            { backgroundColor: bare ? bg : (isNight ? darkTheme.surface : colors.paper) },
          ]}
        >
          {firstId && STICKER_ASSETS[firstId] ? (
            <Image source={STICKER_ASSETS[firstId]} style={styles.triggerThumbImage} contentFit="contain" />
          ) : (
            <Ionicons name="shapes-outline" size={18} color={accent} accessible={false} />
          )}
        </View>
        <View style={styles.triggerCopy}>
          <Text style={[styles.triggerLabel, { color: ink }]}>
            {limit === 1 ? 'Sticker da capa' : 'Stickers'}
          </Text>
          <Text numberOfLines={1} style={[styles.triggerSub, { color: muted }]}>
            {summary}
          </Text>
        </View>
        <Ionicons
          name={inline ? (open ? 'chevron-up' : 'chevron-down') : 'chevron-forward'}
          size={18}
          color={muted}
          accessible={false}
        />
      </Pressable>

      {inline && open ? (
        <View style={[styles.inlinePanel, bare && styles.inlinePanelBare]}>
          <StickerPickerContent
            value={value}
            onChange={onChange}
            limit={limit}
            isNight={isNight}
            onNavigateRewards={() => {
              setOpen(false);
              onBeforeNavigate?.();
              router.push({ pathname: '/sticker-rewards', params: { tab: 'stickers' } });
            }}
          />
          {value.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                onChange([]);
              }}
              style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}
            >
              <Text style={[styles.clearText, { color: muted }]}>Remover sticker</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {!inline ? (
        <StickerPickerSheet
          visible={open}
          onClose={() => setOpen(false)}
          value={value}
          onChange={onChange}
          limit={limit}
          isNight={isNight}
        />
      ) : null}
    </View>
  );
}

/** First-time dismissible onboarding card for Note Editor and Diary */
export function StickerOnboardingCard({
  title,
  description,
  stickerIds = ['estudo-encantado/book-with-clasp'],
  isNight: nightOverride,
  tintedSurface,
  tintedBorder,
  onPress,
  onDismiss,
}: {
  title: string;
  description: string;
  stickerIds?: string[];
  isNight?: boolean;
  tintedSurface?: string;
  tintedBorder?: string;
  onPress: () => void;
  onDismiss: () => void;
}) {
  const { colors, darkTheme, isNight: appNight } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const surface = tintedSurface ?? (isNight ? darkTheme.surface : colors.paper);
  const border = tintedBorder ?? (isNight ? darkTheme.border : colors.line);

  return (
    <View style={[styles.onboardingCard, { backgroundColor: surface }, tactileReliefStyle(isNight, { borderColor: border, compact: true })]}>
      <TactileTopSheen isNight={isNight} subtle />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${description}`}
        onPress={() => {
          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
          onPress();
        }}
        style={({ pressed }) => [styles.onboardingMain, pressed && styles.pressed]}
      >
        <View style={styles.onboardingArt}>
          <StickerRow ids={stickerIds} size={stickerIds.length > 1 ? 38 : 48} gap={4} scrapbook />
        </View>
        <View style={styles.onboardingCopy}>
          <Text style={[styles.onboardingTitle, { color: ink }]}>{title}</Text>
          <Text style={[styles.onboardingDesc, { color: muted }]}>{description}</Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={muted} accessible={false} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fechar dica"
        hitSlop={8}
        onPress={() => {
          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
          onDismiss();
        }}
        style={({ pressed }) => [styles.onboardingClose, pressed && styles.pressed]}
      >
        <Ionicons name="close" size={16} color={muted} accessible={false} />
      </Pressable>
    </View>
  );
}

/** Compact editorial card for Profile: Marcos e mimos */
export function StickerRewardsLink({ isNight: nightOverride, palette }: { isNight?: boolean; palette?: ReturnType<typeof profilePalette> }) {
  const { colors, darkTheme, reading, isNight: appNight } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const books = useLibraryStore((state) => state.books);
  const readingSessions = useLibraryStore((state) => state.readingSessions);
  const readingDays = useLibraryStore((state) => state.readingDays);
  const annualGoal = useLibraryStore((state) => state.profile.annualGoal);
  const onboardingFrameUnlocked = useLibraryStore((state) => state.onboardingFrameUnlocked);
  const claimedMilestones = useLibraryStore((state) => state.claimedMilestones);
  const rewards = useLibraryStore((state) => state.stickerRewards);
  const redemptions = useLibraryStore((state) => state.stickerRedemptions);

  const { unlockedCount, creditBalance } = useMemo(
    () => getStickerProgress(rewards, redemptions),
    [rewards, redemptions],
  );
  const { pending, claimed } = useMemo(
    () =>
      evaluateMilestones({
        books,
        readingSessions,
        readingDays,
        annualGoal,
        claimedMilestones,
      }),
    [annualGoal, books, claimedMilestones, readingDays, readingSessions],
  );

  const totalMilestones = READING_MILESTONES.length + 1; // +1 for Marco 1 (onboarding frame)
  const completedMilestones = claimed.length + (onboardingFrameUnlocked ? 1 : 0);
  const hasPending = pending.length > 0;
  const highlight = hasPending || creditBalance.total > 0;

  const subtitle = hasPending
    ? pending.length === 1
      ? '1 marco pronto para escolher'
      : `${pending.length} marcos prontos para escolher`
    : creditBalance.total > 0
      ? `${creditBalance.total} ${creditBalance.total === 1 ? 'escolha livre' : 'escolhas livres'} · ${completedMilestones} de ${totalMilestones} marcos`
      : `${completedMilestones} de ${totalMilestones} marcos · ${unlockedCount} ${unlockedCount === 1 ? 'conjunto' : 'conjuntos'}`;

  const ink = palette?.ink ?? (isNight ? darkTheme.text : colors.ink);
  const muted = palette?.muted ?? (isNight ? darkTheme.textMuted : colors.muted);
  const accent = palette?.accent ?? (isNight ? darkTheme.selectionText : colors.sageDark);
  const surface = palette?.surface ?? (isNight ? darkTheme.surface : colors.paper);
  const border = reading.border;
  const dotColor = palette?.accent ?? (isNight ? darkTheme.accent : colors.terracotta);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir Marcos e mimos. ${subtitle}`}
      onPress={() => router.push('/sticker-rewards')}
      style={({ pressed }) => [
        styles.profileCard,
        { backgroundColor: surface },
        tactileReliefStyle(isNight, { borderColor: border, compact: true }),
        pressed && styles.pressed,
      ]}
    >
      <TactileTopSheen isNight={isNight} subtle />
      <View style={styles.profileCopy}>
        <View style={styles.profileTitleRow}>
          <Text style={[styles.profileTitle, { color: ink }]}>Marcos e mimos</Text>
          {hasPending ? (
            <View style={[styles.pendingDot, { backgroundColor: dotColor }]} />
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          style={[
            styles.profileSubtitle,
            { color: highlight ? accent : muted },
            highlight && styles.profileSubtitleHighlight,
          ]}
        >
          {subtitle}
        </Text>
      </View>
      <View style={styles.profilePreviewRow}>
        <Image
          source={DECOR_PREVIEWS['study-ink-quill']}
          contentFit="contain"
          style={styles.profileDecorThumb}
          accessible={false}
        />
        <StickerRow
          ids={[
            'jardim-lunar/crescent-moon',
            'mare-mitologica/wave-spiral',
          ]}
          size={30}
          gap={3}
        />
      </View>
      <Ionicons name="chevron-forward" size={18} color={muted} accessible={false} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  scrapbookWrap: {
    shadowColor: '#2B1F17',
    shadowOpacity: 0.16,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  onboardingCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  onboardingMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingLeft: 14,
    paddingRight: 38,
  },
  onboardingArt: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  onboardingCopy: { flex: 1, gap: 3 },
  onboardingTitle: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  onboardingDesc: { fontSize: 13, lineHeight: 18 },
  onboardingClose: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: { gap: 18, paddingBottom: 12 },
  sheetFooter: { gap: 8, paddingTop: 10 },
  clearButton: { alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 10 },
  clearText: { fontSize: 13, fontWeight: '600' },
  unlockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  unlockBannerText: { flex: 1, fontSize: 13, fontWeight: '600' },
  packSection: { gap: 10 },
  packTitle: { fontFamily: typography.editorial, fontSize: 18, lineHeight: 24 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  stickerTile: {
    width: '23%',
    aspectRatio: 1,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  stickerImage: { width: '88%', height: '88%' },
  checkBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  moreText: { flex: 1, fontSize: 14, fontWeight: '600' },
  pickerContainer: { gap: 10 },
  inlinePanel: { gap: 10, paddingTop: 4 },
  inlinePanelBare: { paddingHorizontal: 14, paddingBottom: 14 },
  compactTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  compactTriggerBare: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  triggerThumb: {
    width: 36,
    height: 36,
    borderRadius: radii.small,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  triggerThumbBare: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  triggerThumbImage: { width: 28, height: 28 },
  triggerCopy: { flex: 1, gap: 2 },
  triggerLabel: { fontSize: 14, fontWeight: '600' },
  triggerSub: { fontSize: 12 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 18,
  },
  profileCopy: { flex: 1, gap: 2 },
  profileTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  profileTitle: { fontSize: 16, fontWeight: '600' },
  pendingDot: { width: 7, height: 7, borderRadius: 3.5 },
  profileSubtitle: { fontSize: 13 },
  profileSubtitleHighlight: { fontWeight: '600' },
  profilePreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  profileDecorThumb: { width: 32, height: 32 },
  pressed: { opacity: 0.75 },
});
