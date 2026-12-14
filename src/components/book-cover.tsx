import { coverSize, type CoverSize } from '@/src/utils/cover-quality';
import { useAdaptiveCover, useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { isbnCover } from '@/src/services/shared-room-hub';
import { useLibraryStore } from '@/src/store/library-store';
import type { BookArtwork } from '@/src/types/book-artwork';
import { Image } from 'expo-image';
import { useState, type PropsWithChildren } from 'react';
import { PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

type Props = PropsWithChildren<{
  bookId?: string;
  color: string;
  coverUrl?: string;
  isbn?: string;
  artwork?: BookArtwork;
  style?: StyleProp<ViewStyle>;
  onImageAspect?: (aspect: number) => void;
  instant?: boolean;
  quality?: CoverSize;
}>;

export function BookCover({ bookId, children, color, coverUrl, isbn, artwork, style, quality, onImageAspect, instant = false }: Props) {
  const storeBook = useLibraryStore((state) =>
    bookId ? state.books.find((item) => item.id === bookId) : undefined,
  );
  const resolvedArtwork = artwork ?? storeBook?.artwork;
  const resolvedCoverUrl = coverUrl ?? storeBook?.coverUrl;
  const primaryUri = useBookCoverUri({ coverUrl: resolvedCoverUrl, artwork: resolvedArtwork });
  const [measured, setMeasured] = useState<CoverSize>();
  const styleWidth = StyleSheet.flatten(style)?.width;
  const fixedSize = quality ?? (typeof styleWidth === 'number'
    ? coverSize(PixelRatio.getPixelSizeForLayoutSize(styleWidth))
    : undefined);
  const preferred = useAdaptiveCover(primaryUri, fixedSize ?? measured);
  const [failed, setFailed] = useState<string[]>([]);
  const hasScannedCover = Boolean(resolvedArtwork?.faces.cover);
  const uri = preferred && failed.includes(preferred)
    ? [primaryUri, resolvedCoverUrl, isbnCover(isbn ?? storeBook?.isbn)].find(candidate => candidate && !failed.includes(candidate))
    : preferred;
  const showingScanned = Boolean(hasScannedCover && uri && uri === primaryUri && uri !== resolvedCoverUrl);

  return (
    <View
      onLayout={fixedSize ? undefined : event => setMeasured(coverSize(PixelRatio.getPixelSizeForLayoutSize(event.nativeEvent.layout.width)))}
      style={[styles.container, { backgroundColor: showingScanned ? 'transparent' : color }, style]}>
      {uri ? (
        <Image
          cachePolicy="memory-disk"
          contentFit={showingScanned || onImageAspect ? 'contain' : 'cover'}
          onLoad={onImageAspect ? ({ source }) => {
            if (source.width > 0 && source.height > 0) onImageAspect(source.width / source.height);
          } : undefined}
          onError={() => setFailed(previous => previous.includes(uri) ? previous : [...previous.slice(-3), uri])}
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
