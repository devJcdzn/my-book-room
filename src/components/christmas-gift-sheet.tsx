import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useAuth } from '@/src/providers/auth-provider';
import { claimChristmasGift } from '@/src/services/christmas-gift';
import { useLibraryStore } from '@/src/store/library-store';
import { useRoomEditor } from '@/src/store/room-editor-store';
import { controls } from '@/src/theme';
import {
  CHRISTMAS_STICKERS,
  christmasInvitationKey,
  hasChristmasGift,
  shouldOfferChristmasGift,
} from '@/src/utils/christmas-rewards';
import { useHasActiveAppDialog } from './app-dialog';
import { ShelfProp } from './books/shelf-props';
import { DialogInlineError } from './celebrations/event-dialog-chrome';
import { LibrarySheet } from './library-sheet';
import { PrimaryButton } from './primary-button';
import { DECOR_PREVIEWS } from './room/room-decor-assets';
import { StickerRow } from './sticker-picker';
import { TactileCard, tactileReliefStyle } from './tactile-card';

export function ChristmasGiftSheet({
  visible,
  night,
  onClose,
  invitation = false,
}: {
  visible: boolean;
  night: boolean;
  onClose: () => void;
  invitation?: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const auth = useAuth();
  const claimed = useLibraryStore((state) => hasChristmasGift(state.stickerRedemptions));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const loginAfterDismiss = useRef(false);
  const { height, width } = useWindowDimensions();

  const sheetBg = night ? darkTheme.bg : colors.cream;
  const cardBg = night ? darkTheme.surface : colors.paper;
  const softFill = night ? darkTheme.surfaceElevated : colors.softFill;
  const border = night ? darkTheme.border : colors.line;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const badgeBg = night ? darkTheme.selection : colors.sageSoft;

  return (
    <LibrarySheet
      visible={visible}
      title="Natal no seu cantinho"
      description="8 stickers · 3 objetos para a sala · 3 mimos para a biblioteca"
      height={Math.min(height * 0.86, 740)}
      backgroundColor={sheetBg}
      textColor={ink}
      mutedColor={muted}
      onClose={() => {
        if (!busy) onClose();
      }}
      onDismiss={() => {
        setError(undefined);
        if (loginAfterDismiss.current) {
          loginAfterDismiss.current = false;
          router.push('/account');
        }
      }}
      footer={
        <View style={styles.footer}>
          <PrimaryButton
            isNight={night}
            loading={busy}
            disabled={busy || auth.isAuthenticating || auth.isLoading}
            label={
              busy
                ? 'Resgatando…'
                : claimed
                  ? 'Continuar decorando'
                  : auth.user
                    ? 'Resgatar presente gratuito'
                    : 'Entrar para resgatar'
            }
            onPress={async () => {
              if (claimed) {
                onClose();
                return;
              }
              if (!auth.user) {
                loginAfterDismiss.current = true;
                onClose();
                return;
              }
              setBusy(true);
              setError(undefined);
              try {
                await claimChristmasGift(auth.user.id);
                if (Platform.OS === 'ios') {
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                }
              } catch (cause) {
                setError(
                  cause instanceof Error
                    ? cause.message
                    : 'Não foi possível resgatar. Tente novamente.',
                );
              } finally {
                setBusy(false);
              }
            }}
          />
          {invitation && !claimed ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (!busy) onClose();
              }}
              disabled={busy}
              style={({ pressed }) => [styles.laterBtn, pressed && controls.buttonPressed]}
            >
              <Text style={[styles.laterText, { color: muted }]}>Agora não</Text>
            </Pressable>
          ) : null}
        </View>
      }
    >
      <View style={styles.content}>
        {claimed ? (
          <TactileCard
            compact
            isNight={night}
            radius={18}
            backgroundColor={badgeBg}
            borderColor={border}
            style={styles.claimedBanner}
          >
            <View
              style={[
                styles.claimedBadge,
                { backgroundColor: cardBg },
                tactileReliefStyle(night, { borderColor: border, compact: true }),
              ]}
            >
              <Ionicons name="checkmark-circle" size={18} color={accent} accessible={false} />
            </View>
            <Text style={[styles.claimedCopy, { color: ink }]}>
              Seu presente está disponível nos stickers, nos mimos da biblioteca e nos colecionáveis da sala.
            </Text>
          </TactileCard>
        ) : (
          <Text style={[styles.body, { color: ink }]}>
            Um presente para acompanhar suas leituras. Resgate uma vez por conta e guarde para sempre, sem gastar créditos.
          </Text>
        )}

        <TactileCard
          compact
          isNight={night}
          radius={18}
          backgroundColor={cardBg}
          borderColor={border}
          style={styles.tray}
        >
          <Text style={[styles.trayTitle, { color: muted }]}>8 STICKERS PARA O DIÁRIO</Text>
          <StickerRow
            ids={CHRISTMAS_STICKERS.map((sticker) => sticker.id)}
            size={Math.min(76, Math.floor((width - 104) / 4))}
            gap={8}
          />
        </TactileCard>

        <TactileCard
          compact
          isNight={night}
          radius={18}
          backgroundColor={cardBg}
          borderColor={border}
          style={styles.tray}
        >
          <Text style={[styles.trayTitle, { color: muted }]}>3 PEÇAS 3D PARA A SALA</Text>
          <View style={styles.models}>
            {(['christmas-reading-tree', 'christmas-wrapped-gift', 'christmas-snow-globe'] as const).map(
              (id) => (
                <View key={id} style={[styles.pedestal, { backgroundColor: softFill }]}>
                  <Image source={DECOR_PREVIEWS[id]} contentFit="contain" style={styles.model} />
                </View>
              ),
            )}
          </View>
        </TactileCard>

        <TactileCard
          compact
          isNight={night}
          radius={18}
          backgroundColor={cardBg}
          borderColor={border}
          style={styles.tray}
        >
          <Text style={[styles.trayTitle, { color: muted }]}>3 MIMOS PARA A ESTANTE</Text>
          <View style={styles.models}>
            {(['christmas-candy-cane', 'christmas-santa-hat', 'christmas-stocking'] as const).map(
              (id) => (
                <View key={id} style={[styles.pedestal, { backgroundColor: softFill }]}>
                  <ShelfProp propId={id} size="preview" animated={false} />
                </View>
              ),
            )}
          </View>
        </TactileCard>

        {error ? <DialogInlineError message={error} isNight={night} /> : null}

        {claimed ? (
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.share, pressed && controls.buttonPressed]}
            onPress={async () => {
              try {
                await Share.share({
                  message:
                    'Meu cantinho de leitura ganhou um presente de Natal no Nookly 🎄 Conheça o app para organizar suas leituras, sua biblioteca e seu diário: https://www.nooklyapp.site',
                });
              } catch {
                setError(
                  'Não foi possível abrir o compartilhamento. Seu presente continua disponível.',
                );
              }
            }}
          >
            <Ionicons name="share-outline" size={16} color={ink} accessible={false} />
            <Text style={[styles.shareText, { color: ink }]}>Compartilhar Nookly (opcional)</Text>
          </Pressable>
        ) : (
          <Text style={[styles.note, { color: muted }]}>
            Entre na sua conta e conecte-se à internet para o primeiro resgate. Depois, use os itens também offline.
          </Text>
        )}
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingTop: 6, paddingBottom: 12 },
  footer: { gap: 6 },
  body: { fontSize: 14, lineHeight: 21 },
  claimedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  claimedBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimedCopy: { flex: 1, fontSize: 13.5, lineHeight: 19, fontWeight: '500' },
  tray: { padding: 14, gap: 12 },
  trayTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9 },
  models: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  pedestal: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  model: { width: '90%', height: '90%' },
  share: {
    minHeight: 44,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  shareText: { fontSize: 14, fontWeight: '600' },
  laterBtn: { minHeight: 42, justifyContent: 'center', alignItems: 'center' },
  laterText: { fontSize: 14.5, fontWeight: '500' },
  note: { fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 6 },
});

