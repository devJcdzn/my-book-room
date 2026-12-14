import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function parseRoomModel(buffer: ArrayBuffer) {
  // Three r145 checks userAgent even when a GLB has no embedded images.
  if (navigator.product === 'ReactNative' && navigator.userAgent == null) {
    Object.defineProperty(navigator, 'userAgent', { value: 'ReactNative', configurable: true });
  }
  return new GLTFLoader().parseAsync(buffer, '');
}
