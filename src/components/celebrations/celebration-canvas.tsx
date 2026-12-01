import {
  Canvas,
  Circle,
  Group,
  Oval,
  Path,
  RadialGradient,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import type { CelebrationMotif, WorldTone } from './theme-worlds';

const PERIMETER_STARS: readonly { x: number; y: number; r: number }[] = [
  { x: 0.14, y: 0.24, r: 2.0 },
  { x: 0.23, y: 0.16, r: 2.4 },
  { x: 0.34, y: 0.20, r: 1.8 },
  { x: 0.41, y: 0.12, r: 2.2 },
  { x: 0.74, y: 0.14, r: 1.8 },
  { x: 0.85, y: 0.22, r: 2.4 },
  { x: 0.79, y: 0.33, r: 1.8 },
  { x: 0.89, y: 0.38, r: 2.2 },
];

function buildPerimeterMotif(motif: CelebrationMotif, w: number, h: number) {
  const size = Math.min(w, h);
  const cx = w / 2;
  const cy = h / 2;
  const r = size * 0.44;

  const primary = Skia.Path.Make();
  const secondary = Skia.Path.Make();
  const detail = Skia.Path.Make();

  if (motif === 'observatory') {
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24;
      const inner = size * (i % 4 === 0 ? 0.425 : 0.443);
      const outer = size * 0.46;
      primary.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      primary.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    }
    const chains = [
      [
        [0.14, 0.24],
        [0.23, 0.16],
        [0.34, 0.20],
        [0.41, 0.12],
      ],
      [
        [0.74, 0.14],
        [0.85, 0.22],
        [0.79, 0.33],
        [0.89, 0.38],
      ],
    ];
    for (const points of chains) {
      points.forEach(([x, y], idx) => {
        if (idx === 0) secondary.moveTo(x * w, y * h);
        else secondary.lineTo(x * w, y * h);
      });
    }
    detail.addCircle(cx, cy, size * 0.46);
  } else if (motif === 'teahouse') {
    // Organic perimeter brush arc
    primary.moveTo(w * 0.21, h * 0.2);
    primary.cubicTo(w * 0.1, h * 0.1, w * 0.56, h * 0.06, w * 0.76, h * 0.22);
    primary.cubicTo(w * 0.96, h * 0.48, w * 0.82, h * 0.9, w * 0.42, h * 0.88);
    // Small teacup at bottom perimeter
    secondary.moveTo(w * 0.43, h * 0.89);
    secondary.cubicTo(w * 0.44, h * 0.95, w * 0.56, h * 0.95, w * 0.57, h * 0.89);
    secondary.close();
    // Delicate steam wisps near bottom
    for (const x of [0.45, 0.5, 0.55]) {
      detail.moveTo(w * x, h * 0.87);
      detail.cubicTo(w * (x - 0.025), h * 0.83, w * (x + 0.025), h * 0.8, w * x, h * 0.76);
    }
  } else if (motif === 'botanical-plus') {
    // Twin botanical laurel arcs along left and right perimeter
    primary.moveTo(cx - r * 0.28, cy + r * 0.92);
    primary.cubicTo(cx - r * 1.02, cy + r * 0.5, cx - r * 1.02, cy - r * 0.5, cx - r * 0.28, cy - r * 0.92);
    primary.moveTo(cx + r * 0.28, cy + r * 0.92);
    primary.cubicTo(cx + r * 1.02, cy + r * 0.5, cx + r * 1.02, cy - r * 0.5, cx + r * 0.28, cy - r * 0.92);
    detail.addCircle(cx, cy, r * 0.96);
  } else if (motif === 'candlelight') {
    primary.addCircle(cx, cy, r);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const inner = i % 3 === 0 ? r * 0.91 : r * 0.95;
      secondary.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      secondary.lineTo(cx + Math.cos(a) * (r * 1.01), cy + Math.sin(a) * (r * 1.01));
    }
    detail.moveTo(w * 0.26, h * 0.88);
    detail.quadTo(cx, h * 0.82, w * 0.74, h * 0.88);
  } else if (motif === 'waves') {
    // Clean outer ring + two gentle wave ribbons strictly along the bottom perimeter
    primary.addCircle(cx, cy, r);
    for (const [idx, yFrac] of [0.84, 0.9].entries()) {
      const y = h * yFrac;
      const target = idx === 0 ? secondary : detail;
      target.moveTo(w * 0.2, y);
      target.quadTo(w * 0.35, y - 9, cx, y);
      target.quadTo(w * 0.65, y + 9, w * 0.8, y);
    }
  } else if (motif === 'lunar-garden') {
    // Botanical arch perimeter + small crescent crown
    primary.moveTo(cx - r * 0.86, h * 0.86);
    primary.lineTo(cx - r * 0.86, cy);
    primary.cubicTo(
      cx - r * 0.86,
      cy - r * 1.05,
      cx + r * 0.86,
      cy - r * 1.05,
      cx + r * 0.86,
      cy,
    );
    primary.lineTo(cx + r * 0.86, h * 0.86);
    secondary.addCircle(cx, h * 0.13, 11);
  } else if (motif === 'storm') {
    primary.addCircle(cx, cy, r);
    secondary.moveTo(w * 0.18, h * 0.15);
    secondary.cubicTo(w * 0.38, h * 0.08, w * 0.62, h * 0.21, w * 0.82, h * 0.13);
    detail.moveTo(w * 0.18, h * 0.86);
    detail.cubicTo(w * 0.38, h * 0.79, w * 0.62, h * 0.92, w * 0.82, h * 0.84);
  } else if (motif === 'embers') {
    primary.addCircle(cx, cy, r);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const inner = i % 4 === 0 ? r * 0.89 : r * 0.94;
      secondary.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      secondary.lineTo(cx + Math.cos(a) * (r * 1.01), cy + Math.sin(a) * (r * 1.01));
    }
  } else if (motif === 'compass-map') {
    primary.addCircle(cx, cy, r);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const inner = i % 2 === 0 ? r * 0.88 : r * 0.93;
      secondary.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      secondary.lineTo(cx + Math.cos(a) * (r * 1.02), cy + Math.sin(a) * (r * 1.02));
    }
  } else if (motif === 'winter-snow') {
    primary.addCircle(cx, cy, r);
    // 4 small 6-point snow stars at the 4 corners outside the center
    for (const [sx, sy] of [
      [0.18, 0.18],
      [0.82, 0.18],
      [0.18, 0.82],
      [0.82, 0.82],
    ]) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        secondary.moveTo(sx * w - Math.cos(a) * 7, sy * h - Math.sin(a) * 7);
        secondary.lineTo(sx * w + Math.cos(a) * 7, sy * h + Math.sin(a) * 7);
      }
    }
  } else if (motif === 'mystery-clock') {
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const inner = r * (i % 4 === 0 ? 0.9 : 0.95);
      primary.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      primary.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    secondary.addCircle(cx, cy, r * 1.02);
  } else if (motif === 'orient-artdeco') {
    primary.addCircle(cx, cy, r);
    secondary.moveTo(cx, cy - r * 1.03);
    secondary.lineTo(cx + r * 1.03, cy);
    secondary.lineTo(cx, cy + r * 1.03);
    secondary.lineTo(cx - r * 1.03, cy);
    secondary.close();
  } else {
    // paper-horror: subtle corner web arcs in top-left and bottom-right
    primary.addCircle(cx, cy, r);
    const drawCorner = (ox: number, oy: number, dx: number, dy: number) => {
      for (let i = 0; i <= 3; i++) {
        const a = (i / 3) * (Math.PI / 2);
        secondary.moveTo(ox, oy);
        secondary.lineTo(ox + dx * Math.cos(a) * (size * 0.24), oy + dy * Math.sin(a) * (size * 0.24));
      }
    };
    drawCorner(0, 0, 1, 1);
    drawCorner(w, h, -1, -1);
  }

  return { primary, secondary, detail, cx, cy, size, r };
}

