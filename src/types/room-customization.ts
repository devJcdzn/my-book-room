export const ROOM_COLOR_CATEGORIES = [
  { id: 'base', name: 'Base', colors: ['#E7AE69', '#778DAF', '#8E8492', '#E8D6BC', '#CCD6DD', '#A49C90'] },
  { id: 'botanic', name: 'Botânica', colors: ['#D8AE78', '#8FAD82', '#EBDDC1'] },
  { id: 'atelier', name: 'Ateliê', colors: ['#C89E68', '#C08A72', '#EEE1C9'] },
  { id: 'library', name: 'Biblioteca', colors: ['#85603F', '#92616B', '#D8C6A0'] },
  { id: 'observatory', name: 'Observatório', colors: ['#B89A61', '#34465E', '#EEE6D3'] },
  { id: 'teahouse', name: 'Casa de Chá', colors: ['#9A734D', '#8C9275', '#EEE5CF'] },
] as const;
export const roomPaletteCategory = (id: string) => ROOM_COLOR_CATEGORIES.find(category => category.id !== 'base' && id.startsWith(`${category.id}-`))?.id ?? 'base';

export type WallPalette = {
  id: string;
  name: string;
  subtitle: string;
  previewColor: string;
  backWallColor: string;
  leftWallColor: string;
  cornerColor: string;
};

export const DEFAULT_WALL_PALETTE_ID = 'nocturne-slate';

export const WALL_PALETTES: WallPalette[] = [
  { id: 'teahouse-sand', name: 'Areia Casa de Chá', subtitle: 'Coleção Casa de Chá', previewColor: '#E4DAC1', backWallColor: '#E4DAC1', leftWallColor: '#C5BAA0', cornerColor: '#544B3C' },
  { id: 'observatory-blue', name: 'Azul Observatório', subtitle: 'Coleção Observatório', previewColor: '#34465E', backWallColor: '#34465E', leftWallColor: '#26364B', cornerColor: '#1C293B' },
  {
    id: 'atelier-clay', name: 'Argila Ateliê', subtitle: 'Coleção Ateliê',
    previewColor: '#D6B2A1', backWallColor: '#D6B2A1', leftWallColor: '#BE9685', cornerColor: '#A57F6D',
  },
  {
    id: 'library-parchment', name: 'Pergaminho Biblioteca', subtitle: 'Coleção Biblioteca',
    previewColor: '#D8C6AF', backWallColor: '#D8C6AF', leftWallColor: '#BEA990', cornerColor: '#A28B73',
  },
  {
    id: 'botanic-sage', name: 'Sálvia Botânica', subtitle: 'Coleção Botânica',
    previewColor: '#A7B595', backWallColor: '#A7B595', leftWallColor: '#929F80', cornerColor: '#78876A',
  },
  {
    id: 'warm-sand',
    name: 'Areia Quente',
    subtitle: 'Acolhedor e neutro clássico',
    previewColor: '#E8D6BC',
    backWallColor: '#E8D6BC',
    leftWallColor: '#D6BE9D',
    cornerColor: '#D0BEA2',
  },
  {
    id: 'sage-green',
    name: 'Verde Sálvia',
    subtitle: 'Serenidade botânica e frescor',
    previewColor: '#CFD9C7',
    backWallColor: '#CFD9C7',
    leftWallColor: '#BDC8B4',
    cornerColor: '#B6C1AD',
  },
  {
    id: 'warm-terracotta',
    name: 'Terracota Aveludada',
    subtitle: 'Calor e aconchego artesanal',
    previewColor: '#DDBEAF',
    backWallColor: '#DDBEAF',
    leftWallColor: '#CCA998',
    cornerColor: '#C4A08F',
  },
  {
    id: 'mist-blue',
    name: 'Azul Névoa',
    subtitle: 'Foco sereno e atmosfera calma',
    previewColor: '#CCD6DD',
    backWallColor: '#CCD6DD',
    leftWallColor: '#B8C4CC',
    cornerColor: '#B0BCC5',
  },
  {
    id: 'antique-parchment',
    name: 'Pergaminho Antigo',
    subtitle: 'Textura suave de papel amarelado',
    previewColor: '#F2EAD8',
    backWallColor: '#F2EAD8',
    leftWallColor: '#DFD5C0',
    cornerColor: '#D7CCB7',
  },
  {
    id: 'clay-rose',
    name: 'Argila Rosa',
    subtitle: 'Delicadeza suave e intimista',
    previewColor: '#E5D0CA',
    backWallColor: '#E5D0CA',
    leftWallColor: '#D2B9B2',
    cornerColor: '#CBB1AA',
  },
  {
    id: 'nocturne-slate',
    name: 'Noite Literária',
    subtitle: 'Profundidade noturna e imersão',
    previewColor: '#30374D',
    backWallColor: '#30374D',
    leftWallColor: '#24293B',
    cornerColor: '#1A1E2C',
  },
];

