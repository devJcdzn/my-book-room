import { Asset } from 'expo-asset';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { Image, Platform } from 'react-native';
import * as THREE from 'three';

export class Renderer extends THREE.WebGLRenderer {
  constructor({ gl, ...options }: THREE.WebGLRendererParameters & { gl: ExpoWebGLRenderingContext }) {
    // GLView owns the surface. Three only needs its dimensions and event hooks.
    const canvas = {
      width: gl.drawingBufferWidth,
      height: gl.drawingBufferHeight,
      clientWidth: gl.drawingBufferWidth,
      clientHeight: gl.drawingBufferHeight,
      style: {},
      addEventListener() {},
      removeEventListener() {},
    };
    super({ ...options, context: gl, canvas: canvas as unknown as HTMLCanvasElement });
  }
}

export async function loadGLTexture(uri: string): Promise<THREE.Texture> {
  if (Platform.OS === 'web') return new THREE.TextureLoader().loadAsync(uri);
  const asset = await Asset.fromURI(uri).downloadAsync();
  const localUri = asset.localUri ?? asset.uri;
  const { width, height } = await Image.getSize(localUri);
  // Expo GL reads the file directly when Three passes this descriptor to texImage2D.
  const texture = new THREE.Texture();
  Object.assign(texture, { isDataTexture: true });
  texture.image = { data: { localUri, width, height }, width, height };
  texture.needsUpdate = true;
  return texture;
}