export function CelebrationCanvas({
  motif,
  tone,
  width,
  height,
  reveal,
  ambient,
  reducedMotion = false,
}: {
  motif: CelebrationMotif;
  tone: WorldTone;
  width: number;
  height: number;
  reveal: SharedValue<number>;
  ambient: SharedValue<number>;
  reducedMotion?: boolean;
  seed?: number;
}) {
  const geom = useMemo(() => buildPerimeterMotif(motif, width, height), [motif, width, height]);

  const orbitTransform = useDerivedValue(() => [
    {
      rotate: reducedMotion
        ? 0
        : (motif === 'observatory' || motif === 'mystery-clock' || motif === 'compass-map'
            ? (1 - (1 - reveal.value) ** 3) * 0.18 + Math.sin(ambient.value * Math.PI * 2) * 0.04
            : Math.sin(ambient.value * Math.PI * 2) * 0.025),
    },
  ]);

  const decorationOpacity = useDerivedValue(
    () => 0.24 + Math.sin(reveal.value * Math.PI) * 0.14,
  );

  const strokeEnd = useDerivedValue(() => Math.min(1, reveal.value * 1.15));

  const steamTransform = useDerivedValue(() => [
    { translateY: reducedMotion ? 0 : -Math.sin(ambient.value * Math.PI * 2) * 5 },
  ]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Canvas style={{ width, height }} accessibilityElementsHidden>
        {/* Soft Minimalist Radial Glow */}
        <Group opacity={reveal}>
          <Circle cx={geom.cx} cy={geom.cy} r={geom.r * 1.05}>
            <RadialGradient
              c={vec(geom.cx, geom.cy)}
              r={geom.r * 1.05}
              colors={[tone.glow, 'transparent']}
            />
          </Circle>
        </Group>

        {/* Restrained Perimeter Motif */}
        <Group
          opacity={decorationOpacity}
          origin={{ x: geom.cx, y: geom.cy }}
          transform={orbitTransform}
        >
          {motif === 'observatory' ? (
            <>
              <Oval
                x={geom.size * 0.08}
                y={geom.size * 0.24}
                width={geom.size * 0.84}
                height={geom.size * 0.52}
                color={tone.accent}
                style="stroke"
                strokeWidth={1.1}
              />
              <Oval
                x={geom.size * 0.23}
                y={geom.size * 0.08}
                width={geom.size * 0.54}
                height={geom.size * 0.84}
                color={tone.accent}
                style="stroke"
                strokeWidth={0.95}
              />
              {PERIMETER_STARS.map((star, idx) => (
                <Circle
                  key={idx}
                  cx={width * star.x}
                  cy={height * star.y}
                  r={star.r}
                  color={tone.accent}
                />
              ))}
            </>
          ) : null}

          <Path
            path={geom.primary}
            color={tone.accent}
            style="stroke"
            strokeWidth={1.2}
            strokeCap="round"
            end={strokeEnd}
          />
          <Path
            path={geom.secondary}
            color={tone.accent}
            style="stroke"
            strokeWidth={1.1}
            strokeCap="round"
            end={strokeEnd}
          />
        </Group>

        <Group
          opacity={decorationOpacity}
          origin={{ x: geom.cx, y: geom.cy }}
          transform={motif === 'teahouse' ? steamTransform : undefined}
        >
          <Path
            path={geom.detail}
            color={tone.accent}
            style="stroke"
            strokeWidth={1.1}
            strokeCap="round"
            end={strokeEnd}
          />
        </Group>
      </Canvas>
    </View>
  );
}