export const getWallPalette = (id?: string): WallPalette =>
  WALL_PALETTES.find((palette) => palette.id === id) ?? WALL_PALETTES.find(palette => palette.id === 'warm-sand')!;

export type FloorPalette = {
  id: string;
  name: string;
  subtitle: string;
  plankColor: string;
  grooveColor: string;
  baseColor: string;
};

export const DEFAULT_FLOOR_PALETTE_ID = 'nordic-birch';

export const FLOOR_PALETTES: FloorPalette[] = [
  { id: 'teahouse-wood', name: 'Madeira Casa de Chá', subtitle: 'Coleção Casa de Chá', plankColor: '#BC9C75', grooveColor: '#735A40', baseColor: '#96764F' },
  { id: 'observatory-oak', name: 'Carvalho Observatório', subtitle: 'Coleção Observatório', plankColor: '#CCB58A', grooveColor: '#796044', baseColor: '#A58A62' },
  {
    id: 'atelier-honey', name: 'Madeira Mel Ateliê', subtitle: 'Coleção Ateliê',
    plankColor: '#D7B181', grooveColor: '#9B764C', baseColor: '#B68C5A',
  },
  {
    id: 'library-walnut', name: 'Nogueira Biblioteca', subtitle: 'Coleção Biblioteca',
    plankColor: '#957258', grooveColor: '#604632', baseColor: '#76523C',
  },
  {
    id: 'botanic-birch', name: 'Madeira Botânica', subtitle: 'Coleção Botânica',
    plankColor: '#E5C99F', grooveColor: '#9D7957', baseColor: '#B58D63',
  },
  {
    id: 'golden-oak',
    name: 'Carvalho Dourado',
    subtitle: 'Clássico acolhedor com tons de mel',
    plankColor: '#B99467',
    grooveColor: '#6B4B2F',
    baseColor: '#4A2E1F',
  },
  {
    id: 'dark-walnut',
    name: 'Nogueira Escura',
    subtitle: 'Madeira nobre escura e intimista',
    plankColor: '#5C4033',
    grooveColor: '#3B281F',
    baseColor: '#2C1B13',
  },
  {
    id: 'nordic-birch',
    name: 'Pinho Nórdico',
    subtitle: 'Luminoso, leve e contemporâneo',
    plankColor: '#E4D3B6',
    grooveColor: '#DEC39D',
    baseColor: '#DEC39D',
  },
  {
    id: 'warm-cherry',
    name: 'Cerejeira Quente',
    subtitle: 'Nuances avermelhadas artesanais',
    plankColor: '#9E563E',
    grooveColor: '#633120',
    baseColor: '#472013',
  },
  {
    id: 'ash-wood',
    name: 'Freixo Acinzentado',
    subtitle: 'Tom rústico suave e equilibrado',
    plankColor: '#A49C90',
    grooveColor: '#696257',
    baseColor: '#4D473D',
  },
  {
    id: 'smoked-ebony',
    name: 'Ébano Fumê',
    subtitle: 'Profundidade sóbria e elegante',
    plankColor: '#383533',
    grooveColor: '#201E1D',
    baseColor: '#181615',
  },
];

