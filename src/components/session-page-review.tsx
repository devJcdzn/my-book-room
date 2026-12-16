import { SegmentedTabs } from './segmented-tabs';
import { useAppTheme } from '@/src/app-theme';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { tactileReliefStyle } from '@/src/components/tactile-card';
import { controls, radii, typography } from '@/src/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const QUICK_STEPS = [5, 10, 25] as const;

export function ProgressUnitTabs({ percent, onChange }: { percent: boolean; onChange: (percent: boolean) => void }) {
  const { isNight } = useAppTheme();
  return <SegmentedTabs isNight={isNight} selected={percent ? 'percent' : 'pages'}
    items={[{ id: 'pages', label: 'Páginas' }, { id: 'percent', label: 'Porcentagem' }]}
    onSelect={unit => { if ((unit === 'percent') !== percent) onChange(unit === 'percent'); }} />;
}

export function SessionPageReview({ startingPage, totalPages, endingPage, onChange, percent, onUnitChange }: {
  percent?: boolean; onUnitChange?: (percent: boolean) => void;
  startingPage: number; totalPages: number; endingPage: string; onChange: (page: string) => void;
}) {
  const { reading: palette, isNight } = useAppTheme();
  const page = endingPage.trim() ? Number(endingPage) : NaN;
  const valid = Number.isInteger(page) && page >= startingPage && page <= totalPages;
  const baseProgress = totalPages > 0 ? Math.min(1, startingPage / totalPages) : 0;
  const progress = totalPages > 0 ? Math.min(1, (valid ? page : startingPage) / totalPages) : 0;
  const pagesRead = valid ? Math.max(0, page - startingPage) : 0;
  const isFinished = valid && totalPages > 0 && page >= totalPages;
  const fontSize = percent ? 44 : endingPage.length > 4 ? 40 : endingPage.length === 4 ? 48 : 58;

  const renderStepButton = (amount: -1 | 1) => {
    const next = Number.isInteger(page) ? Math.min(totalPages, Math.max(startingPage, page + amount)) : startingPage;
    const disabled = amount < 0 ? !(page > startingPage) : Number.isInteger(page) && page >= totalPages;
    return (
      <Pressable
        accessibilityLabel={percent ? (amount < 0 ? 'Diminuir porcentagem' : 'Aumentar porcentagem') : amount < 0 ? 'Diminuir página final' : 'Aumentar página final'}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          void Haptics.selectionAsync();
          onChange(String(next));
        }}
        style={({ pressed }) => [
          styles.step,
          { backgroundColor: palette.surfaceAlt },
          tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
          disabled && controls.buttonDisabled,
          pressed && controls.buttonPressed,
        ]}
      >
        <Ionicons color={palette.accent} name={amount < 0 ? 'remove' : 'add'} size={21} />
      </Pressable>
    );
  };

  return (
    <View style={styles.stage}>
      <Text accessibilityRole="header" style={[styles.prompt, { color: palette.muted }]}>Onde você parou?</Text>

      {onUnitChange && <View style={{ width: '100%' }}><ProgressUnitTabs percent={!!percent} onChange={onUnitChange} /></View>}
      <View style={styles.row}>
        {renderStepButton(-1)}
        <View style={styles.numberWrap}>
          <AppTextInput
            accessibilityHint="Digite onde parou"
            accessibilityLabel={percent ? 'Porcentagem final' : 'Página final'}
            invalid={!valid}
            keyboardAppearance={isNight ? 'dark' : 'light'}
            keyboardType="number-pad"
            maxLength={String(Math.max(1, totalPages)).length}
            onChangeText={(value) => onChange(value.replace(/\D/g, ''))}
            placeholder="—"
            placeholderTextColor={palette.muted}
            returnKeyType="done"
            selectionColor={palette.accent}
            selectTextOnFocus
            style={[styles.number, { fontSize, color: valid ? palette.text : palette.danger }]}
            value={endingPage}
          />
        </View>
        {percent && <Text style={{ fontSize: 24, color: palette.accent }}>%</Text>}
        {renderStepButton(1)}
      </View>

      {valid ? (
        <>
          {percent ? (
            <Text style={[styles.deltaLine, { color: palette.muted }]}>Você começou em {startingPage}%</Text>
          ) : isFinished ? (
            <Text style={[styles.deltaLine, styles.deltaHighlight, { color: palette.accent }]}>
              {pagesRead > 0
                ? `+${pagesRead} ${pagesRead === 1 ? 'página' : 'páginas'} · Última página do livro`
                : 'Última página do livro'}
            </Text>
          ) : pagesRead > 0 ? (
            <Text style={styles.deltaLine}>
              <Text style={[styles.deltaHighlight, { color: palette.accent }]}>
                +{pagesRead} {pagesRead === 1 ? 'página lida' : 'páginas lidas'}
              </Text>
              <Text style={{ color: palette.muted }}> · {Math.round(progress * 100)}% do livro</Text>
            </Text>
          ) : (
            <Text style={[styles.deltaLine, { color: palette.muted }]}>
              Início na pág. {startingPage} · {Math.round(progress * 100)}% do livro
            </Text>
          )}

          {!percent && totalPages > startingPage && (
            <View style={styles.chipsRow}>
              {QUICK_STEPS.map((delta) => {
                const base = Number.isInteger(page) ? Math.min(totalPages, Math.max(startingPage, page)) : startingPage;
                const target = Math.min(totalPages, base + delta);
                const disabled = base >= totalPages || target === base;
                return (
                  <Pressable
                    key={delta}
                    accessibilityLabel={`Avançar ${delta} páginas`}
                    accessibilityRole="button"
                    accessibilityState={{ disabled }}
                    disabled={disabled}
                    hitSlop={6}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      onChange(String(target));
                    }}
                    style={({ pressed }) => [
                      styles.chip,
                      { backgroundColor: palette.surfaceAlt },
                      tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
                      disabled && controls.buttonDisabled,
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Text style={[styles.chipText, { color: palette.text }]}>+{delta}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <View style={styles.progressBlock}>
            <View style={[styles.track, { backgroundColor: palette.surfaceAlt }]}>
              <View style={[styles.fill, { backgroundColor: palette.accent, width: `${progress * 100}%` }]} />
              <View style={[styles.baseFill, { backgroundColor: palette.muted, width: `${baseProgress * 100}%` }]} />
            </View>
            {!percent && <View style={styles.range}>
              <Text style={[styles.rangeText, { color: palette.muted }]}>
                {pagesRead > 0 ? `Pág. ${startingPage} → ${page}` : `Pág. ${startingPage}`}
              </Text>
              <Text style={[styles.rangeText, { color: palette.muted }]}>{page} de {totalPages}</Text>
            </View>}
          </View>
        </>
      ) : (
        <FieldError isNight={isNight} message={percent ? `Informe um valor entre ${startingPage}% e 100%.` : `Use uma página entre ${startingPage} e ${totalPages}.`} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 4,
  },
  prompt: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  row: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  numberWrap: {
    flex: 1,
    maxWidth: 176,
    height: 68,
    minHeight: 68,
    justifyContent: 'center',
  },
  number: {
    width: '100%',
    height: 68,
    minHeight: 68,
    fontFamily: typography.editorial,
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 4,
    textAlign: 'center',
  },
  step: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deltaLine: {
    fontSize: 14,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  deltaHighlight: {
    fontWeight: '600',
  },
  chipsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  chip: {
    height: 36,
    minWidth: 56,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressBlock: {
    width: '100%',
    gap: 7,
    marginTop: 4,
  },
  track: {
    position: 'relative',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 2,
  },
  baseFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    opacity: 0.4,
    borderRadius: 2,
  },
  range: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  rangeText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
