import { useState } from 'react';
import { Keyboard, View, useWindowDimensions } from 'react-native';

import { DiaryEntryForm } from '@/src/components/diary-entry-form';
import { LibrarySheet } from '@/src/components/library-sheet';
import { colors, darkTheme } from '@/src/theme';
import { READING_NOTE_COLORS } from '@/src/utils/reading-note';

export function ReadingMemorySheet({ bookId, visible, isNight, onClose }: {
  bookId: string; visible: boolean; isNight: boolean; onClose: () => void;
}) {
  const { height } = useWindowDimensions();
  const [formVersion, setFormVersion] = useState(0);
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };

  return (
    <DiaryEntryForm key={formVersion} bookId={bookId} initialColor={READING_NOTE_COLORS[0]} onSaved={close}
      renderSheet={(fields, footer) => (
        <LibrarySheet title="Nova memória" visible={visible} height={height * 0.86} hasForm
          onClose={close} onDismiss={() => setFormVersion(value => value + 1)}
          backgroundColor={isNight ? darkTheme.surface : colors.paper}
          textColor={isNight ? darkTheme.text : colors.ink} mutedColor={isNight ? darkTheme.textMuted : colors.muted}
          footer={<View style={{ paddingTop: 8 }}>{footer}</View>}>
          <View style={{ gap: 16 }}>{fields}</View>
        </LibrarySheet>
      )} />
  );
}
