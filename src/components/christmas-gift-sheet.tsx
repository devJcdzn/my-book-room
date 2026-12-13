import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useHasActiveAppDialog } from './app-dialog';
import { useRoomEditor } from '@/src/store/room-editor-store';
import { resolveAmbience } from '@/src/types/ambience';
import { Image } from 'expo-image';
import { router, usePathname } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useAuth } from '@/src/providers/auth-provider';
import { claimChristmasGift } from '@/src/services/christmas-gift';
import { useLibraryStore } from '@/src/store/library-store';
import { CHRISTMAS_STICKERS, christmasInvitationKey, hasChristmasGift, shouldOfferChristmasGift } from '@/src/utils/christmas-rewards';
import { colors, controls, darkTheme } from '@/src/theme';
import { LibrarySheet } from './library-sheet';
import { PrimaryButton } from './primary-button';
import { StickerRow } from './sticker-picker';
import { DECOR_PREVIEWS } from './room/room-decor-assets';
import { ShelfProp } from './books/shelf-props';

export function ChristmasGiftSheet({ visible, night, onClose, invitation = false }: { visible: boolean; night: boolean; onClose: () => void; invitation?: boolean }) {
  const auth = useAuth();
  const claimed = useLibraryStore(state => hasChristmasGift(state.stickerRedemptions));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const loginAfterDismiss = useRef(false);
  const { height, width } = useWindowDimensions();
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  return <LibrarySheet visible={visible} title="Natal no seu cantinho" description="8 stickers · 3 objetos para a sala · 3 mimos para a biblioteca"
    height={Math.min(height * .85, 720)} backgroundColor={night ? darkTheme.surface : colors.paper} textColor={ink} mutedColor={muted}
    onClose={() => { if (!busy) onClose(); }} onDismiss={() => {
      setError(undefined);
      if (loginAfterDismiss.current) { loginAfterDismiss.current = false; router.push('/account'); }
    }}
    footer={<View><PrimaryButton isNight={night} disabled={busy || auth.isAuthenticating || auth.isLoading}
      label={busy ? 'Resgatando…' : claimed ? 'Continuar decorando' : auth.user ? 'Resgatar presente gratuito' : 'Entrar para resgatar'}
      onPress={async () => {
        if (claimed) { onClose(); return; }
        if (!auth.user) { loginAfterDismiss.current = true; onClose(); return; }
        setBusy(true); setError(undefined);
        try { await claimChristmasGift(auth.user.id); }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível resgatar. Tente novamente.'); }
        finally { setBusy(false); }
      }} />{invitation && !claimed ? <Pressable accessibilityRole="button" onPress={() => { if (!busy) onClose(); }} disabled={busy}
        style={({ pressed }) => [styles.share, pressed && controls.buttonPressed]}><Text style={[styles.body, { color: muted }]}>Agora não</Text></Pressable> : null}</View>}>
    <View style={styles.content}>
      <Text style={[styles.body, { color: ink }]}>{claimed
        ? 'Seu presente está disponível nos stickers, nos mimos da biblioteca e nos colecionáveis da sala.'
        : 'Um presente para acompanhar suas leituras. Resgate uma vez por conta e guarde para sempre, sem gastar créditos.'}</Text>
      <StickerRow ids={CHRISTMAS_STICKERS.map(sticker => sticker.id)} size={Math.min(84, Math.floor((width - 68) / 4))} gap={8} />
      <View style={styles.models}>{['christmas-reading-tree', 'christmas-wrapped-gift', 'christmas-snow-globe'].map(id =>
        <Image key={id} source={DECOR_PREVIEWS[id]} contentFit="contain" style={styles.model} />)}</View>
      <View style={styles.models}>{(['christmas-candy-cane', 'christmas-santa-hat', 'christmas-stocking'] as const).map(id =>
        <ShelfProp key={id} propId={id} size="preview" animated={false} />)}</View>
      {error ? <Text accessibilityRole="alert" style={[styles.body, { color: night ? darkTheme.danger : colors.danger }]}>{error}</Text> : null}
      {claimed ? <Pressable accessibilityRole="button" style={({ pressed }) => [styles.share, pressed && controls.buttonPressed]}
        onPress={async () => {
          try { await Share.share({ message: 'Meu cantinho de leitura ganhou um presente de Natal no Nookly 🎄 Conheça o app para organizar suas leituras, sua biblioteca e seu diário: https://www.nooklyapp.site' }); }
          catch { setError('Não foi possível abrir o compartilhamento. Seu presente continua disponível.'); }
        }}><Text style={[styles.body, { color: ink }]}>Compartilhar Nookly (opcional)</Text></Pressable>
        : <Text style={[styles.body, { color: muted }]}>Entre na sua conta e conecte-se à internet para o primeiro resgate. Depois, use os itens também offline.</Text>}
    </View>
  </LibrarySheet>;
}
const styles = StyleSheet.create({
  content: { gap: 16, paddingTop: 10 }, body: { fontSize: 14, lineHeight: 21 },
  models: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' }, model: { width: '30%', aspectRatio: 1 },
  share: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingVertical: 10 },
});

/** One invitation per local account; the gift itself remains synchronized by the server. */
export function ChristmasGiftLaunchDialog() {
  const auth = useAuth();
  const pathname = usePathname();
  const hasDialog = useHasActiveAppDialog();
  const editingRoom = useRoomEditor(state => Boolean(state.draft));
  const ready = useLibraryStore(state => state._hasHydrated);
  const onboarding = useLibraryStore(state => state.onboardingStatus);
  const pending = useLibraryStore(state => state.onboardingRewardPending || state.onboardingPaywallPending || Boolean(state.coverRewardBookId) || Boolean(state.completingBookId));
  const claimed = useLibraryStore(state => hasChristmasGift(state.stickerRedemptions));
  const ambience = useLibraryStore(state => state.ambienceMode);
  const key = christmasInvitationKey(auth.user?.id);
  const [checkedKey, setCheckedKey] = useState<string>();
  const [handled, setHandled] = useState(true);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(key).then(value => {
      if (!cancelled) { setVisible(false); setHandled(value === 'seen'); setCheckedKey(key); }
    }).catch(() => { if (!cancelled) { setVisible(false); setHandled(false); setCheckedKey(key); } });
    return () => { cancelled = true; };
  }, [key]);
  const eligible = shouldOfferChristmasGift({
    ready: ready && !auth.isLoading && !auth.isAuthenticating && !auth.hasConflict
      && checkedKey === key && !pending && !hasDialog && !editingRoom,
    handled, claimed, onboarding, pathname,
  });
  useEffect(() => {
    if (!eligible) return;
    const timer = setTimeout(() => setVisible(true), 650);
    return () => clearTimeout(timer);
  }, [eligible]);
  return <ChristmasGiftSheet visible={visible && checkedKey === key && !auth.isLoading} night={resolveAmbience(ambience) === 'night'} invitation onClose={() => {
    setVisible(false); setHandled(true);
    void AsyncStorage.setItem(key, 'seen').catch(() => undefined);
  }} />;
}
