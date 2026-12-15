import { createPicture, Fill, Group, LinearGradient, Oval, PaintStyle, Picture, RadialGradient, Skia, vec, type SkPicture } from '@shopify/react-native-skia';
import { memo, useEffect, useMemo } from 'react';
import { useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import type { SceneAmbience } from '@/src/types/ambience';
import { type gardenTransformAt, projectRoomPoint } from '@/src/types/isometric-projection';
import { gardenPalettes } from './garden-palette';

// Local vector atlas. One room is six drawing units of 100, independent of furniture capacity.
function artwork(phase: SceneAmbience) {
  const p = gardenPalettes[phase];
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  function ink(color: string, opacity = 1) {
    paint.setColor(Skia.Color(color));
    paint.setAlphaf(opacity);
    return paint;
  }
  function sprite(layers: [string, string][]) {
    return createPicture(canvas => {
      for (const [color, d] of layers) {
        const path = Skia.Path.MakeFromSVGString(d);
        if (path) canvas.drawPath(path, ink(color));
      }
    }, Skia.XYWHRect(-100, -240, 200, 280));
  }
  const tuft = sprite([
    [p.shade, 'M-10 0Q-12 -6 -16 -9Q-9 -9 -6 -5Q-7 -13 -2 -17L1 -6Q6 -13 13 -12L8 0Z'],
    [p.light, 'M-9 1L-13 -8L-4 -2L-3 -13L0 -3L10 -10L6 1Z'],
  ]);
  const flower = sprite([
    [p.leaf, 'M0 0Q-10 0 -10 -8L-1 -3L-2 -15H0V-5L8 -9Q8 -2 0 0'],
    [p.flower, 'M-4 -17C-7 -24 1 -25 2 -20C9 -23 10 -15 5 -15C9 -10 1 -8 0 -13C-4 -8 -9 -12 -6 -15C-13 -17 -8 -22 -4 -17'],
    [phase === 'night' ? '#75908D' : '#FFE9A8', 'M-3 -17a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0'],
  ]);
  const stone = sprite([
    [p.shade, 'M-29 0Q-33 -6 -12 -13Q-5 -17 21 -8Q36 -3 27 5L10 15Q4 19 -25 7Z'],
    [p.stone, 'M-27 -2Q-27 -7 -10 -12Q-3 -14 23 -6Q32 -3 25 1L9 11Q5 14 -24 3Z'],
  ]);
  const foliage: [string, string][] = [
    [p.shade, 'M-60 -8Q-80 -14 -68 -32Q-78 -51 -58 -58Q-60 -77 -38 -76Q-31 -96 -12 -86Q2 -103 17 -85Q38 -95 45 -72Q68 -72 65 -52Q82 -43 70 -26Q75 -9 56 -8Q48 6 29 -1Q12 11 -2 1Q-19 10 -32 0Q-53 5 -60 -8'],
    [p.leaf, 'M-57 -13Q-75 -17 -64 -33Q-76 -51 -55 -55Q-56 -76 -35 -72Q-31 -92 -11 -81Q1 -99 16 -81Q36 -92 41 -69Q66 -69 61 -50Q80 -42 64 -27Q62 -11 44 -19Q34 -6 20 -17Q0 -4 -10 -17Q-30 -5 -37 -19Q-51 -8 -57 -13'],
    [p.light, 'M-64 -37Q-68 -50 -51 -54Q-54 -72 -32 -67Q-28 -87 -10 -77Q5 -94 14 -77Q33 -83 37 -68Q20 -73 14 -57Q-5 -66 -13 -49Q-31 -57 -38 -40Q-52 -48 -64 -37'],
  ];
  foliage.push(
    [p.light, 'M-25 -34q-6 -9 -11 -3q4 7 11 3M-23 -35q1 -10 9 -9q0 7 -9 9M30 -46q7 -11 12 -5q-4 7 -12 5M11 -26q-8 -10 -12 -4q4 6 12 4'],
    [p.shade, 'M45 -31q2 -10 10 -8q-2 8 -10 8M43 -31q-5 -10 -10 -4q3 5 10 4M-47 -24q-6 -8 -11 -3q5 6 11 3'],
  );
  const bush = sprite(foliage);
  const tree = createPicture(c => {
    c.drawPath(Skia.Path.MakeFromSVGString('M-25 0Q-1 -13 -10 -56L-46 -98L-32 -99L-4 -77L9 -125L19 -111L12 -69L42 -90L13 -54Q4 -19 22 1L6 -3L-3 6L-9 -3Z')!, ink(p.bark));
    c.drawPath(Skia.Path.MakeFromSVGString('M-18 0Q0 -14 -4 -65L2 -83Q-2 -8 9 -2L-1 2L-6 -4Z')!, ink(p.shade, .45));
    c.translate(0, -75);
    c.drawPicture(bush);
    c.translate(30, -28);
    c.scale(.74, .8);
    c.drawPicture(bush);
    c.translate(-64, -15);
    c.scale(1.08, 1.21);
    c.drawPicture(bush);
  }, Skia.XYWHRect(-100, -220, 200, 240));

  const ground = createPicture(c => {
    let seed = 391;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const grid = Skia.PathBuilder.Make();
    for (let i = -40; i <= 40; i++) {
      grid.moveTo(-2000, i * 50 - 975).lineTo(2000, i * 50 + 1025);
      grid.moveTo(-2000, i * 50 + 1025).lineTo(2000, i * 50 - 975);
    }
    const line = Skia.Paint();
    line.setColor(Skia.Color(p.shade));
    line.setAlphaf(.22);
    line.setStyle(PaintStyle.Stroke);
    line.setStrokeWidth(1.1);
    line.setAntiAlias(true);
    c.drawPath(grid.detach(), line);
    function stamp(pic: SkPicture, x: number, y: number, scale: number) {
      c.save();
      c.translate(x, y);
      c.scale(scale, scale);
      c.drawPicture(pic);
      c.restore();
    }
    const diamond = Skia.Path.MakeFromSVGString('M-50 0L0 -25L50 0L0 25Z')!;
    for (let row = -26; row <= 26; row++) {
      for (let col = -5; col <= 5; col++) {
        const x = col * 100 + (row % 2) * 50;
        const y = row * 25;
        if (Math.abs(x) + Math.abs(y) * 2 < 340) continue;
        const r = random();
        if (r < .19) {
          c.save();
          c.translate(x, y);
          c.drawPath(diamond, ink(r < .08 ? p.shade : p.flower, .09));
          c.restore();
        }
        if (r < .26) stamp(tuft, x + random() * 38 - 19, y + 8, .36 + random() * .34);
        if (r < .028) {
          for (let i = 0; i < 5; i++) stamp(flower, x + random() * 50 - 25, y + random() * 20 - 8, .48 + random() * .34);
        }
        if (phase === 'night' && r > .948) {
          for (const radius of [9, 6, 4, 1.6]) c.drawCircle(x, y, radius, ink('#FFEBA0', radius < 2 ? 1 : .055));
        }
      }
    }
    const shadow = Skia.Path.MakeFromSVGString('M-300 0L0 -150L300 0L0 150Z')!;
    c.save();
    c.translate(phase === 'sunset' ? 23 : 3, phase === 'sunset' ? 25 : 14);
    c.drawPath(shadow, ink(p.shade, .38));
    c.restore();
    for (let i = 0; i < 8; i++) {
      const x = -141 - i * 28;
      const y = 115 + i * 14;
      stamp(stone, x, y, i % 3 ? .64 : .87);
      if (i % 3 !== 0) stamp(stone, x + 23, y + 11, .4);
    }
    for (const [x, y] of [[97, 136], [196, -224], [-144, -278]]) {
      for (let i = 0; i < 9; i++) stamp(flower, x + i * 6, y - i * 3 + random() * 14, .6 + random() * .35);
    }
  }, Skia.XYWHRect(-2000, -2000, 4000, 4000));
  return { ground, tree, bush };
}

const plants = [
  [-10.4, -4.7, 1], [-5.8, -11, 1.15], [-7.6, -2.1, .5], [-2.4, -8, .52],
  [2.9, 6.6, .52], [6.3, 2.9, .55], [5, 11, 1.1], [11.4, 6, 1.24],
];

type Transform = ReturnType<typeof gardenTransformAt>;
type Props = {
  width: number; height: number; phase: SceneAmbience; rotation?: SharedValue<number>;
  transform: Transform | SharedValue<Transform>;
  reduced?: boolean;
};

function GardenPlant({ plant, art, rotation, shade, sunset }: {
  plant: number[]; art: SkPicture; rotation?: SharedValue<number>; shade: string; sunset: boolean;
}) {
  const [x, z, size] = plant;
  const transform = useDerivedValue(() => {
    const anchor = projectRoomPoint({ x, y: 0, z }, { width: 0, height: 0 }, 100,
      { x: 0, y: 0, zoom: 1, rotation: rotation?.get() ?? 0 });
    return [{ translateX: anchor.x }, { translateY: anchor.y }, { scale: size }];
  });
  return <Group transform={transform}>
    <Oval x={-68} y={-12} width={sunset ? 210 : 140} height={30} color={shade} opacity={.34} />
    <Picture picture={art} />
  </Group>;
}

export const RoomGarden = memo(function RoomGarden({ width, height, phase, rotation, transform, reduced }: Props) {
  const art = useMemo(() => {
    try {
      return artwork(phase);
    } catch (error) {
      if (__DEV__) console.warn('Jardim indisponível', error);
      return null;
    }
  }, [phase]);
  const palette = gardenPalettes[phase];
  const grass = useSharedValue(palette.grass);
  const edge = useSharedValue(palette.edge);
  useEffect(() => {
    const timing = { duration: reduced ? 0 : 320 };
    grass.set(withTiming(palette.grass, timing));
    edge.set(withTiming(palette.edge, timing));
  }, [grass, edge, palette, reduced]);
  const groundTransform = useDerivedValue(() => [
    { scaleY: .5 }, { rotate: -(rotation?.get() ?? 0) }, { scaleY: 2 },
  ]);
  const light = useDerivedValue(() => [grass.get(), edge.get()]);
  return <>
    <Fill><RadialGradient c={vec(width * .28, height * .43)} r={height * .7} colors={light} /></Fill>
    {art && <Group transform={transform}>
      <Group transform={groundTransform}>
        <Picture picture={art.ground} />
      </Group>
      {plants.map((plant, i) => <GardenPlant key={i} plant={plant} rotation={rotation}
        art={plant[2] >= 1 ? art.tree : art.bush} shade={palette.shade} sunset={phase === 'sunset'} />)}
    </Group>}
    <Fill><LinearGradient start={vec(0, 0)} end={vec(0, height)}
      colors={['#0B1918C9', '#0B1918A8', '#0B191800', '#0B191800', '#0B191883']} positions={[0, .14, .29, .65, 1]} /></Fill>
  </>;
});
