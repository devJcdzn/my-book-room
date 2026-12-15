import { hasPlusAccess } from './config/features';

export const themeNames = {
  default: 'Padrão',
  night: 'Noturno',
  bound: 'Encadernado',
  notebook: 'Caderno',
  gold: 'Edição de Ouro',
  goldDark: 'Ouro escuro',
};

export type ProfileTheme = keyof typeof themeNames;
export const isGoldTheme = (id: ProfileTheme) => id === 'gold' || id === 'goldDark';

export const profileThemes = Object.keys(themeNames) as ProfileTheme[];

export function isProfileTheme(value: unknown): value is ProfileTheme {
  return typeof value === 'string' && Object.hasOwn(themeNames, value);
}

export function visibleTheme(id: ProfileTheme | undefined, subscribed: boolean): ProfileTheme {
  return accessibleTheme(id, hasPlusAccess(subscribed));
}

export function accessibleTheme(id: ProfileTheme | undefined, plus: boolean): ProfileTheme {
  return isProfileTheme(id) && (!isGoldTheme(id) || plus) ? id : 'default';
}

export function profileIsDark(id: ProfileTheme, night: boolean) {
  return id === 'default' ? night : id === 'night' || id === 'bound' || id === 'goldDark';
}

export function profilePalette(id: ProfileTheme) {
  switch (id) {
    case 'night':
      return { bg: '#161F2C', surface: '#233044', ink: '#FFF2DA', muted: '#CCD5E4', accent: '#EAC584', line: '#776448' };
    case 'bound':
      return { bg: '#411E28', surface: '#5C2C38', ink: '#FFF2DA', muted: '#EBD3C5', accent: '#F0CB91', line: '#B8915F' };
    case 'notebook':
      return { bg: '#F9F1E2', surface: '#EFE4D1', ink: '#31281E', muted: '#685642', accent: '#465B3E', line: '#B8AA89' };
    case 'goldDark':
      return { bg: '#191A1C', surface: '#272729', ink: '#FFF9EF', muted: '#DBCEB7', accent: '#F1CC80', line: '#A88A54' };
    case 'gold':
      return { bg: '#F5F5F4', surface: '#FFFFFF', ink: '#29251F', muted: '#635B50', accent: '#79510E', line: '#BC9651' };
    default:
      return undefined;
  }
}

// The spine and cover must share one height, even when the slot limits their total width.
export function fitProfileBook(width: number, maxHeight: number, coverAspect: number, spineAspect: number) {
  const gap = spineAspect > 0 ? 3 : 0;
  const height = Math.min(maxHeight, (width - gap) / (coverAspect + spineAspect));
  return { height, coverWidth: height * coverAspect, spineWidth: height * spineAspect };
}
