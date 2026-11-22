import { Image } from 'expo-image';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { nooklyWordmark } from '@/src/theme';

const NOOKLY_MONO_LOGO = require('@/assets/images/android-icon-monochrome.png');

export function NooklyWatermark({
  color,
  mutedColor,
  size = 15,
  showDomain = false,
  opacity = 0.88,
  style,
}: {
  color: string;
  mutedColor?: string;
  size?: number;
  showDomain?: boolean;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}) {
  // The monochrome icon sits inside an adaptive safe zone (~64% visual height),
  // so ~1.62x optically matches the lowercase wordmark height.
  const iconSize = Math.round(size * 1.62);

  return (
    <View style={[styles.container, showDomain && styles.spaceBetween, style]}>
      <View style={[styles.lockup, { opacity }]}>
        <Image
          source={NOOKLY_MONO_LOGO}
          tintColor={color}
          contentFit="contain"
          style={{ width: iconSize, height: iconSize }}
        />
        <Text
          allowFontScaling={false}
          style={{
            color,
            fontSize: size,
            lineHeight: Math.round(size * 1.2),
            fontWeight: nooklyWordmark.fontWeight,
            letterSpacing: size * nooklyWordmark.tracking,
          }}
        >
          nookly
        </Text>
      </View>
      {showDomain ? (
        <Text
          allowFontScaling={false}
          style={{
            color: mutedColor ?? color,
            fontSize: Math.max(10, Math.round(size * 0.68)),
            opacity: mutedColor ? 1 : 0.72,
          }}
        >
          nooklyapp.site
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spaceBetween: {
    width: '100%',
    justifyContent: 'space-between',
  },
  lockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
