import { Canvas, Circle, Path, Rect, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Deterministic handmade risograph / letterpress paper grain dots.
 * Gives every matte poster a tactile, printed literary-edition feel.
 */
export function WrappedPaperGrain({
  width,
  height,
  color,
  seed = 1,
}: {
  width: number;
  height: number;
  color: string;
  seed?: number;
}) {
  const specks = useMemo(() => {
    const items: { x: number; y: number; r: number; opacity: number }[] = [];
    let s = seed * 9301 + 49297;
    const next = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    const count = 88;
    for (let i = 0; i < count; i++) {
      items.push({
        x: next() * width,
        y: next() * height,
        r: 0.55 + next() * 1.15,
        opacity: 0.04 + next() * 0.08,
      });
    }
    return items;
  }, [width, height, seed]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Canvas style={StyleSheet.absoluteFill}>
        {specks.map((dot, idx) => (
          <Circle
            key={idx}
            cx={dot.x}
            cy={dot.y}
            r={dot.r}
            color={color}
            opacity={dot.opacity}
          />
        ))}
      </Canvas>
    </View>
  );
}

/**
 * Unclipped concentric quarter-arcs anchored off the top-right corner
 * (so lines enter/exit the edges naturally with ZERO razor horizontal cuts!)
 * plus hand-drawn flowing calligraphic ink ribbons and paper grain.
 */
export function WrappedSwirlBackdrop({
  width,
  height,
  stripeColor,
  ribbonColor,
  grainColor,
}: {
  width: number;
  height: number;
  stripeColor: string;
  ribbonColor: string;
  grainColor: string;
}) {
  const { arcs, topRibbon, bottomRibbon } = useMemo(() => {
    const cx = width * 1.04;
    const cy = -height * 0.02;
    const radiiList = [44, 66, 88, 110, 132, 154];
    const arcPaths = radiiList.map((r) => {
      const p = Skia.Path.Make();
      p.addCircle(cx, cy, r);
      return p;
    });

    const tr = Skia.Path.Make();
    tr.moveTo(-24, height * 0.14);
    tr.cubicTo(width * 0.26, height * 0.09, width * 0.54, height * 0.2, width + 24, height * 0.13);
    tr.moveTo(-18, height * 0.175);
    tr.cubicTo(width * 0.34, height * 0.13, width * 0.68, height * 0.18, width + 22, height * 0.165);

    const br = Skia.Path.Make();
    br.moveTo(-24, height * 0.85);
    br.cubicTo(width * 0.24, height * 0.79, width * 0.56, height * 0.92, width + 24, height * 0.82);
    br.moveTo(-16, height * 0.895);
    br.cubicTo(width * 0.32, height * 0.85, width * 0.7, height * 0.93, width + 20, height * 0.87);

    return { arcs: arcPaths, topRibbon: tr, bottomRibbon: br };
  }, [width, height]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <WrappedPaperGrain width={width} height={height} color={grainColor} seed={7} />
      <Canvas style={StyleSheet.absoluteFill}>
        {arcs.map((path, index) => (
          <Path
            key={index}
            path={path}
            style="stroke"
            strokeWidth={9}
            color={stripeColor}
            opacity={0.9}
          />
        ))}
        <Path path={topRibbon} style="stroke" strokeWidth={1.25} color={ribbonColor} />
        <Path path={bottomRibbon} style="stroke" strokeWidth={1.25} color={ribbonColor} />
      </Canvas>
    </View>
  );
}

/**
 * Unclipped flowing organic ink waves sweeping smoothly off the top-right corner
 * plus a playful handmade looping ink flourish along the bottom.
 */
export function WrappedOpArtBackdrop({
  width,
  height,
  waveColor,
  ribbonColor,
  grainColor,
}: {
  width: number;
  height: number;
  waveColor: string;
  ribbonColor: string;
  grainColor: string;
}) {
  const { waves, loop } = useMemo(() => {
    // Organic tapered bands that begin above the top edge and exit past the right edge (zero hard box cuts!)
    const wavePaths = Array.from({ length: 5 }, (_, i) => {
      const p = Skia.Path.Make();
      const startX = width * (0.48 + i * 0.11);
      const endY = height * (0.19 - i * 0.032);
      p.moveTo(startX, -20);
      p.cubicTo(
        startX - 18,
        endY * 0.55,
        width * 0.76,
        endY + 14,
        width + 26,
        endY - 4,
      );
      return p;
    });

    const lp = Skia.Path.Make();
    lp.moveTo(-18, height * 0.84);
    lp.cubicTo(width * 0.16, height * 0.75, width * 0.34, height * 0.89, width * 0.24, height * 0.89);
    lp.cubicTo(width * 0.15, height * 0.89, width * 0.24, height * 0.79, width * 0.54, height * 0.85);
    lp.cubicTo(width * 0.74, height * 0.89, width * 0.86, height * 0.8, width + 20, height * 0.86);

    return { waves: wavePaths, loop: lp };
  }, [width, height]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <WrappedPaperGrain width={width} height={height} color={grainColor} seed={19} />
      <Canvas style={StyleSheet.absoluteFill}>
        {waves.map((path, index) => (
          <Path
            key={index}
            path={path}
            style="stroke"
            strokeWidth={11}
            strokeCap="round"
            color={waveColor}
          />
        ))}
        <Path path={loop} style="stroke" strokeWidth={1.6} color={ribbonColor} />
      </Canvas>
    </View>
  );
}

/**
 * Concentric striped arches framing the Club/Persona portal centerpiece.
 */
export function WrappedArchPortalGraphic({
  width,
  height,
  stripeColor,
  portalFill,
  portalBorder,
}: {
  width: number;
  height: number;
  stripeColor: string;
  portalFill: string;
  portalBorder: string;
}) {
  const { rings, portalPath } = useMemo(() => {
    const cx = width / 2;
    const baseY = height;
    const archStartY = height * 0.48;
    const buildArch = (r: number) => {
      const p = Skia.Path.Make();
      p.moveTo(cx - r, baseY);
      p.lineTo(cx - r, archStartY);
      p.addArc({ x: cx - r, y: archStartY - r, width: r * 2, height: r * 2 }, 180, 180);
      p.lineTo(cx + r, baseY);
      return p;
    };

    const innerRadius = Math.min(width * 0.29, height * 0.36);
    const outerRings = [1, 2, 3, 4, 5].map((step) => buildArch(innerRadius + step * 20));

    const inner = buildArch(innerRadius);
    inner.close();

    return { rings: outerRings, portalPath: inner };
  }, [width, height]);

  return (
    <View pointerEvents="none" style={{ width, height }}>
      <Canvas style={{ width, height }}>
        {rings.map((ring, index) => (
          <Path
            key={index}
            path={ring}
            style="stroke"
            strokeWidth={9.5}
            color={stripeColor}
          />
        ))}
        <Path path={portalPath} color={portalFill} />
        <Path path={portalPath} style="stroke" strokeWidth={2.5} color={portalBorder} />
      </Canvas>
    </View>
  );
}

/**
 * Staggered vertical checkered accent strip along the right edge + flowing ribbon + paper grain.
 */
export function WrappedEdgeBarsBackdrop({
  width,
  height,
  primaryBar,
  secondaryBar,
  ribbonColor,
  grainColor,
}: {
  width: number;
  height: number;
  primaryBar: string;
  secondaryBar: string;
  ribbonColor: string;
  grainColor: string;
}) {
  const ribbon = useMemo(() => {
    const p = Skia.Path.Make();
    p.moveTo(-14, height * 0.91);
    p.cubicTo(width * 0.25, height * 0.85, width * 0.46, height * 0.95, width * 0.68, height * 0.88);
    p.cubicTo(width * 0.84, height * 0.83, width * 0.93, height * 0.92, width + 18, height * 0.87);
    return p;
  }, [width, height]);

  const colW = 12;
  const x1 = width - colW * 2 - 4;
  const x2 = width - colW - 2;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <WrappedPaperGrain width={width} height={height} color={grainColor} seed={31} />
      <Canvas style={StyleSheet.absoluteFill}>
        <Rect x={x1} y={height * 0.56} width={colW} height={height * 0.13} color={primaryBar} />
        <Rect x={x2} y={height * 0.62} width={colW} height={height * 0.14} color={secondaryBar} />
        <Rect x={x1} y={height * 0.74} width={colW} height={height * 0.1} color={secondaryBar} />
        <Rect x={x2} y={height * 0.8} width={colW} height={height * 0.12} color={primaryBar} />
        <Path path={ribbon} style="stroke" strokeWidth={1.35} color={ribbonColor} />
      </Canvas>
    </View>
  );
}