export const getFloorPalette = (id?: string): FloorPalette =>
  FLOOR_PALETTES.find((palette) => palette.id === id) ?? FLOOR_PALETTES.find(palette => palette.id === 'golden-oak')!;

export type RugPalette = {
  id: string;
  name: string;
  subtitle: string;
  previewColor: string;
  mainColor: string;
  innerColor: string;
};

export const DEFAULT_RUG_PALETTE_ID = 'soft-slate';

export const RUG_PALETTES: RugPalette[] = [
  {
    id: 'terracotta-classic',
    name: 'Terracota Clássico',
    subtitle: 'Calor artesanal e aconchego rústico',
    previewColor: '#A65342',
    mainColor: '#A65342',
    innerColor: '#8A4637',
  },
  {
    id: 'sage-botanic',
    name: 'Verde Botânico',
    subtitle: 'Harmonia natural e calma florestal',
    previewColor: '#547059',
    mainColor: '#547059',
    innerColor: '#415745',
  },
  {
    id: 'midnight-navy',
    name: 'Azul Meia-Noite',
    subtitle: 'Sobriedade serena para leituras imersivas',
    previewColor: '#36455A',
    mainColor: '#36455A',
    innerColor: '#283344',
  },
  {
    id: 'warm-mustard',
    name: 'Mostarda Vintage',
    subtitle: 'Toque dourado acolhedor e nostálgico',
    previewColor: '#C48A3C',
    mainColor: '#C48A3C',
    innerColor: '#A8732E',
  },
  {
    id: 'natural-linen',
    name: 'Linho Areia',
    subtitle: 'Neutralidade crua, suave e luminosa',
    previewColor: '#D8C6A5',
    mainColor: '#D8C6A5',
    innerColor: '#BAA989',
  },
  {
    id: 'velvet-burgundy',
    name: 'Vinho Aveludado',
    subtitle: 'Elegância clássica de biblioteca particular',
    previewColor: '#823945',
    mainColor: '#823945',
    innerColor: '#672933',
  },
  {
    id: 'soft-slate',
    name: 'Ardósia Suave',
    subtitle: 'Modernidade minimalista e foco tranquilo',
    previewColor: '#8E8492',
    mainColor: '#8E8492',
    innerColor: '#DEC39D',
  },
  { id: 'observatory-blue', name: 'Azul Observatório', subtitle: 'Coleção Observatório', previewColor: '#34465E', mainColor: '#34465E', innerColor: '#26364B' },
];

export const getRugPalette = (id?: string): RugPalette =>
  RUG_PALETTES.find((palette) => palette.id === id) ?? RUG_PALETTES[0];

export type BookcasePalette = {
  id: string;
  name: string;
  subtitle: string;
  previewColor: string;
  frameColor: string;
  shelfColor: string;
  backColor: string;
  trimColor: string;
  metalColor: string;
};

export const DEFAULT_BOOKCASE_PALETTE_ID = 'golden-oak';

