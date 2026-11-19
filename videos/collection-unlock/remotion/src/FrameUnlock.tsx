import { AbsoluteFill, Img, interpolate, Easing, staticFile, useCurrentFrame } from 'remotion';

export const FrameUnlock = ({ dark = false }: { dark?: boolean }) => {
  const frame = useCurrentFrame();
  const easing = Easing.bezier(0.23, 1, 0.32, 1);
  const progress = interpolate(frame, [0, 24], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing });
  const shine = interpolate(frame, [20, 48], [-180, 460], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ backgroundColor: dark ? '#24211F' : '#F6EFE5', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ position: 'absolute', width: 270, height: 270, borderRadius: '50%', backgroundColor: dark ? '#364137' : '#E0E5DA',
      opacity: progress * 0.8, transform: `scale(${0.95 + progress * 0.05})` }} />
    <div style={{ position: 'relative', width: 280, height: 280, overflow: 'hidden',
      opacity: progress, transform: `translateY(${12 * (1 - progress)}px) scale(${0.95 + progress * 0.05})` }}>
      <Img src={staticFile('onboarding-frame.webp')} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      <div style={{ position: 'absolute', top: 0, bottom: 0, width: 24, backgroundColor: '#FFFFFF', opacity: frame > 20 && frame < 49 ? 0.22 : 0,
        transform: `translateX(${shine}px) rotate(20deg)` }} />
    </div>
  </AbsoluteFill>;
};
