import type { SceneAmbience } from '@/src/types/ambience';

export const gardenPalettes = {
  day: {
    grass: '#C0CA70', edge: '#649054', shade: '#304B26', leaf: '#628C45', light: '#96B859',
    bark: '#815339', stone: '#C7BC98', flower: '#FFBE77',
    surface: '#303E29', raised: '#455539', line: '#84936B', accent: '#DFEEC1',
  },
  sunset: {
    grass: '#E2AC51', edge: '#656636', shade: '#432C1D', leaf: '#777436', light: '#AD9747',
    bark: '#88492D', stone: '#CFAB7D', flower: '#FFAC65',
    surface: '#413222', raised: '#59452D', line: '#A38760', accent: '#FFDB9B',
  },
  night: {
    grass: '#295355', edge: '#102337', shade: '#07192A', leaf: '#183839', light: '#285052',
    bark: '#362F31', stone: '#506065', flower: '#779193',
    surface: '#192D37', raised: '#2E4651', line: '#607D87', accent: '#C9E7DF',
  },
} satisfies Record<SceneAmbience, Record<string, string>>;

export const gardenInk = { text: '#FFF8E8', muted: '#E2DFD0', play: '#FFE4B8' };
