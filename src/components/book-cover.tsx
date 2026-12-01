import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { useLibraryStore } from '@/src/store/library-store';
import type { BookArtwork } from '@/src/types/book-artwork';
import { Image } from 'expo-image';
import { useState, type PropsWithChildren } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

type Props = PropsWithChildren<{
  bookId?: string;
  color: string;
  coverUrl?: string;
  artwork?: BookArtwork;
  style?: StyleProp<ViewStyle>;
  onImageAspect?: (aspect: number) => void;
  instant?: boolean;
}>;

export function BookCover({ bookId, children, color, coverUrl, artwork, style, onImageAspect, instant = false }: Props) {
  const storeBook = useLibraryStore((state) =>
    bookId ? state.books.find((item) => item.id === bookId) : undefined,
  );
  const resolvedArtwork = artwork ?? storeBook?.artwork;
  const resolvedCoverUrl = coverUrl ?? storeBook?.coverUrl;
  const primaryUri = useBookCoverUri({ coverUrl: resolvedCoverUrl, artwork: resolvedArtwork });
  const [failedUri, setFailedUri] = useState<string>();

  const hasScannedCover = Boolean(resolvedArtwork?.faces.cover);
  const uri = primaryUri && primaryUri !== failedUri
    ? primaryUri
    : resolvedCoverUrl && resolvedCoverUrl !== failedUri
      ? resolvedCoverUrl
      : undefined;
  const showingScanned = Boolean(hasScannedCover && uri && uri !== resolvedCoverUrl);

  return (
    <View style={[styles.container, { backgroundColor: showingScanned ? 'transparent' : color }, style]}>
      {uri ? (
        <Image
          cachePolicy="memory-disk"
          contentFit={showingScanned || onImageAspect ? 'contain' : 'cover'}
          onLoad={({ source }) => {
            if (source.width > 0 && source.height > 0) onImageAspect?.(source.width / source.height);
          }}
          onError={() => setFailedUri(uri)}
          recyclingKey={uri}
          source={uri}
          style={StyleSheet.absoluteFill}
          transition={instant ? 0 : 120}
        />
      ) : null}
      {!uri && children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden' },
});
