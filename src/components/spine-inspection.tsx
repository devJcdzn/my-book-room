import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

export function SpineInspection({ uri }: { uri: string }) {
  const [width, setWidth] = useState(0);
  const [size, setSize] = useState<{ uri: string; aspect: number }>();
  const aspect = size?.uri === uri ? size.aspect : 0.12;
  const height = Math.min(160, Math.max(48, width * aspect));

  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={{ height, alignItems: 'center', justifyContent: 'center' }}>
      {width > 0 && <Image source={uri} recyclingKey={uri} contentFit="contain"
        onLoad={({ source }) => {
          if (source.width > 0 && source.height > 0) setSize({ uri, aspect: source.width / source.height });
        }}
        style={[StyleSheet.absoluteFill, {
          width: height, height: width, left: (width - height) / 2,
          top: (height - width) / 2, transform: [{ rotate: '90deg' }],
        }]} />}
    </View>
  );
}
