import { syncCommunity, useCommunity } from '@/src/services/community';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Clipboard,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { showAlert } from '@/src/components/app-dialog';
import { PrimaryButton } from '@/src/components/primary-button';
import { useAuth } from '@/src/providers/auth-provider';
import {
  fetchMySharedRoom,
  getSharedRoomUrl,
  type PublishedSharedRoomMeta,
} from '@/src/services/shared-room-hub';
import { isSupabaseConfigured, supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, radii, typography } from '@/src/theme';

export type ShareRoomLinkPalette = {
  isDark: boolean;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  danger: string;
};

export function defaultLinkPalette(isNight: boolean): ShareRoomLinkPalette {
  return isNight
    ? {
        isDark: true,
        surface: darkTheme.surfaceElevated,
        surfaceElevated: darkTheme.bg,
        border: darkTheme.border,
        text: darkTheme.text,
        muted: darkTheme.textMuted,
        accent: darkTheme.accent,
        onAccent: darkTheme.actionText,
        accentSoft: darkTheme.selection,
        danger: darkTheme.danger,
      }
    : {
        isDark: false,
        surface: colors.cream,
        surfaceElevated: colors.paper,
        border: colors.line,
        text: colors.ink,
        muted: colors.muted,
        accent: colors.terracotta,
        onAccent: colors.white,
        accentSoft: colors.sageSoft,
        danger: colors.danger,
      };
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'agora pouco';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function useSharedRoomLinkController(active: boolean, onClose: () => void) {
  const { user, username } = useAuth();
  const favoritesOnly = useCommunity(s => s.profile?.library_selection === 'favorites');
  const bookCount = useLibraryStore(state => favoritesOnly ? state.books.filter(book => book.isFavorite).length : state.books.length);
  const readerName = useLibraryStore((state) => state.profile.name);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<'publish' | 'unpublish' | null>(null);
  const [published, setPublished] = useState<PublishedSharedRoomMeta | null>(null);
  const savedVisibility = useCommunity(s => s.profile?.library_visible ?? true);
  const [libraryChoice, setLibraryChoice] = useState<boolean>();
  const libraryVisible = libraryChoice ?? savedVisibility;
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadStatus = useCallback(async () => {
    if (!supabase || !user) {
      setPublished(null);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const existing = await fetchMySharedRoom(supabase);
      setPublished(existing);
      setLibraryChoice(undefined);
    } catch {
      setErrorMessage('Não foi possível verificar o status do seu link agora.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!active) return;
    const task = requestAnimationFrame(() => {
      setStatusNotice(null);
      setCopied(false);
      void loadStatus();
    });
    return () => cancelAnimationFrame(task);
  }, [active, loadStatus]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const effectiveHandle = published?.handle || username || '';
  const shareUrl = effectiveHandle ? getSharedRoomUrl(effectiveHandle) : '';
  const settingsChanged = Boolean(
    published && savedVisibility !== libraryVisible,
  );

  const publish = useCallback(async () => {
    if (!supabase || !user || busy) return;
    setBusy('publish');
    setErrorMessage(null);
    setStatusNotice(null);
    try {
      const wasPublished = Boolean(published);
      await syncCommunity({ visible: true, library_visible: libraryVisible });
      const saved = await fetchMySharedRoom(supabase);
      if (!saved) throw Error('unavailable');
      setPublished(saved);
      setLibraryChoice(undefined);
      setStatusNotice(
        wasPublished
          ? 'Cantinho atualizado online.'
          : 'Link 3D publicado e pronto para compartilhar.',
      );
      if (Platform.OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      setErrorMessage('Não foi possível publicar seu cantinho agora. Verifique sua conexão.');
    } finally {
      setBusy(null);
    }
  }, [busy, libraryVisible, published, user]);

  const copyLink = useCallback(() => {
    if (!shareUrl) return;
    Clipboard.setString(shareUrl);
    if (Platform.OS === 'ios') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    setCopied(true);
  }, [shareUrl]);

  const shareLink = useCallback(async () => {
    if (!shareUrl) return;
    const displayName = readerName.trim() || 'meu cantinho';
    const message = `Visite meu cantinho no Nookly: ${shareUrl}`;
    try {
      await Share.share(
        Platform.OS === 'ios'
          ? { url: shareUrl, message, title: `Quarto de ${displayName} · Nookly` }
          : { message, title: `Quarto de ${displayName} · Nookly` },
        { dialogTitle: 'Compartilhar link do cantinho 3D' },
      );
    } catch {
      setErrorMessage('Não foi possível abrir o compartilhamento do sistema.');
    }
  }, [readerName, shareUrl]);

  const confirmUnpublish = useCallback(() => {
    if (!supabase || !user || busy) return;
    showAlert(
      'Tornar perfil privado?',
      'O link será desativado. Suas publicações sairão do feed e não voltarão quando reativar o perfil.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Retirar do ar',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              if (!supabase) return;
              setBusy('unpublish');
              setErrorMessage(null);
              setStatusNotice(null);
              try {
                await syncCommunity({ visible: false });
                setPublished(null);
                setStatusNotice('Seu link foi retirado do ar.');
              } catch {
                setErrorMessage('Não foi possível retirar o link agora. Tente novamente.');
              } finally {
                setBusy(null);
              }
            })();
          },
        },
      ],
      { cancelable: true },
    );
  }, [busy, user]);

  const goToAccount = useCallback(() => {
    onClose();
    router.push('/account');
  }, [onClose]);

  return {
    isConfigured: isSupabaseConfigured,
    isSignedIn: Boolean(user),
    bookCount,
    loading,
    busy,
    published,
    libraryVisible,
    setLibraryChoice,
    errorMessage,
    statusNotice,
    copied,
    effectiveHandle,
    shareUrl,
    settingsChanged,
    loadStatus,
    publish,
    copyLink,
    shareLink,
    confirmUnpublish,
    goToAccount,
  };
}

