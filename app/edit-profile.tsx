import { FormScrollView } from '@/src/components/form-scroll-view';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { trackEvent } from '@/src/services/analytics';
import { useAuth } from '@/src/providers/auth-provider';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/src/components/primary-button';
import { resolveAmbience } from '@/src/types/ambience';
import { PROFILE_LIMITS, useLibraryStore } from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';

export default function EditProfileScreen() {
  const { user } = useAuth();
  return <EditProfileForm key={user?.id ?? "guest"} />;
}

function EditProfileForm() {
  const insets = useSafeAreaInsets();
  const profile = useLibraryStore((state) => state.profile);
  const updateProfile = useLibraryStore((state) => state.updateProfile);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const isNight = resolveAmbience(ambienceMode) === 'night';

  const { user, username, saveUsername } = useAuth();
  const [usernameDraft, setUsernameDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const actionInProgress = useRef(false);

  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio);
  const [bioAttribution, setBioAttribution] = useState(profile.bioAttribution);
  const [focusedField, setFocusedField] = useState<'name' | 'bio' | 'source'>();
  const [nameChecked, setNameChecked] = useState(false);
  const nameError = nameChecked && !name.trim() ? 'Digite um nome para continuar.' : undefined;
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (actionInProgress.current) return;
    const nextName = name.trim();
    if (!nextName) {
      setNameChecked(true);
      return;
    }

    const nextUsername = usernameDraft?.trim().toLowerCase();
    if (nextUsername !== undefined && !/^[a-z0-9_]{3,20}$/.test(nextUsername)) {
      setError('Use de 3 a 20 letras, números ou sublinhados no nome de usuário.');
      return;
    }

    setError('');
    actionInProgress.current = true;
    setSaving(true);
    const storageName = useLibraryStore.persist.getOptions().name;
    try {
      if (nextUsername !== undefined && nextUsername !== username) await saveUsername(nextUsername);
      if (storageName !== useLibraryStore.persist.getOptions().name) return;
      updateProfile({ name: nextName, bio: bio.trim(), bioAttribution: bioAttribution.trim() });
      trackEvent('profile_updated', { photo_changed: false });
      router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o perfil. Tente novamente.');
    } finally { actionInProgress.current = false; setSaving(false); }
  };

  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const inputStyle = (field: typeof focusedField) => [
    styles.input, isNight && styles.nightInput, focusedField === field && { borderColor: accent },
  ];
  const placeholderColor = isNight ? darkTheme.textSubtle : colors.muted;

  return (
    <KeyboardAvoidingView enabled={Platform.OS === "ios"} behavior="padding" style={[styles.screen, isNight && styles.nightScreen]}>
    <FormScrollView
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: 20 }]}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={[styles.screen, isNight && styles.nightScreen]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable accessibilityLabel="Voltar" accessibilityRole="button" onPress={() => router.back()} style={({ pressed }) => [styles.backButton, isNight && styles.nightBackButton, pressed && styles.pressed]}>
          <Ionicons name="chevron-back" color={isNight ? darkTheme.text : colors.ink} size={22} />
        </Pressable>
        <View style={styles.headingCopy}>
          <Text accessibilityRole="header" style={[styles.title, isNight && styles.nightText]}>Editar perfil</Text>
          <Text style={[styles.subtitle, isNight && styles.nightMuted]}>Conte um pouco sobre você e sua jornada de leitura.</Text>
        </View>
      </View>
      <View style={[styles.form, isNight && styles.nightCard]}>
        {user && <View style={styles.field}>
          <FieldLabel label="Nome de usuário" isNight={isNight} />
          <AppTextInput accessibilityLabel="Nome de usuário" autoCapitalize="none" autoCorrect={false}
            maxLength={20} placeholder="seu_usuario" value={usernameDraft ?? username ?? ''}
            onChangeText={setUsernameDraft} style={inputStyle(undefined)} />
        </View>}
        <View style={styles.field}>
          <FieldLabel label="Nome de exibição" isNight={isNight} />
          <AppTextInput
            accessibilityLabel="Nome do perfil"
            invalid={Boolean(nameError)}
            onFocus={() => setFocusedField('name')}
            onBlur={() => setFocusedField(undefined)}
            selectionColor={accent}
            keyboardAppearance={isNight ? 'dark' : 'light'}
            autoCapitalize="words"
            maxLength={PROFILE_LIMITS.name}
            onChangeText={(value) => {
              setName(value);
              if (error) setError('');
            }}
            placeholder="Como quer ser chamado?"
            placeholderTextColor={placeholderColor}
            returnKeyType="done"
            style={inputStyle('name')}
            value={name}
          />
          <FieldError isNight={isNight} message={nameError} />
          <Counter value={name.length} max={PROFILE_LIMITS.name} isNight={isNight} />
        </View>

        <View style={styles.field}>
          <FieldLabel label="Bio ou citação" optional isNight={isNight} />
          <AppTextInput
            accessibilityLabel="Bio ou citação do perfil"
            onFocus={() => setFocusedField('bio')}
            onBlur={() => setFocusedField(undefined)}
            selectionColor={accent}
            keyboardAppearance={isNight ? 'dark' : 'light'}
            maxLength={PROFILE_LIMITS.bio}
            multiline
            onChangeText={setBio}
            placeholder="Uma frase para acompanhar suas leituras"
            placeholderTextColor={placeholderColor}
            scrollEnabled={false}
            style={[...inputStyle('bio'), styles.bioInput]}
            textAlignVertical="top"
            value={bio}
          />
          <Counter value={bio.length} max={PROFILE_LIMITS.bio} isNight={isNight} />
        </View>

        <View style={styles.field}>
          <FieldLabel label="Autoria ou fonte" optional isNight={isNight} />
          <AppTextInput
            accessibilityLabel="Autoria ou fonte da bio"
            onFocus={() => setFocusedField('source')}
            onBlur={() => setFocusedField(undefined)}
            selectionColor={accent}
            keyboardAppearance={isNight ? 'dark' : 'light'}
            maxLength={PROFILE_LIMITS.bioAttribution}
            onChangeText={setBioAttribution}
            placeholder="Ex.: Jorge Luis Borges"
            placeholderTextColor={placeholderColor}
            style={inputStyle('source')}
            value={bioAttribution}
          />
          <Counter value={bioAttribution.length} max={PROFILE_LIMITS.bioAttribution} isNight={isNight} />
        </View>
      </View>

    </FormScrollView>
    <View style={[styles.footer, { paddingBottom: Math.max(10, insets.bottom) }]}>
      <FieldError isNight={isNight} message={error} />
      <PrimaryButton
        label={saving ? "Salvando…" : "Salvar perfil"}
        loading={saving}
        disabled={!name.trim() || saving}
        onPress={() => { void handleSave(); }}
        isNight={isNight}
      />
    </View>
    </KeyboardAvoidingView>
  );
}

