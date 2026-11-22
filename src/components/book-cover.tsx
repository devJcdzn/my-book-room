import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import type { BookArtwork } from '@/src/types/book-artwork';
import { Image } from 'expo-image';
import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

type Props = PropsWithChildren<{
  color: string;
  coverUrl?: string;
  artwork?: BookArtwork;
  style?: StyleProp<ViewStyle>;
  onImageAspect?: (aspect: number) => void;
}>;

export function BookCover({ children, color, coverUrl, artwork, style, onImageAspect }: Props) {
  const uri = useBookCoverUri({ coverUrl, artwork });
  return (
    <View style={[styles.container, { backgroundColor: uri && artwork?.faces.cover ? 'transparent' : color }, style]}>
      {uri ? (
        <Image
          cachePolicy="memory-disk"
          contentFit={artwork?.faces.cover || onImageAspect ? 'contain' : 'cover'}
          onLoad={({ source }) => {
            if (source.width > 0 && source.height > 0) onImageAspect?.(source.width / source.height);
          }}
          recyclingKey={uri}
          source={uri}
          style={StyleSheet.absoluteFill}
          transition={120}
        />
      ) : null}
      {(!artwork?.faces.cover || !uri) && children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden' },
});
