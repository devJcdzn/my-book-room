import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { controls, radii, typography } from '@/src/theme';

export function SessionPageReview({ startingPage, totalPages, endingPage, onChange }: {
  startingPage: number; totalPages: number; endingPage: string; onChange: (page: string) => void;
}) {
  const { reading: palette, isNight } = useAppTheme();
  const page = endingPage.trim() ? Number(endingPage) : NaN;
  const valid = Number.isInteger(page) && page >= startingPage && page <= totalPages;
  const progress = totalPages > 0 ? (valid ? page : startingPage) / totalPages : 0;
  const step = (amount: number) => {
    const next = Number.isInteger(page) ? Math.min(totalPages, Math.max(startingPage, page + amount)) : startingPage;
    const disabled = amount < 0 ? !(page > startingPage) : page >= totalPages;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={amount < 0 ? 'Diminuir página final' : 'Aumentar página final'}
        disabled={disabled} accessibilityState={{ disabled }} onPress={() => onChange(String(next))}
        style={({ pressed }) => [styles.step, { backgroundColor: palette.surfaceAlt }, disabled && controls.buttonDisabled, pressed && controls.buttonPressed]}>
        <Ionicons color={palette.accent} name={amount < 0 ? 'remove' : 'add'} size={24} />
      </Pressable>
    );
  };

  return (
    <View style={[styles.panel, { backgroundColor: palette.surface }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>Onde você parou?</Text>
      <View style={styles.row}>
        {step(-1)}
        <AppTextInput accessibilityLabel="Página final" accessibilityHint="Digite a página onde parou"
          keyboardAppearance={isNight ? 'dark' : 'light'} keyboardType="number-pad"
          maxLength={String(totalPages).length} onChangeText={value => onChange(value.replace(/\D/g, ''))}
          invalid={!valid} selectTextOnFocus selectionColor={palette.accent} returnKeyType="done"
          placeholder="—" style={[styles.number, { fontSize: endingPage.length > 4 ? 28 : endingPage.length === 4 ? 34 : 42, color: palette.accent, borderColor: valid ? palette.inputBorder : palette.danger }]} value={endingPage} />
        {step(1)}
      </View>
      {valid ? <>
        <View style={[styles.track, { backgroundColor: palette.surfaceAlt }]}>
          <View style={[styles.fill, { backgroundColor: palette.accent, width: `${progress * 100}%` }]} />
        </View>
        <View style={styles.range}>
          <Text style={{ color: palette.muted }}>Início na pág. {startingPage}</Text>
          <Text style={{ color: palette.muted }}>{page} de {totalPages}</Text>
        </View>
      </> : <FieldError isNight={isNight} message={`Use uma página entre ${startingPage} e ${totalPages}.`} />}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 18, gap: 12, borderRadius: radii.large, borderCurve: 'continuous' },
  heading: { fontFamily: typography.editorial, fontSize: 22, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  number: { flex: 1, maxWidth: 156, minHeight: 68, fontFamily: typography.editorial, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 0, paddingHorizontal: 0, textAlign: 'center' },
  step: { ...controls.iconButton, width: 48, height: 48, borderRadius: 24 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  range: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
});