/** One invitation per local account; the gift itself remains synchronized by the server. */
export function ChristmasGiftLaunchDialog() {
  const auth = useAuth();
  const pathname = usePathname();
  const hasDialog = useHasActiveAppDialog();
  const editingRoom = useRoomEditor((state) => Boolean(state.draft));
  const ready = useLibraryStore((state) => state._hasHydrated);
  const onboarding = useLibraryStore((state) => state.onboardingStatus);
  const pending = useLibraryStore(
    (state) =>
      state.onboardingRewardPending ||
      state.onboardingPaywallPending ||
      Boolean(state.coverRewardBookId) ||
      Boolean(state.completingBookId),
  );
  const claimed = useLibraryStore((state) => hasChristmasGift(state.stickerRedemptions));
  const { isNight } = useAppTheme();
  const key = christmasInvitationKey(auth.user?.id);
  const [checkedKey, setCheckedKey] = useState<string>();
  const [handled, setHandled] = useState(true);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(key)
      .then((value) => {
        if (!cancelled) {
          setVisible(false);
          setHandled(value === 'seen');
          setCheckedKey(key);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVisible(false);
          setHandled(false);
          setCheckedKey(key);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const eligible = shouldOfferChristmasGift({
    ready:
      ready &&
      !auth.isLoading &&
      !auth.isAuthenticating &&
      !auth.hasConflict &&
      checkedKey === key &&
      !pending &&
      !hasDialog &&
      !editingRoom,
    handled,
    claimed,
    onboarding,
    pathname,
  });

  useEffect(() => {
    if (!eligible) return;
    const timer = setTimeout(() => setVisible(true), 650);
    return () => clearTimeout(timer);
  }, [eligible]);

  return (
    <ChristmasGiftSheet
      visible={visible && checkedKey === key && !auth.isLoading}
      night={isNight}
      invitation
      onClose={() => {
        setVisible(false);
        setHandled(true);
        void AsyncStorage.setItem(key, 'seen').catch(() => undefined);
      }}
    />
  );
}
