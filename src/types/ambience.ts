export type SceneAmbience = 'day' | 'sunset' | 'night';
export type AmbienceMode = 'auto' | SceneAmbience;
export const AMBIENCE_LABELS: Record<AmbienceMode, string> = {
  auto: 'Automático',
  day: 'Dia',
  sunset: 'Ocaso',
  night: 'Noite',
};

export const AMBIENCE_ICONS: Record<
  AmbienceMode,
  'contrast-outline' | 'sunny-outline' | 'partly-sunny-outline' | 'moon-outline'
> = {
  auto: 'contrast-outline',
  day: 'sunny-outline',
  sunset: 'partly-sunny-outline',
  night: 'moon-outline',
};

export type ResolvedAmbience = 'day' | 'night';

export const AMBIENCE_THEMES: Record<ResolvedAmbience, { bgColor: string }> = {
  day: { bgColor: '#8CA57A' },
  night: { bgColor: '#303342' },
};

export function resolveAmbience(mode: AmbienceMode, date?: Date): ResolvedAmbience {
  return resolveSceneAmbience(mode, date) === 'night' ? 'night' : 'day';
}

export function isSunsetAmbience(mode: AmbienceMode, date = new Date()): boolean {
  const hour = date.getHours();
  return mode === 'sunset' || (mode === 'auto' && hour >= 15 && hour < 18);
}

export function resolveSceneAmbience(mode: AmbienceMode, date = new Date()): SceneAmbience {
  if (mode !== 'auto') return mode;
  const hour = date.getHours();
  if (hour >= 18 || hour < 6) return 'night';
  return isSunsetAmbience(mode, date) ? 'sunset' : 'day';
}
