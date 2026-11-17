import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { controls, radii, typography } from '@/src/theme';
import { getReadingControlsPalette } from '@/src/utils/reading-session';

export function SessionPageReview({ startingPage, totalPages, endingPage, onChange, isNight }: {
  startingPage: number; totalPages: number; endingPage: string; onChange: (page: string) => void; isNight: boolean;
}) {
  const palette = getReadingControlsPalette(isNight);
  const parsedEndingPage = endingPage.trim() ? Number(endingPage) : NaN;
  const isPageValid = Number.isInteger(parsedEndingPage) && parsedEndingPage >= startingPage && parsedEndingPage <= totalPages;
  const canDecrementPage = Number.isInteger(parsedEndingPage) && parsedEndingPage > startingPage;
  const canIncrementPage = Number.isInteger(parsedEndingPage) && parsedEndingPage < totalPages;
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: palette.text }]}>Páginas</Text>
      <View style={[styles.pagePanel, { backgroundColor: palette.surface }]}>
        <View style={styles.pageColumn}>
          <Text style={{ color: palette.muted }}>Comecei na</Text>
          <Text style={[styles.pageNumber, { color: palette.text }]}>{startingPage}</Text>
        </View>
        <View style={[styles.pageColumn, { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: palette.border }]}>
          <Text style={{ color: palette.muted }}>Parei na</Text>
          <AppTextInput
            accessibilityLabel="Página final"
            keyboardAppearance={isNight ? 'dark' : 'light'}
            keyboardType="number-pad"
            maxLength={String(totalPages).length}
            onChangeText={(value) => onChange(value.replace(/\D/g, ''))}
            selectTextOnFocus
            selectionColor={palette.accent}
            returnKeyType="done"
            style={[styles.pageNumber, { color: palette.text }]}
            value={endingPage}
          />
          <View style={styles.pageSteps}>
            {([-1, 1] as const).map(amount => {
              const disabled = amount < 0 ? !canDecrementPage : !canIncrementPage;
              return (
                <Pressable
                  key={amount}
                  accessibilityRole="button"
                  accessibilityLabel={amount < 0 ? 'Diminuir página final' : 'Aumentar página final'}
                  disabled={disabled}
                  onPress={() => onChange(String(Math.min(totalPages, Math.max(startingPage, parsedEndingPage + amount))))}
                  style={({ pressed }) => [styles.pageStep, { backgroundColor: palette.surfaceAlt }, disabled && styles.disabled, pressed && styles.pressed]}
                >
                  <Ionicons color={palette.accent} name={amount < 0 ? 'remove' : 'add'} size={21} />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      <FieldError isNight={isNight} message={!isPageValid ? `Use uma página entre ${startingPage} e ${totalPages}.` : undefined} />
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: { gap: 10 },
  fieldLabel: { fontFamily: typography.editorial, fontSize: 18, lineHeight: 24 },
  pagePanel: { flexDirection: 'row', paddingVertical: 16, borderRadius: radii.large, borderCurve: 'continuous' },
  pageColumn: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 6 },
  pageNumber: { minWidth: 80, minHeight: 54, paddingVertical: 2, fontFamily: typography.editorial, fontSize: 36, textAlign: 'center', fontVariant: ['tabular-nums'] },
  pageSteps: { flexDirection: 'row', gap: 14 },
  pageStep: { ...controls.iconButton },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
});
