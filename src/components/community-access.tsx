import { useAppTheme } from '@/src/app-theme';
import { useEffect } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/src/providers/auth-provider';
import { connectCommunity, syncCommunity, useCommunity, flush } from '@/src/services/community';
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
  const chosen = useCommunity((s) => s.profile?.chosen);
  useEffect(() => {
    if (!id) return;
    if (hasConflict) {
      useCommunity.setState({ ready: false });
      return;
    }
    if (syncStatus !== 'synced') return;
    useCommunity.setState({ ready: true });
    if (chosen === undefined) return;
    const timer = setTimeout(() => void syncCommunity().catch(() => useCommunity.setState({ failed: true })), 600);
    return () => clearTimeout(timer);
  }, [chosen, id, lastSyncedAt, syncStatus, hasConflict]);
  return null;
}

export function chooseProfile(visible: boolean, after?: () => void) {
  const save = () =>
    void syncCommunity({ visible })
      .then(() => after?.())
      .catch(() =>
        showAlert('Alteração não salva', 'Conecte-se à internet e aguarde a sincronização da biblioteca.'),
      );
  if (!visible && !useCommunity.getState().profile?.visible) return save();
  showAlert(
    visible ? 'Tornar seu perfil público?' : 'Tornar seu perfil privado?',
    visible
      ? 'Suas atividades de leitura (inícios, sessões, conclusões e resenhas), o total de páginas lidas e seu cantinho ficarão visíveis na comunidade.'
      : 'Suas próximas leituras ficarão privadas, o link deixará de funcionar e suas publicações sairão do feed. Seus seguidores serão preservados. Foto, nome, @ e bio continuarão na busca.',
    [
      { text: 'Cancelar', style: 'cancel' },
      { text: visible ? 'Tornar público' : 'Tornar privado', onPress: save },
    ],
  );
}

export function CommunityAccess({ night }: { night: boolean }) {
  const { colors, darkTheme } = useAppTheme();
  const { user } = useAuth();
  const { profile, failed, ready } = useCommunity();
  const color = night ? darkTheme.text : colors.ink;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  if (!user)
    return (
      <Text onPress={() => router.push('/account')} style={{ color: accent, paddingVertical: 12 }}>
        Entrar para participar da comunidade
      </Text>
    );
  if (!profile || !ready)
    return (
      <Text onPress={() => void connectCommunity(user.id)} style={{ color }}>
        {failed ? 'Comunidade indisponível. Tentar novamente' : 'Aguardando sincronização da conta…'}
      </Text>
    );
  if (profile.chosen) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color, fontWeight: '600' }}>Como você quer participar?</Text>
      <Text style={{ color }}>
        No perfil público, suas atividades de leitura, o total de páginas lidas e seu cantinho ficam visíveis na comunidade. No privado ou enquanto você não escolher, a busca mostra apenas foto, nome, @ e bio.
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