function FieldLabel({ label, optional, isNight }: { label: string; optional?: boolean; isNight: boolean }) {
  return (
    <View style={styles.labelRow}>
      <Text selectable style={[styles.label, isNight && styles.nightText]}>{label}</Text>
      {optional ? <Text style={[styles.optional, isNight && styles.nightMuted]}>Opcional</Text> : null}
    </View>
  );
}

function Counter({ value, max, isNight }: { value: number; max: number; isNight: boolean }) {
  return (
    <Text selectable style={[styles.counter, isNight && styles.nightMuted]}>
      {value}/{max}
    </Text>
  );
}

const styles = StyleSheet.create({
  footer: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 8 },
  screen: { flex: 1, backgroundColor: colors.cream },
  nightScreen: { backgroundColor: darkTheme.bg },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 18, paddingHorizontal: 18 },
  header: { minHeight: 94, alignItems: 'center', justifyContent: 'center' },
  headingCopy: { maxWidth: 250, paddingHorizontal: 18, alignItems: 'center', gap: 5 },
  title: { color: colors.ink, fontFamily: typography.editorial, fontSize: 25, lineHeight: 34 },
  subtitle: { color: colors.inkSoft, fontFamily: typography.ui, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  backButton: { ...controls.iconButton, position: 'absolute', left: 0, top: 2, backgroundColor: colors.paper, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth },
  nightBackButton: { backgroundColor: darkTheme.surfaceElevated, borderColor: darkTheme.border },
  pressed: controls.buttonPressed,
  optional: { color: colors.muted, fontFamily: typography.ui, fontSize: 12 },
  nightCard: { backgroundColor: darkTheme.surface },
  form: { gap: 18, padding: 18, borderRadius: 24, borderCurve: 'continuous', backgroundColor: colors.paper },
  field: { gap: 8 },
  labelRow: { minHeight: 22, flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  label: { color: colors.ink, fontFamily: typography.ui, fontSize: 16, fontWeight: '600' },
  input: { ...controls.input, borderRadius: radii.medium, borderCurve: 'continuous', backgroundColor: colors.cream, color: colors.ink, fontFamily: typography.ui, borderColor: colors.line },
  nightInput: {
    backgroundColor: darkTheme.inputBg,
    borderColor: darkTheme.inputBorder,
    color: darkTheme.text,
  },
  bioInput: { minHeight: 94, lineHeight: 22 },
  counter: { alignSelf: 'flex-end', color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  nightText: { color: darkTheme.text },
  nightMuted: { color: darkTheme.textMuted },
});