/**
 * Iconic multi-layered rosette + 20-point geometric starburst framing the #1 Book Cover
 * on the Final Summary Story poster.
 */
export function WrappedStarburstFrame({
  size,
  outerColor,
  midColor,
  innerColor,
}: {
  size: number;
  outerColor: string;
  midColor: string;
  innerColor: string;
}) {
  const { midStar, innerStar, petals } = useMemo(() => {
    const c = size / 2;

    const buildStar = (points: number, outerR: number, innerR: number, rotateRad = 0) => {
      const p = Skia.Path.Make();
      const total = points * 2;
      for (let i = 0; i < total; i++) {
        const angle = (i * Math.PI) / points + rotateRad - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const x = c + Math.cos(angle) * r;
        const y = c + Math.sin(angle) * r;
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      p.close();
      return p;
    };

    const petalOffset = size * 0.21;
    const petalRadius = size * 0.265;
    const petalCenters = [
      { x: c - petalOffset, y: c - petalOffset },
      { x: c + petalOffset, y: c - petalOffset },
      { x: c - petalOffset, y: c + petalOffset },
      { x: c + petalOffset, y: c + petalOffset },
    ];

    return {
      petals: petalCenters.map((pt) => ({ ...pt, r: petalRadius })),
      midStar: buildStar(20, size * 0.49, size * 0.34),
      innerStar: buildStar(8, size * 0.45, size * 0.29, Math.PI / 8),
    };
  }, [size]);

  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Canvas style={{ width: size, height: size }}>
        {petals.map((petal, idx) => (
          <Circle key={idx} cx={petal.x} cy={petal.y} r={petal.r} color={outerColor} />
        ))}
        <Path path={midStar} color={midColor} />
        <Path path={innerStar} color={innerColor} />
      </Canvas>
    </View>
  );
}
