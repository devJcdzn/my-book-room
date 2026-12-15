import { useAppTheme } from '@/src/app-theme';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

export function paperSurfaceStyle(options?: {
  borderColor?: string;
  allowOverflow?: boolean;
}): ViewStyle {
  return {
    borderCurve: 'continuous',
    ...(options?.allowOverflow ? {} : { overflow: 'hidden' as const }),
    borderWidth: StyleSheet.hairlineWidth,
    ...(options?.borderColor ? { borderColor: options.borderColor } : {}),
  };
}

/**
 * Calm flat paper container pairing with `TactileCard` for grouped lists,
 * metadata blocks, and form sections holding embossed interactive controls.
 */
export function PaperSurface({
  children,
  isNight: nightOverride,
  backgroundColor,
  borderColor,
  radius = 20,
  allowOverflow = false,
  style,
}: {
  children: ReactNode;
  isNight?: boolean;
  backgroundColor?: string;
  borderColor?: string;
  radius?: number;
  allowOverflow?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, darkTheme, isNight: appNight } = useAppTheme();
  const night = nightOverride ?? appNight;
  const bg = backgroundColor ?? (night ? darkTheme.surface : colors.paper);
  const border = borderColor ?? (night ? darkTheme.border : colors.line);

  return (
    <View
      style={[
        { backgroundColor: bg, borderRadius: radius },
        paperSurfaceStyle({ borderColor: border, allowOverflow }),
        style,
      ]}
    >
      {children}
    </View>
  );
}