export type SharedRoomLinkController = ReturnType<typeof useSharedRoomLinkController>;

export function ShareRoomLinkBody({
  controller,
  palette,
}: {
  controller: SharedRoomLinkController;
  palette: ShareRoomLinkPalette;
}) {
  const {
    isConfigured,
    isSignedIn,
    bookCount,
    loading,
    busy,
    published,
    libraryVisible,
    setLibraryChoice,
    statusNotice,
    copied,
    effectiveHandle,
    shareUrl,
    copyLink,
    confirmUnpublish,
  } = controller;

  const previewHostLabel = useMemo(() => {
    if (shareUrl) return shareUrl.replace(/^https?:\/\//, '');
    return 'hub.nooklyapp.site/@seu_usuario';
  }, [shareUrl]);

  if (!isConfigured) {
    return (
      <View style={styles.stateWrap}>
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Ionicons name="cloud-offline-outline" size={26} color={palette.muted} />
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Compartilhamento online indisponível
          </Text>
          <Text style={[styles.cardCopy, { color: palette.muted }]}>
            Este build não está conectado ao serviço online do Nookly. Você ainda pode compartilhar seu cantinho como imagem.
          </Text>
        </View>
      </View>
    );
  }

  if (!isSignedIn) {
    return (
      <View style={styles.stateWrap}>
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={[styles.iconBadge, { backgroundColor: palette.accentSoft }]}>
            <Ionicons name="globe-outline" size={22} color={palette.text} />
          </View>
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Compartilhe sua sala 3D e estante por link
          </Text>
          <Text style={[styles.cardCopy, { color: palette.muted }]}>
            Entre na sua conta Nookly para gerar um link fixo com seu @usuário. Qualquer pessoa poderá girar sua sala em 3D e ver seus livros no navegador, sem instalar o app.
          </Text>
          <View style={[styles.privacyNote, { backgroundColor: palette.surfaceElevated, borderColor: palette.border }]}>
            <Ionicons name="shield-checkmark-outline" size={16} color={palette.muted} />
            <Text style={[styles.privacyNoteText, { color: palette.muted }]}>
              Suas notas, diário de leitura e fotos pessoais nunca entram no link público.
            </Text>
          </View>
        </View>
      </View>
    );
  }

  if (loading && !published) {
    return (
      <View style={styles.stateWrap}>
        <View style={[styles.loadingCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <ActivityIndicator size="small" color={palette.accent} />
          <Text style={[styles.cardCopy, { color: palette.muted }]}>
            Verificando seu link público...
          </Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.linkCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusPill,
              { backgroundColor: published ? palette.accentSoft : palette.surfaceElevated },
            ]}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: published ? colors.sage : palette.muted },
              ]}
            />
            <Text style={[styles.statusText, { color: palette.text }]}>
              {published
                ? 'No ar · Listado no Hub'
                : 'Ainda não publicado'}
            </Text>
          </View>

          {published ? (
            <Text style={[styles.updatedText, { color: palette.muted }]}>
              {formatUpdatedAt(published.updatedAt)}
            </Text>
          ) : null}
        </View>

        <View
          style={[
            styles.urlBox,
            { backgroundColor: palette.surfaceElevated, borderColor: palette.border },
          ]}
        >
          <Ionicons name="link-outline" size={16} color={palette.muted} />
          <Text
            numberOfLines={1}
            ellipsizeMode="middle"
            style={[styles.urlText, { color: palette.text }]}
          >
            {previewHostLabel}
          </Text>
          {published && effectiveHandle ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Copiar link do cantinho"
              disabled={busy !== null}
              onPress={copyLink}
              style={({ pressed }) => [
                styles.copyChip,
                { backgroundColor: palette.surface, borderColor: palette.border },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={14}
                color={copied ? colors.sageDark : palette.text}
              />
              <Text style={[styles.copyChipText, { color: copied ? colors.sageDark : palette.text }]}>
                {copied ? 'Copiado' : 'Copiar'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={[styles.summaryMeta, { color: palette.muted }]}>
          Seu perfil será público e seu cantinho aparecerá no Hub. Qualquer pessoa com o link poderá visitar a sala 3D. {libraryVisible ? `${bookCount} ${bookCount === 1 ? 'livro na estante' : 'livros na estante'}.` : 'Biblioteca oculta.'} Notas e diário permanecem privados.
        </Text>

        {statusNotice ? (
          <Text style={[styles.noticeText, { color: palette.isDark ? darkTheme.selectionText : colors.sageDark }]}>
            {statusNotice}
          </Text>
        ) : null}
      </View>

      <View style={[styles.optionsCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.optionRow}>
          <View style={styles.optionCopy}>
            <Text style={[styles.optionTitle, { color: palette.text }]}>
              Mostrar biblioteca
            </Text>
            <Text style={[styles.optionDesc, { color: palette.muted }]}>
              Mostra os livros no perfil, no cantinho e no Hub. O total de páginas lidas continua público.
            </Text>
          </View>
          <Switch
            value={libraryVisible}
            disabled={busy !== null}
            onValueChange={(value) => {
              if (Platform.OS === 'ios') void Haptics.selectionAsync();
              setLibraryChoice(value);
            }}
            trackColor={{ false: palette.border, true: palette.accent }}
            thumbColor={colors.white}
          />
        </View>
      </View>

      {published ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy !== null}
          onPress={confirmUnpublish}
          style={({ pressed }) => [styles.unpublishAction, pressed && styles.pressed]}
        >
          <Ionicons name="eye-off-outline" size={15} color={palette.danger} />
          <Text style={[styles.unpublishText, { color: palette.danger }]}>
            {busy === 'unpublish' ? 'Retirando do ar...' : 'Tornar perfil privado'}
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

export function ShareRoomLinkFooter({
  controller,
  palette,
}: {
  controller: SharedRoomLinkController;
  palette: ShareRoomLinkPalette;
}) {
  const {
    isConfigured,
    isSignedIn,
    loading,
    busy,
    published,
    errorMessage,
    settingsChanged,
    publish,
    shareLink,
    goToAccount,
  } = controller;

  if (!isConfigured) {
    return null;
  }

  if (!isSignedIn) {
    return (
      <View style={styles.footerStack}>
        <PrimaryButton
          label="Entrar na conta"
          isNight={palette.isDark}
          backgroundColor={palette.accent}
          textColor={palette.onAccent}
          onPress={goToAccount}
        />
      </View>
    );
  }

  return (
    <View style={styles.footerStack}>
      {errorMessage ? (
        <Text accessibilityRole="alert" style={[styles.errorText, { color: palette.danger }]}>
          {errorMessage}
        </Text>
      ) : null}

      {published ? (
        <>
          <PrimaryButton
            label={
              settingsChanged
                ? 'Salvar e atualizar link'
                : 'Compartilhar link 3D'
            }
            isNight={palette.isDark}
            backgroundColor={palette.accent}
            textColor={palette.onAccent}
            loading={busy === 'publish'}
            disabled={loading || busy !== null}
            onPress={() => {
              if (settingsChanged) {
                void publish();
              } else {
                void shareLink();
              }
            }}
          />
          {!settingsChanged ? (
            <Pressable
              accessibilityRole="button"
              disabled={loading || busy !== null}
              onPress={() => void publish()}
              style={({ pressed }) => [styles.secondaryInline, pressed && styles.pressed]}
            >
              <Ionicons name="refresh-outline" size={15} color={palette.muted} />
              <Text style={[styles.secondaryInlineText, { color: palette.muted }]}>
                {busy === 'publish' ? 'Atualizando cantinho...' : 'Atualizar cantinho com mudanças recentes'}
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : (
        <PrimaryButton
          label={errorMessage ? 'Tentar novamente' : 'Tornar perfil público e gerar link'}
          isNight={palette.isDark}
          backgroundColor={palette.accent}
          textColor={palette.onAccent}
          loading={busy === 'publish'}
          disabled={loading || busy !== null}
          onPress={() => void publish()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    gap: 12,
    paddingBottom: 12,
  },
  stateWrap: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
  },
  card: {
    borderRadius: radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 10,
    alignItems: 'flex-start',
  },
  loadingCard: {
    borderRadius: radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 32,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 25,
  },
  cardCopy: {
    fontSize: 14,
    lineHeight: 20,
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: radii.small,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
    width: '100%',
  },
  privacyNoteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  linkCard: {
    borderRadius: radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  updatedText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  urlBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 8,
    minHeight: 46,
    borderRadius: radii.small,
    borderWidth: StyleSheet.hairlineWidth,
  },
  urlText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  copyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minWidth: 84,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  copyChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryMeta: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  noticeText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  optionsCard: {
    borderRadius: radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  optionCopy: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  optionDesc: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  unpublishAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  unpublishText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerStack: {
    gap: 8,
    width: '100%',
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  secondaryInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  secondaryInlineText: {
    fontSize: 13,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.72,
  },
});