export const BOOKCASE_PALETTES: BookcasePalette[] = [
  {
    id: 'rustic-mahogany',
    name: 'Mogno Rústico',
    subtitle: 'Clássico acolhedor de biblioteca particular',
    previewColor: '#563423',
    frameColor: '#563423',
    shelfColor: '#5E3926',
    backColor: '#3D2216',
    trimColor: '#6E442F',
    metalColor: '#9C773D',
  },
  {
    id: 'golden-oak',
    name: 'Carvalho Dourado',
    subtitle: 'Tons quentes de mel e harmonia acolhedora',
    previewColor: '#E7AE69',
    frameColor: '#E7AE69',
    shelfColor: '#9E7247',
    backColor: '#6E4924',
    trimColor: '#B38555',
    metalColor: '#C5A059',
  },
  {
    id: 'dark-walnut',
    name: 'Nogueira Escura',
    subtitle: 'Madeira nobre escura e elegância refinada',
    previewColor: '#38261D',
    frameColor: '#38261D',
    shelfColor: '#422E23',
    backColor: '#261812',
    trimColor: '#4D362A',
    metalColor: '#8B7355',
  },
  {
    id: 'nordic-birch',
    name: 'Pinho Nórdico',
    subtitle: 'Luminosidade suave, leve e contemporânea',
    previewColor: '#CBB599',
    frameColor: '#CBB599',
    shelfColor: '#D9C6AD',
    backColor: '#A89073',
    trimColor: '#E5D5C1',
    metalColor: '#8C867D',
  },
  {
    id: 'provencal-white',
    name: 'Branco Provençal',
    subtitle: 'Estilo casa de campo acolhedor e clássico',
    previewColor: '#EAE4DC',
    frameColor: '#EAE4DC',
    shelfColor: '#F4EFEA',
    backColor: '#D8CEBF',
    trimColor: '#FFFFFF',
    metalColor: '#AFA698',
  },
  {
    id: 'nocturne-ebony',
    name: 'Ébano Noturno',
    subtitle: 'Preto aveludado e profundidade intimista',
    previewColor: '#24252A',
    frameColor: '#24252A',
    shelfColor: '#2B2D34',
    backColor: '#18191E',
    trimColor: '#353740',
    metalColor: '#96846B',
  },
  {
    id: 'heritage-green',
    name: 'Verde Biblioteca',
    subtitle: 'Clássico colonial britânico de bibliotecas nobres',
    previewColor: '#2D3E35',
    frameColor: '#2D3E35',
    shelfColor: '#364A40',
    backColor: '#1F2B24',
    trimColor: '#42584C',
    metalColor: '#C4A053',
  },
];

export const getBookcasePalette = (id?: string): BookcasePalette =>
  BOOKCASE_PALETTES.find((palette) => palette.id === id) ?? BOOKCASE_PALETTES[0];

export type RoomPaletteSelection = {
  wallPaletteId?: string;
  floorPaletteId?: string;
  rugPaletteId?: string;
  bookcasePaletteId?: string;
};

export function migrateLegacyRoomPaletteSelection(selection: RoomPaletteSelection): RoomPaletteSelection {
  const isOldDefault = selection.wallPaletteId === 'warm-sand'
    && selection.floorPaletteId === 'golden-oak'
    && selection.rugPaletteId === 'terracotta-classic'
    && selection.bookcasePaletteId === 'rustic-mahogany';
  if (!isOldDefault) return selection;
  return {
    wallPaletteId: DEFAULT_WALL_PALETTE_ID,
    floorPaletteId: DEFAULT_FLOOR_PALETTE_ID,
    rugPaletteId: DEFAULT_RUG_PALETTE_ID,
    bookcasePaletteId: DEFAULT_BOOKCASE_PALETTE_ID,
  };
}

export const DEFAULT_CAT_ID = 'catnap-orange';

// The legacy catId remains the stable key for both species and coat.
export const PET_OPTIONS = [
  ['catnap-orange', 'cat', 'Laranja', '#EF984C', '#AD5029'],
  ['black-catnap', 'cat', 'Preto', '#454557', '#292A38'],
  ['gray-catnap', 'cat', 'Cinza', '#A1A4AF', '#626778'],
  ['white-cat', 'cat', 'Branco', '#FFF9EF', '#D1C6BC'],
  ['tuxedo', 'cat', 'Frajola', '#393B49', '#262735'],
  ['siamese', 'cat', 'Siamês', '#F0D7AF', '#72504A'],
  ['calico', 'cat', 'Tricolor', '#FFF4DF', '#DC8242'],
  ['caramel', 'dog', 'Caramelo', '#DA924B', '#94542C'],
  ['collie', 'dog', 'Preto e branco', '#45434B', '#292933'],
  ['snow', 'rabbit', 'Branco', '#FFFAF1', '#D7C9C5'],
  ['cocoa', 'rabbit', 'Marrom', '#BC8866', '#86593F'],
] as const;

