import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { cropScanImage, faceLabels, type ScanImage } from '@/src/services/book-scan';

type Jacket = Record<'back' | 'spine' | 'cover', ScanImage>;

export function BookJacketSheet({ image, thickness, night, onClose, onApply }: {
  image: ScanImage;
  thickness: number;
  night: boolean;
  onClose: () => void;
  onApply: (faces: Jacket) => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const ratio = image.width / image.height;
  const half = Math.min(0.14, thickness / ratio / 2);
  const [bounds, setBounds] = useState([0.5 - half, 0.5 + half]);
  const [preview, setPreview] = useState<Jacket>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const drag = useRef({ x: 0, initial: 0, width: 1 });
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const paper = night ? darkTheme.surface : colors.paper;
  const move = (index: number, next: number) => {
    const gap = Math.max(2 / image.width, 0.01 / ratio);
    setBounds(([left, right]) => index === 0
      ? [Math.max(0.1, Math.min(right - gap, next)), right]
      : [left, Math.max(left + gap, Math.min(0.9, next))]);
  };
  const split = async () => {
    setBusy(true);
    setError(false);
    const crop = (a: number, b: number) => cropScanImage(image, [a, 0, b, 0, b, 1, a, 1]);
    try {
      const [left, right] = bounds.map(value => Math.round(value * image.width) / image.width);
      // Sequential crops limit peak memory for print-resolution artwork.
      const back = await crop(0, left);
      const spine = await crop(left, right);
      const cover = await crop(right, 1);
      setPreview({ back, spine, cover });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <LibrarySheet visible title="Capa aberta" height={Math.min(height * 0.87, 506)}
      onClose={() => { if (!busy) onClose(); }} backgroundColor={paper} textColor={ink} mutedColor={muted}>
      <View style={{ gap: 16 }}>
        <Text style={{ color: muted, lineHeight: 21 }}>
          {preview ? 'Confira os recortes. O corte das páginas será mantido.'
            : 'Arraste as duas guias até as bordas da lombada. A contracapa fica à esquerda e a capa à direita.'}
        </Text>
        {preview ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['back', 'spine', 'cover'] as const).map(key => (
              <View key={key} style={{ flex: key === 'spine' ? 0.55 : 1, gap: 6 }}>
                <Image source={preview[key].uri} contentFit="contain" style={{ height: 176 }} />
                <Text style={{ textAlign: 'center', color: ink, fontSize: 12 }}>{faceLabels[key]}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={{ paddingVertical: 22, width: '100%', maxWidth: 246 * ratio, alignSelf: 'center' }}
            onLayout={event => { drag.current.width = event.nativeEvent.layout.width; }}>
            <Image source={image.uri} contentFit="fill" style={{ width: '100%', aspectRatio: ratio }} />
            {bounds.map((value, index) => (
              <View key={index} pointerEvents="box-none" style={[styles.line, { left: `${value * 100}%` }]}>
                <View pointerEvents="none" style={styles.guide} />
                <View accessible accessibilityRole="adjustable" accessibilityLabel={index ? 'Borda direita' : 'Borda esquerda'}
                  accessibilityValue={{ text: (value * 100).toFixed(1) + '%' }}
                  accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                  onAccessibilityAction={({ nativeEvent }) => move(index, value + (nativeEvent.actionName === 'increment' ? 1 : -1) / image.width)}
                  onStartShouldSetResponder={() => !busy}
                  onResponderGrant={e => { drag.current.x = e.nativeEvent.pageX; drag.current.initial = value; }}
                  onResponderMove={e => move(index, drag.current.initial + (e.nativeEvent.pageX - drag.current.x) / drag.current.width)}
                  style={[styles.handle, index ? { bottom: 0 } : { top: 0 }]}>
                  <Ionicons name="swap-horizontal" color={colors.ink} size={19} />
                </View>
              </View>
            ))}
          </View>
        )}
        {error && <Text accessibilityRole="alert" style={{ color: muted }}>Não foi possível recortar a imagem. Tente novamente.</Text>}
        {preview && <PrimaryButton tone="secondary" isNight={night} label="Ajustar divisões" onPress={() => setPreview(undefined)} />}
        <PrimaryButton isNight={night} loading={busy} label={preview ? 'Usar as três faces' : 'Conferir recortes'}
          onPress={() => preview ? onApply(preview) : void split()} />
      </View>
    </LibrarySheet>
  );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  line: { position: 'absolute', top: 0, bottom: 0, width: 44, marginLeft: -22 },
  guide: { position: 'absolute', top: 22, bottom: 22, left: 21, width: 2, backgroundColor: colors.paper, boxShadow: '0 0 2px black' },
  handle: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: colors.paper,
    borderWidth: 1, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
}));
