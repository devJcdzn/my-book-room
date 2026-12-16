import { reportSync } from '@/src/services/sync-diagnostics';
import { useAppTheme } from '@/src/app-theme';
import { type ReactNode, useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/src/providers/auth-provider';
import { connectCommunity, setProfileVisibility, syncCommunity, useCommunity, flush } from '@/src/services/community';
import { PrimaryButton } from './primary-button';
import { showAlert } from './app-dialog';

export function CommunityLifecycle() {
  const { user, syncStatus, lastSyncedAt, hasConflict } = useAuth();
  const id = user?.id;
  useEffect(() => {
    useCommunity.setState({ account: id, profile: undefined, failed: false, pending: false, ready: false });
    if (!id) return;
    void connectCommunity(id);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void connectCommunity(id);
    });
    const retry = setInterval(() => {
      const { failed, pending } = useCommunity.getState();
      if (failed) void connectCommunity(id);
      else if (pending) void flush(id);
    }, 30000);
    return () => {
      sub.remove();
      clearInterval(retry);
    };
  }, [id]);
  const period = useCommunity((s) => s.profile?.period);
  useEffect(() => {
    if (!id) return;
    if (hasConflict) {
      useCommunity.setState({ ready: false });
      return;
    }
    if (syncStatus !== 'synced') return;
    useCommunity.setState({ ready: true });
    if (!period) return;
    const timer = setTimeout(() => void syncCommunity().then(
      () => reportSync(id, 'community', 'ok'),
      () => {
        reportSync(id, 'community', 'publish');
        useCommunity.setState({ failed: true });
      },
    ), 600);
    return () => clearTimeout(timer);
  }, [period, id, lastSyncedAt, syncStatus, hasConflict]);
  return null;
}

export function chooseProfile(visible: boolean, after?: () => void) {
  const account = useCommunity.getState().account;
  const save = () =>
    void setProfileVisibility(visible, account)
      .then(() => after?.())
      .catch(() =>
        showAlert('Alteração não salva', 'Confira sua conexão e tente novamente.'),
      );
  if (!visible && !useCommunity.getState().profile?.visible) return save();
  showAlert(
    visible ? 'Tornar seu perfil público?' : 'Tornar seu perfil privado?',
    visible
      ? 'Seu perfil ficará público e você poderá compartilhar suas leituras. O cantinho e o total de páginas lidas aparecerão após a sincronização.'
      : 'Suas próximas leituras ficarão privadas, o link deixará de funcionar e suas publicações sairão do feed. Seus seguidores serão preservados. Foto, nome, @ e bio continuarão na busca.',
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: visible ? 'Tornar público' : 'Tornar privado', onPress: save },
    ],
  );
}

export function CommunityAccess({ night, children }: { night: boolean; children?: ReactNode }) {
  const { colors, darkTheme } = useAppTheme();
  const { user } = useAuth();
  const { profile, failed } = useCommunity();
  const [retrying, setRetrying] = useState(false);
  const [slow, setSlow] = useState(false);
  const id = user?.id;
  useEffect(() => {
    if (!id || profile?.id === id) return;
    const timer = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(timer);
  }, [id, profile?.id]);
  const color = night ? darkTheme.text : colors.ink;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  if (!user)
    return (
      <Text onPress={() => router.push('/account')} style={{ color: accent, paddingVertical: 12 }}>
        Entrar para participar da comunidade
      </Text>
    );
  if (profile?.id !== user.id) {
    return (
      <View style={{ gap: 12 }}>
        <Text accessibilityLiveRegion="polite" style={{ color }}>
          {failed ? 'Não foi possível carregar o perfil da comunidade.' : 'Carregando perfil da comunidade…'}
        </Text>
        {(failed || slow) && (
          <PrimaryButton isNight={night} label="Tentar novamente" loading={retrying} disabled={retrying}
            onPress={() => {
              setRetrying(true);
              void connectCommunity(user.id).finally(() => setRetrying(false));
            }} />
        )}
      </View>
    );
  }
  if (profile.chosen) return children ?? null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color, fontWeight: '600' }}>Como você quer participar?</Text>
      <Text style={{ color }}>
        No perfil público, você escolhe quais leituras compartilhar. Seu cantinho e o total de páginas lidas aparecem após a sincronização. No privado ou enquanto você não escolher, a busca mostra apenas foto, nome, @ e bio.
      </Text>
      <View style={{ flexDirection: 'row', gap: 20 }}>
        {[false, true].map((value) => (
          <Pressable
            key={String(value)}
            accessibilityRole="button"
            onPress={() => chooseProfile(value)}
            style={{ paddingVertical: 12 }}
          >
            <Text style={{ color: accent, fontWeight: '700' }}>
              {profile.chosen && profile.visible === value ? '✓ ' : ''}
              {value ? 'Público' : 'Privado'}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