export const CAT_OPTIONS = PET_OPTIONS.map(([id, species, name, furColor, shade]) =>
  ({ id, species, name, furColor, shade }));
export type CatOption = typeof CAT_OPTIONS[number];
export const getCatOption = (id?: string) =>
  CAT_OPTIONS.find(option => option.id === id) ?? CAT_OPTIONS[0];

export type PetSettings = {
  name: string;
  personality: 'sleepy' | 'companion' | 'explorer';
  presence: 'subtle' | 'natural' | 'bold';
};
export const petScale = { subtle: 0.85, natural: 1, bold: 1.15 };
export function petSettings(value?: Partial<PetSettings> | null): PetSettings {
  const { name, personality, presence } = value ?? {};
  return {
    name: typeof name === 'string' ? Array.from(name.trim()).slice(0, 20).join('') : '',
    personality: personality === 'sleepy' || personality === 'explorer' ? personality : 'companion',
    presence: presence === 'subtle' || presence === 'bold' ? presence : 'natural',
  };
}

export function petLighting(presence: PetSettings['presence'], night: boolean, sunset: boolean) {
  const contrast = presence === 'bold' ? 1.12 : presence === 'subtle' ? 0.89 : 1;
  const bias = (1 - contrast) * 0.42 + (night ? 0.055 : 0);
  return [
    contrast * (night ? 0.72 : 1), 0, 0, 0, bias,
    0, contrast * (night ? 0.76 : sunset ? 0.89 : 1), 0, 0, bias,
    0, 0,  contrast * (night ? 0.88 : sunset ? 0.76 : 1), 0, bias,
    0, 0, 0, 1, 0,
  ];
}

export type LeftWallItemType = 'none' | 'window' | 'poster';
export const DEFAULT_LEFT_WALL_ITEM: LeftWallItemType = 'none';

export type WindowStyleOption = {
  id: string;
  name: string;
  subtitle: string;
  frameColor: string;
  sillColor: string;
  mullionColor: string;
};

export const DEFAULT_WINDOW_STYLE_ID = 'rustic-mahogany';

export const WINDOW_STYLES: WindowStyleOption[] = [
  {
    id: 'rustic-mahogany',
    name: 'Mogno Rústico',
    subtitle: 'Madeira escura e acolhedora de biblioteca',
    frameColor: '#563423',
    sillColor: '#6E432E',
    mullionColor: '#482B1D',
  },
  {
    id: 'golden-oak',
    name: 'Carvalho Dourado',
    subtitle: 'Madeira mel aconchegante com tons quentes',
    frameColor: '#8C6239',
    sillColor: '#A27546',
    mullionColor: '#76522F',
  },
  {
    id: 'nordic-birch',
    name: 'Pinho Nórdico',
    subtitle: 'Madeira clara suave e luminosa',
    frameColor: '#CBB599',
    sillColor: '#DAC6AC',
    mullionColor: '#BBA387',
  },
  {
    id: 'provencal-white',
    name: 'Branco Provençal',
    subtitle: 'Clássico artesanal em branco suave',
    frameColor: '#EAE4DC',
    sillColor: '#F5EFE7',
    mullionColor: '#D9D2C9',
  },
  {
    id: 'nocturne-ebony',
    name: 'Ébano Noturno',
    subtitle: 'Preto acetinado sóbrio e contemporâneo',
    frameColor: '#24252A',
    sillColor: '#2E3036',
    mullionColor: '#1B1C20',
  },
];

