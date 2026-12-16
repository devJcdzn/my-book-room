import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

export function useKeyboardVisible() {
  const [visible, setVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

export function KeyboardDismissBar() {
  const { reading } = useAppTheme();
  return (
    <View style={[styles.bar, { backgroundColor: reading.surface, borderColor: reading.border }]}>
      <Pressable accessibilityRole="button" onPress={Keyboard.dismiss}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Ionicons name="chevron-down" size={18} color={reading.accent} accessible={false} />
        <Text style={[styles.label, { color: reading.accent }]}>Recolher teclado</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { alignItems: 'flex-end', borderTopWidth: StyleSheet.hairlineWidth },
  button: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 18, gap: 6 },
  label: { fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.76 },
});
