import * as THREE from 'three';
import { WALL_FINISHES, type WallFinish } from '@/src/types/room-layout';

type WallUniforms = {
  finish: { value: number };
  contrast: { value: number };
  glow: { value: number };
  size: { value: THREE.Vector2 };
  left: { value: number };
};

const wallUniforms = new WeakMap<THREE.Material, WallUniforms>();

export function applyWallFinish(
  material: THREE.MeshStandardMaterial,
  finish: WallFinish | undefined,
  roomWidth: number,
  wallHeight: number,
  night: boolean,
) {
  const index = finish ? WALL_FINISHES.findIndex(option => option.id === finish) : 0;
  let uniforms = wallUniforms.get(material);
  if (!uniforms && index <= 0) return;
  if (!uniforms) {
    const wall: WallUniforms = {
      finish: { value: 0 },
      contrast: { value: 0 },
      glow: { value: 0 },
      size: { value: new THREE.Vector2() },
      left: { value: Number(material.name === 'cozy_wall_left') },
    };
    uniforms = wall;
    wallUniforms.set(material, wall);
    material.customProgramCacheKey = () => 'room-wall-finish';
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, wall);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 wallPosition;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nwallPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 wallPosition;
          uniform float finish, contrast, glow, left;
          uniform vec2 size;
          float wallSegment(vec2 p, vec2 a, vec2 b) {
            vec2 direction = b - a;
            return length(p - a - direction * clamp(dot(p - a, direction) / dot(direction, direction), 0.0, 1.0));
          }
          float wallHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 wallEmission = vec3(0.0);
          if (finish > 0.5) {
            vec2 p = vec2(mix(wallPosition.x, wallPosition.z, left) / size.x + 0.5, wallPosition.y / size.y);
            float pattern = 0.0;
            if (finish < 1.5) {
              float edge = min(p.x, 1.0 - p.x);
              float y = p.x < 0.5 ? p.y : 1.0 - p.y;
              float stem = 0.10 + 0.055 * sin(y * 5.0);
              float stemInk = 1.0 - smoothstep(0.003, 0.008, abs(edge - stem));
              float node = floor(y * 5.0);
              float side = mod(node, 2.0) * 2.0 - 1.0;
              vec2 leaf = vec2((edge - stem) * side - 0.048, fract(y * 5.0) - 0.5);
              leaf.y -= leaf.x * 5.0;
              float blade = abs(leaf.x / 0.061) + pow(abs(leaf.y * 2.9), 1.55);
              float leaves = 1.0 - smoothstep(0.79, 1.04, blade);
              float vein = smoothstep(0.015, 0.055, abs(leaf.y));
              vec2 berry = vec2((edge - stem) * side + 0.04, (fract(y * 5.0) - 0.72) * 0.22);
              float buds = 1.0 - smoothstep(0.009, 0.015, length(berry));
              pattern = max(max(stemInk * 0.8, leaves * mix(0.42, 0.96, vein)), buds * 0.72);
            } else if (finish < 2.5) {
              float paintedEdge = 0.37 + 0.037 * sin(p.x * 8.0) + 0.013 * sin(p.x * 19.0);
              float undercoat = 1.0 - smoothstep(paintedEdge - 0.008, paintedEdge + 0.012, p.y);
              float brushEdge = paintedEdge - 0.062 + 0.018 * sin(p.x * 13.0 + 1.3);
              float secondCoat = 1.0 - smoothstep(brushEdge - 0.018, brushEdge + 0.012, p.y);
              pattern = undercoat * 0.66 + secondCoat * 0.30;
            } else if (finish < 3.5) {
              float panel = abs(fract(p.x * 5.0) - 0.5);
              float frame = max(panel - 0.37, abs(p.y - 0.17) * 3.0 - 0.38);
              pattern = 1.0 - smoothstep(0.022, 0.045, abs(frame));
              pattern = max(pattern, 1.0 - smoothstep(0.009, 0.019, abs(p.y - 0.34)));
            } else if (finish < 4.5) {
              // Stagger two constellations on each wall so furniture can cover individual motifs.
              float cluster = step(0.5, p.x);
              float alternate = abs(left - cluster);
              vec2 center = vec2(0.25 + cluster * 0.5, mix(0.75, 0.51, alternate));
              vec2 q = (p - center) * vec2(size.x / size.y, 1.0);

              vec2 a = mix(vec2(-0.19, 0.06), vec2(-0.19, -0.08), alternate);
              vec2 b = mix(vec2(-0.11, 0.13), vec2(-0.10, 0.06), alternate);
              vec2 c = mix(vec2(-0.03, 0.06), vec2(0.00, -0.035), alternate);
              vec2 d = mix(vec2(0.04, 0.03), vec2(0.09, 0.11), alternate);
              vec2 e = mix(vec2(0.15, 0.06), vec2(0.18, 0.025), alternate);
              vec2 f = vec2(0.16, -0.08), g = vec2(0.04, -0.10);
              float chain = min(min(wallSegment(q, a, b), wallSegment(q, b, c)),
                                min(wallSegment(q, c, d), wallSegment(q, d, e)));
              if (alternate < 0.5) chain = min(chain, min(wallSegment(q, e, f), min(wallSegment(q, f, g), wallSegment(q, g, d))));
              float anchor = min(min(length(q - a), length(q - b)), min(length(q - c), min(length(q - d), length(q - e))));
              if (alternate < 0.5) anchor = min(anchor, min(length(q - f), length(q - g)));
              float stars = 1.0 - smoothstep(0.005, 0.010, anchor);
              float links = (1.0 - smoothstep(0.002, 0.005, chain));
              vec2 grid = p * vec2(20.0, 10.0);
              vec2 cell = floor(grid) + left * 37.0;
              vec2 fleck = (fract(grid) - vec2(0.2 + 0.6 * wallHash(cell), 0.2 + 0.6 * wallHash(cell + 13.0))) / 10.0;
              float distanceToStar = length(fleck);
              float starSize = mix(0.005, 0.009, wallHash(cell + 29.0));
              float dust = 1.0 - smoothstep(starSize * 0.55, starSize, distanceToStar);
              float ink = max(dust, max(stars, links));
              vec3 wallColor = diffuseColor.rgb;
              float peak = max(max(wallColor.r, wallColor.g), wallColor.b);
              vec3 hue = peak > 0.001 ? wallColor / peak : vec3(1.0);
              vec3 pigment = mix(wallColor * 0.66, mix(wallColor, hue, 0.28), step(0.0, contrast));
              diffuseColor.rgb = mix(wallColor, pigment, ink * (1.0 - glow));
              wallEmission = mix(hue, vec3(1.0), 0.16) * (glow * ink * 0.16);
            } else {
              float fiber = wallHash(floor(p * vec2(390.0, 85.0)));
              float slat = 1.0 - smoothstep(0.025, 0.060, abs(fract(p.x * 8.0) - 0.5));
              pattern = fiber * 0.15 + slat * 0.9;
            }
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(step(0.0, contrast)), pattern * abs(contrast));
          }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += wallEmission;');
    };
    material.needsUpdate = true;
  }
  uniforms.finish.value = index;
  uniforms.size.value.set(roomWidth, wallHeight);
  const color = material.color;
  const luminance = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
  uniforms.contrast.value = luminance > 0.22 ? (index === 4 ? -0.70 : -0.38) : (index === 4 ? 0.46 : 0.23);
  uniforms.glow.value = night && index === 4 ? 1 : 0;
}