export const getWindowStyle = (id?: string): WindowStyleOption =>
  WINDOW_STYLES.find((style) => style.id === id) ?? WINDOW_STYLES[0];

export type PosterFrameOption = {
  id: string;
  name: string;
  subtitle: string;
  frameColor: string;
  matColor: string;
  trimColor: string;
};

export const DEFAULT_POSTER_FRAME_ID = 'gallery-black';

export const POSTER_FRAME_OPTIONS: PosterFrameOption[] = [
  {
    id: 'gallery-black',
    name: 'Preto Galeria',
    subtitle: 'Moldura preta clássica minimalista',
    frameColor: '#1E1F24',
    matColor: '#FAF7F0',
    trimColor: '#15161A',
  },
  {
    id: 'antique-gold',
    name: 'Ouro Envelhecido',
    subtitle: 'Filete dourado clássico de museu',
    frameColor: '#B89648',
    matColor: '#FBF8F2',
    trimColor: '#8C6E2E',
  },
  {
    id: 'classic-walnut',
    name: 'Nogueira Nobre',
    subtitle: 'Madeira nobre escura aristocrática',
    frameColor: '#442F24',
    matColor: '#FAF6EE',
    trimColor: '#332219',
  },
  {
    id: 'natural-oak',
    name: 'Carvalho Claro',
    subtitle: 'Madeira natural escandinava acolhedora',
    frameColor: '#9E7B54',
    matColor: '#FAF7F0',
    trimColor: '#7F603D',
  },
  {
    id: 'studio-white',
    name: 'Branco Estúdio',
    subtitle: 'Moldura clara luminosa e moderna',
    frameColor: '#E8E3DA',
    matColor: '#FFFFFF',
    trimColor: '#D4CEC4',
  },
];

export const getPosterFrame = (id?: string): PosterFrameOption =>
  POSTER_FRAME_OPTIONS.find((frame) => frame.id === id) ?? POSTER_FRAME_OPTIONS[0];

export type PictureFrameSize = 'none' | '1:1' | '2:1';
export const DEFAULT_PICTURE_FRAME_SIZE: PictureFrameSize = '1:1';

export type PictureFrameStyleOption = {
  id: string;
  name: string;
  subtitle: string;
  frameColor: string;
  matColor: string;
  trimColor: string;
};

export const DEFAULT_PICTURE_FRAME_STYLE_ID = 'classic-walnut';

export const PICTURE_FRAME_STYLES: PictureFrameStyleOption[] = [
  {
    id: 'classic-walnut',
    name: 'Nogueira Nobre',
    subtitle: 'Madeira escura nobre e aconchegante',
    frameColor: '#4A3326',
    matColor: '#FAF7F2',
    trimColor: '#362319',
  },
  {
    id: 'natural-oak',
    name: 'Carvalho Claro',
    subtitle: 'Tons de mel claros e acolhedores',
    frameColor: '#A07C55',
    matColor: '#FBF9F5',
    trimColor: '#805F3C',
  },
  {
    id: 'gallery-black',
    name: 'Preto Galeria',
    subtitle: 'Contraste contemporâneo e elegante',
    frameColor: '#202126',
    matColor: '#F6F4EE',
    trimColor: '#17181C',
  },
  {
    id: 'antique-gold',
    name: 'Ouro Envelhecido',
    subtitle: 'Friso dourado requintado de museu',
    frameColor: '#BA984E',
    matColor: '#FAF8F3',
    trimColor: '#8F7132',
  },
  {
    id: 'studio-white',
    name: 'Branco Minimalista',
    subtitle: 'Moldura clara luminosa e delicada',
    frameColor: '#EDE7DE',
    matColor: '#FFFFFF',
    trimColor: '#D8D1C7',
  },
];

export const getPictureFrameStyle = (id?: string): PictureFrameStyleOption =>
  PICTURE_FRAME_STYLES.find((style) => style.id === id) ?? PICTURE_FRAME_STYLES[0];
