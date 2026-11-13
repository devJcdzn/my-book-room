import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useAuth } from '@/src/providers/auth-provider';
import { cacheAvatar } from '@/src/services/profile-avatar';
import { supabase } from '@/src/services/supabase';
import type { ProfileAvatar as Avatar } from '@/src/types/profile-avatar';
import { colors, typography } from '@/src/theme';

export function useProfilePhoto(avatar?: Avatar) {
  const { user } = useAuth();
  const [failed, setFailed] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') { setFailed(undefined); setRefresh(value => value + 1); }
    });
    return () => listener.remove();
  }, []);
  const [cached, setCached] = useState<{ version: string; uri: string }>();
  useEffect(() => {
    if (!avatar || avatar.source === 'none') return;
    let active = true;
    void cacheAvatar(supabase, user?.id ?? 'guest', avatar).then(uri => {
      if (active && uri) setCached({ version: avatar.version, uri });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [avatar, user?.id, refresh]);
  const uri = avatar?.source === 'none' ? undefined : cached?.version === avatar?.version ? cached?.uri : avatar?.localUri ?? avatar?.providerUrl;
  return { uri: failed === avatar?.version ? undefined : uri, onError: () => setFailed(avatar?.version) };
}

export function ProfileAvatar({ avatar, name, size = 72, fallbackColor = colors.terracotta, fallbackTextColor = colors.paper }: { avatar?: Avatar; name: string; size?: number; fallbackColor?: string; fallbackTextColor?: string }) {
  const { uri, onError } = useProfilePhoto(avatar);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: fallbackColor, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {uri ? <Image source={{ uri }} contentFit="cover" onError={onError} style={{ width: size, height: size }} accessibilityLabel="Foto de perfil" /> : <Text style={{ color: fallbackTextColor, fontFamily: typography.editorial, fontSize: size * 0.44 }}>{name.trim().charAt(0).toUpperCase() || 'L'}</Text>}
    </View>
  );
}
