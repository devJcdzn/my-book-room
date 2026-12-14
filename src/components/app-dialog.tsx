import { useAppTheme } from '@/src/app-theme';
import { TransitionModal } from '@/src/components/transition-modal';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { create } from 'zustand';

import { controls, typography } from '@/src/theme';

type DialogAction = {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
  selected?: boolean;
  opensMenu?: boolean;
};

type Dialog = {
  title: string;
  message?: string;
  actions: DialogAction[];
  dismissible: boolean;
  menu?: boolean;
};

const useDialog = create<{ current: Dialog | null }>(() => ({ current: null }));

export function useHasActiveAppDialog() {
  return useDialog((state) => state.current !== null);
}

export function showAlert(
  title: string,
  message?: string,
  actions: DialogAction[] = [{ text: 'OK' }],
  options?: { cancelable?: boolean },
) {
  useDialog.setState({ current: { title, message, actions, dismissible: options?.cancelable ?? false } });
}

export function showMenu(title: string, actions: DialogAction[]) {
  useDialog.setState({ current: {
    title, menu: true, dismissible: true,
    actions: [...actions, { text: 'Fechar', style: 'cancel' }],
  } });
}

export function AppDialog({ enabled = true }: { enabled?: boolean }) {
  const { palette, colors, darkTheme, isNight } = useAppTheme();
  const dialog = useDialog(state => state.current);
  const paper = isNight ? darkTheme.surface : colors.paper;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const line = isNight ? darkTheme.border : colors.line;
  const accent = isNight ? darkTheme.accent : colors.terracottaDark;
  const danger = isNight ? darkTheme.danger : colors.danger;
  const cardShadow = isNight ? '0 10px 28px rgba(0, 0, 0, 0.42)' : '0 10px 28px rgba(32, 20, 14, 0.16)';

  if (!enabled || !dialog) return null;

  const select = (action?: DialogAction) => {
    if (useDialog.getState().current !== dialog) return;
    useDialog.setState({ current: null });
    action?.onPress?.();
  };
  const cancel = () => {
    if (dialog.dismissible) select(dialog.actions.find(action => action.style === 'cancel'));
  };
  const primary = dialog.actions.find(action => !action.style || action.style === 'default')
    ?? dialog.actions.find(action => action.style === 'destructive');
  const actions = [
    ...dialog.actions.filter(action => action.style !== 'cancel'),
    ...dialog.actions.filter(action => action.style === 'cancel'),
  ];

  return (
    <TransitionModal transparent visible onRequestClose={cancel} statusBarTranslucent>
      <View style={styles.overlay} accessibilityViewIsModal>
        <Pressable accessible={false} onPress={cancel} style={StyleSheet.absoluteFill} />
        <View style={[styles.card, { backgroundColor: paper, borderColor: line, boxShadow: cardShadow }]}>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <View style={[styles.header, { borderBottomColor: line }]}>
              <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>{dialog.title}</Text>
              {dialog.message ? <Text style={[styles.message, { color: muted }]}>{dialog.message}</Text> : null}
            </View>
            <View style={styles.actions}>
              {actions.map((action, index) => {
                const prominent = !dialog.menu && action === primary;
                const destructive = action.style === 'destructive';
                const quiet = action.style === 'cancel';
                const fill = destructive ? danger : isNight ? darkTheme.primary : palette ? colors.terracotta : colors.ink;
                const labelColor = prominent
                  ? (isNight ? darkTheme.actionText : colors.white)
                  : destructive ? danger : quiet ? (isNight ? darkTheme.textMuted : colors.inkSoft) : ink;
                const backgroundColor = prominent
                  ? fill
                  : quiet
                    ? (isNight ? darkTheme.surfaceElevated : colors.softFill)
                    : action.selected
                      ? (isNight ? darkTheme.selection : colors.terracottaSoft)
                      : isNight ? darkTheme.surfaceElevated : colors.softFill;
                const borderColor = prominent
                  ? (isNight ? 'rgba(0, 0, 0, 0.34)' : 'rgba(20, 14, 10, 0.22)')
                  : action.selected ? accent : line;
                return (
                  <Pressable
                    key={index}
                    accessibilityRole="button"
                    accessibilityState={action.selected === undefined ? undefined : { selected: action.selected }}
                    onPress={() => select(action)}
                    style={({ pressed }) => [
                      styles.action,
                      (!dialog.menu || quiet) && styles.centeredAction,
                      {
                        backgroundColor,
                        borderColor,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderBottomWidth: prominent ? 2 : StyleSheet.hairlineWidth,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.label, { color: labelColor }]}>{action.text}</Text>
                    {action.selected || action.opensMenu ? (
                      <Ionicons name={action.selected ? 'checkmark' : 'chevron-forward'} size={18} color={accent} accessible={false} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(22, 18, 15, 0.46)' },
  card: { width: '100%', maxWidth: 352, maxHeight: '85%', borderRadius: 24, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  content: { padding: 22, gap: 14 },
  header: { gap: 6, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontFamily: typography.editorial, fontSize: 24, lineHeight: 31 },
  message: { fontSize: 15, lineHeight: 22 },
  actions: { gap: 8 },
  action: { ...controls.button, borderRadius: 14, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, gap: 8 },
  centeredAction: { justifyContent: 'center' },
  label: { ...controls.buttonText, fontWeight: '600', flexShrink: 1 },
  pressed: { opacity: 0.86, transform: [{ translateY: 1 }] },
});
