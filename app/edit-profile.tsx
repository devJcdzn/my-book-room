import { FieldError } from '@/src/components/app-text-input';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { PrimaryButton } from '@/src/components/primary-button';
import { ProfileAvatar } from '@/src/components/profile-avatar';
import { ScreenHeader } from '@/src/components/screen-header';
import { useAuth, USERNAME_PATTERN } from '@/src/providers/auth-provider';
import { trackEvent } from '@/src/services/analytics';
import { PROFILE_LIMITS, useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type UsernameCheckState = 'unchanged' | 'pending' | 'checking' | 'available' | 'taken' | 'invalid' | 'error';

const BLUR_DEBOUNCE_MS = 280;
const TYPE_DEBOUNCE_MS = 650;

function sanitizeUsername(raw: string): string {
  return raw.replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
}

function getInvalidUsernameMessage(value: string): string {
  if (value.length < 3) return 'Use pelo menos 3 caracteres.';
  if (!/^[a-z0-9_]+$/.test(value)) return 'Use apenas letras sem acento, números ou sublinhado (_).';
  return 'Use entre 3 e 20 caracteres.';
}

export default function EditProfileScreen() {
  const { user } = useAuth();
  return <EditProfileForm key={user?.id ?? 'guest'} />;
}

function EditProfileForm() {
  const insets = useSafeAreaInsets();
  const profile = useLibraryStore((state) => state.profile);
  const updateProfile = useLibraryStore((state) => state.updateProfile);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const isNight = resolveAmbience(ambienceMode) === 'night';

  const { user, username, saveUsername, checkUsernameAvailability } = useAuth();
  const [usernameDraft, setUsernameDraft] = useState<string>();
  const [usernameState, setUsernameState] = useState<UsernameCheckState>('unchanged');
  const [verifiedUsername, setVerifiedUsername] = useState<string>();
  const [saving, setSaving] = useState(false);
  const actionInProgress = useRef(false);
  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkRequestIdRef = useRef(0);

  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio);
  const [bioAttribution, setBioAttribution] = useState(profile.bioAttribution);
  const [focusedField, setFocusedField] = useState<'username' | 'name' | 'bio' | 'source'>();
  const [nameChecked, setNameChecked] = useState(false);
  const [error, setError] = useState('');

  const currentUsername = (username ?? '').trim().toLowerCase();
  const effectiveUsername = usernameDraft !== undefined ? usernameDraft : currentUsername;
  const normalizedUsername = sanitizeUsername(effectiveUsername);
  const usernameChanged = Boolean(user) && usernameDraft !== undefined && normalizedUsername !== currentUsername;
  const nameError = nameChecked && !name.trim() ? 'Digite um nome de exibição para continuar.' : undefined;

  const cancelPendingCheck = useCallback(() => {
    if (checkTimerRef.current) {
      clearTimeout(checkTimerRef.current);
      checkTimerRef.current = null;
    }
    checkRequestIdRef.current += 1;
  }, []);

  useEffect(() => () => cancelPendingCheck(), [cancelPendingCheck]);

  const scheduleAvailabilityCheck = useCallback(
    (candidate: string, delayMs: number) => {
      cancelPendingCheck();
      const normalized = sanitizeUsername(candidate);

      if (!user) return;
      if (normalized === currentUsername) {
        setUsernameState('unchanged');
        setVerifiedUsername(currentUsername);
        return;
      }
      if (!USERNAME_PATTERN.test(normalized)) {
        setUsernameState('invalid');
        setVerifiedUsername(undefined);
        return;
      }

      setUsernameState('pending');
      setVerifiedUsername(undefined);
      const requestId = checkRequestIdRef.current;

      checkTimerRef.current = setTimeout(() => {
        checkTimerRef.current = null;
        setUsernameState('checking');
        void checkUsernameAvailability(normalized).then((result) => {
          if (checkRequestIdRef.current !== requestId) return;
          if (result === 'available') {
            setUsernameState('available');
            setVerifiedUsername(normalized);
          } else if (result === 'taken') {
            setUsernameState('taken');
            setVerifiedUsername(undefined);
          } else if (result === 'invalid') {
            setUsernameState('invalid');
            setVerifiedUsername(undefined);
          } else {
            setUsernameState('error');
            setVerifiedUsername(undefined);
          }
        });
      }, delayMs);
    },
    [cancelPendingCheck, checkUsernameAvailability, currentUsername, user],
  );

  const handleUsernameChange = (raw: string) => {
    const cleaned = sanitizeUsername(raw);
    setUsernameDraft(cleaned);
    if (error) setError('');
    scheduleAvailabilityCheck(cleaned, TYPE_DEBOUNCE_MS);
  };

  const handleUsernameBlur = () => {
    setFocusedField(undefined);
    if (!user || usernameDraft === undefined) return;
    const normalized = sanitizeUsername(usernameDraft);
    if (normalized === currentUsername) {
      cancelPendingCheck();
      setUsernameState('unchanged');
      setVerifiedUsername(currentUsername);
      return;
    }
    if (!USERNAME_PATTERN.test(normalized)) {
      cancelPendingCheck();
      setUsernameState('invalid');
      setVerifiedUsername(undefined);
      return;
    }
    if (usernameState === 'available' && verifiedUsername === normalized) return;
    if (usernameState === 'taken') return;
    scheduleAvailabilityCheck(normalized, BLUR_DEBOUNCE_MS);
  };

  const isUsernameReady =
    !user ||
    !usernameChanged ||
    (usernameState === 'available' && verifiedUsername === normalizedUsername);

  const canSave = Boolean(name.trim()) && !saving && isUsernameReady;

  const handleSave = async () => {
    if (actionInProgress.current || !canSave) return;
    const nextName = name.trim();
    if (!nextName) {
      setNameChecked(true);
      return;
    }

    if (usernameChanged && !USERNAME_PATTERN.test(normalizedUsername)) {
      setUsernameState('invalid');
      return;
    }

    setError('');
    actionInProgress.current = true;
    setSaving(true);
    const storageName = useLibraryStore.persist.getOptions().name;
    try {
      if (usernameChanged) await saveUsername(normalizedUsername);
      if (storageName !== useLibraryStore.persist.getOptions().name) return;
      updateProfile({ name: nextName, bio: bio.trim(), bioAttribution: bioAttribution.trim() });
      trackEvent('profile_updated', { photo_changed: false });
      if (Platform.OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível salvar o perfil. Tente novamente.';
      if (message.includes('já está em uso')) {
        setUsernameState('taken');
        setVerifiedUsername(undefined);
      } else {
        setError(message);
      }
    } finally {
      actionInProgress.current = false;
      setSaving(false);
    }
  };

  const palette = {
    background: isNight ? darkTheme.bg : colors.cream,
    surface: isNight ? darkTheme.surface : colors.paper,
    wash: isNight ? darkTheme.surfaceElevated : colors.softFill,
    text: isNight ? darkTheme.text : colors.ink,
    muted: isNight ? darkTheme.textMuted : colors.muted,
    subtle: isNight ? darkTheme.textSubtle : colors.mutedLight,
    border: isNight ? darkTheme.border : colors.line,
    accent: isNight ? darkTheme.selectionText : colors.sageDark,
    quote: isNight ? darkTheme.accent : colors.terracotta,
    danger: isNight ? darkTheme.danger : colors.danger,
  };

  const previewName = name.trim() || 'Leitor(a)';
  const previewHandle = normalizedUsername || currentUsername;

  const saveLabel = saving
    ? 'Salvando…'
    : usernameChanged && (usernameState === 'checking' || usernameState === 'pending')
      ? 'Verificando usuário…'
      : 'Salvar alterações';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: palette.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScreenHeader
        title="Editar perfil"
        isNight={isNight}
        onBack={() => router.back()}
      />

      <FormScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={[styles.screen, { backgroundColor: palette.background }]}
      >
        {/* Live Identity Preview */}
        <View
          style={[
            styles.identityCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <ProfileAvatar
            avatar={profile.avatar}
            name={previewName}
            size={54}
            fallbackColor={isNight ? darkTheme.selection : colors.sageSoft}
            fallbackTextColor={palette.accent}
          />
          <View style={styles.identityCopy}>
            <Text numberOfLines={1} style={[styles.previewName, { color: palette.text }]}>
              {previewName}
            </Text>
            {previewHandle ? (
              <Text numberOfLines={1} style={[styles.previewHandle, { color: palette.muted }]}>
                @{previewHandle}
              </Text>
            ) : (
              <Text numberOfLines={1} style={[styles.previewHandle, { color: palette.muted }]}>
                Perfil de leitura
              </Text>
            )}
          </View>
        </View>

        {/* Section 1: Identidade */}
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>
            Identidade
          </Text>
          <View style={[styles.group, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            {/* Nome de exibição */}
            <View style={styles.fieldRow}>
              <View style={styles.fieldHeader}>
                <Text
                  style={[
                    styles.fieldLabel,
                    { color: focusedField === 'name' ? palette.accent : palette.muted },
                  ]}
                >
                  Nome de exibição
                </Text>
                <Text style={[styles.counter, { color: palette.subtle }]}>
                  {name.length}/{PROFILE_LIMITS.name}
                </Text>
              </View>
              <TextInput
                accessibilityLabel="Nome do perfil"
                autoCapitalize="words"
                keyboardAppearance={isNight ? 'dark' : 'light'}
                maxLength={PROFILE_LIMITS.name}
                onBlur={() => {
                  setFocusedField(undefined);
                  setNameChecked(true);
                }}
                onChangeText={(value) => {
                  setName(value);
                  if (error) setError('');
                }}
                onFocus={() => setFocusedField('name')}
                placeholder="Como quer ser chamado?"
                placeholderTextColor={palette.subtle}
                returnKeyType="done"
                selectionColor={palette.accent}
                style={[styles.textInput, { color: palette.text }]}
                value={name}
              />
              {nameError ? <FieldError isNight={isNight} message={nameError} /> : null}
            </View>

            {/* Nome de usuário */}
            {user ? (
              <>
                <View style={[styles.divider, { backgroundColor: palette.border }]} />
                <View style={styles.fieldRow}>
                  <View style={styles.fieldHeader}>
                    <Text
                      style={[
                        styles.fieldLabel,
                        { color: focusedField === 'username' ? palette.accent : palette.muted },
                      ]}
                    >
                      Nome de usuário
                    </Text>
                    <Text style={[styles.counter, { color: palette.subtle }]}>
                      {normalizedUsername.length}/20
                    </Text>
                  </View>

                  <View style={styles.usernameInputRow}>
                    <Text style={[styles.atPrefix, { color: palette.muted }]}>@</Text>
                    <TextInput
                      accessibilityLabel="Nome de usuário"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="username"
                      keyboardAppearance={isNight ? 'dark' : 'light'}
                      maxLength={20}
                      onBlur={handleUsernameBlur}
                      onChangeText={handleUsernameChange}
                      onFocus={() => setFocusedField('username')}
                      placeholder="seu_usuario"
                      placeholderTextColor={palette.subtle}
                      returnKeyType="done"
                      selectionColor={palette.accent}
                      style={[styles.textInput, styles.usernameInput, { color: palette.text }]}
                      value={effectiveUsername}
                    />
                    <View style={styles.statusSlot}>
                      {usernameState === 'checking' ? (
                        <ActivityIndicator size="small" color={palette.accent} />
                      ) : usernameState === 'available' && usernameChanged ? (
                        <Ionicons name="checkmark-circle" size={19} color={palette.accent} accessible={false} />
                      ) : usernameState === 'taken' || usernameState === 'invalid' || usernameState === 'error' ? (
                        <Ionicons name="alert-circle" size={19} color={palette.danger} accessible={false} />
                      ) : null}
                    </View>
                  </View>

                  {/* Contextual feedback */}
                  {usernameState === 'invalid' ? (
                    <Text style={[styles.feedbackText, { color: palette.danger }]}>
                      {getInvalidUsernameMessage(normalizedUsername)}
                    </Text>
                  ) : usernameState === 'taken' ? (
                    <Text style={[styles.feedbackText, { color: palette.danger }]}>
                      Esse nome de usuário já está em uso.
                    </Text>
                  ) : usernameState === 'error' ? (
                    <View style={styles.retryRow}>
                      <Text style={[styles.feedbackText, { color: palette.danger, flex: 1 }]}>
                        Não foi possível verificar disponibilidade.
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => scheduleAvailabilityCheck(normalizedUsername, 0)}
                        style={({ pressed }) => [pressed && styles.pressed]}
                      >
                        <Text style={[styles.retryLink, { color: palette.accent }]}>Tentar novamente</Text>
                      </Pressable>
                    </View>
                  ) : usernameState === 'checking' ? (
                    <Text style={[styles.feedbackText, { color: palette.muted }]}>
                      Verificando disponibilidade…
                    </Text>
                  ) : usernameState === 'pending' ? (
                    <Text style={[styles.feedbackText, { color: palette.muted }]}>
                      Aguardando verificação para liberar o salvamento…
                    </Text>
                  ) : usernameState === 'available' && usernameChanged ? (
                    <Text style={[styles.feedbackText, { color: palette.accent }]}>
                      @{normalizedUsername} está disponível.
                    </Text>
                  ) : (
                    <Text style={[styles.feedbackText, { color: palette.muted }]}>
                      Usado na comunidade e no endereço do seu cantinho.
                    </Text>
                  )}
                </View>
              </>
            ) : null}
          </View>
        </View>

        {/* Section 2: Bio e citação */}
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>
            Bio ou citação
          </Text>
          <View style={[styles.group, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <View style={styles.fieldRow}>
              <View style={styles.fieldHeader}>
                <Text
                  style={[
                    styles.fieldLabel,
                    { color: focusedField === 'bio' ? palette.accent : palette.muted },
                  ]}
                >
                  Frase do perfil · Opcional
                </Text>
                <Text style={[styles.counter, { color: palette.subtle }]}>
                  {bio.length}/{PROFILE_LIMITS.bio}
                </Text>
              </View>
              <View style={styles.quoteRow}>
                <Text
                  accessible={false}
                  allowFontScaling={false}
                  style={[styles.quoteMark, { color: palette.quote }]}
                >
                  “
                </Text>
                <TextInput
                  accessibilityLabel="Bio ou citação do perfil"
                  keyboardAppearance={isNight ? 'dark' : 'light'}
                  maxLength={PROFILE_LIMITS.bio}
                  multiline
                  onBlur={() => setFocusedField(undefined)}
                  onChangeText={setBio}
                  onFocus={() => setFocusedField('bio')}
                  placeholder="Uma frase ou citação para acompanhar suas leituras…"
                  placeholderTextColor={palette.subtle}
                  scrollEnabled={false}
                  selectionColor={palette.accent}
                  style={[styles.bioInput, { color: palette.text }]}
                  textAlignVertical="top"
                  value={bio}
                />
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: palette.border }]} />

            <View style={styles.fieldRow}>
              <View style={styles.fieldHeader}>
                <Text
                  style={[
                    styles.fieldLabel,
                    { color: focusedField === 'source' ? palette.accent : palette.muted },
                  ]}
                >
                  Autoria ou fonte · Opcional
                </Text>
                <Text style={[styles.counter, { color: palette.subtle }]}>
                  {bioAttribution.length}/{PROFILE_LIMITS.bioAttribution}
                </Text>
              </View>
              <View style={styles.attributionRow}>
                <Text style={[styles.dashPrefix, { color: palette.muted }]}>—</Text>
                <TextInput
                  accessibilityLabel="Autoria ou fonte da bio"
                  keyboardAppearance={isNight ? 'dark' : 'light'}
                  maxLength={PROFILE_LIMITS.bioAttribution}
                  onBlur={() => setFocusedField(undefined)}
                  onChangeText={setBioAttribution}
                  onFocus={() => setFocusedField('source')}
                  placeholder="Ex.: Jorge Luis Borges"
                  placeholderTextColor={palette.subtle}
                  returnKeyType="done"
                  selectionColor={palette.accent}
                  style={[styles.textInput, styles.attributionInput, { color: palette.text }]}
                  value={bioAttribution}
                />
              </View>
            </View>
          </View>
        </View>
      </FormScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: palette.background,
            borderTopColor: palette.border,
            paddingBottom: Math.max(14, insets.bottom),
          },
        ]}
      >
        {error ? <FieldError isNight={isNight} message={error} /> : null}
        <PrimaryButton
          label={saveLabel}
          loading={saving}
          disabled={!canSave}
          onPress={() => {
            void handleSave();
          }}
          isNight={isNight}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 28,
    gap: 22,
  },
  identityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  identityCopy: {
    flex: 1,
    gap: 2,
  },
  previewName: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 27,
  },
  previewHandle: {
    fontFamily: typography.ui,
    fontSize: 13.5,
  },

  section: {
    gap: 9,
  },
  sectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 26,
    paddingHorizontal: 2,
  },
  group: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 16,
  },
  fieldRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 6,
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldLabel: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '600',
  },
  counter: {
    fontFamily: typography.ui,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  textInput: {
    fontFamily: typography.ui,
    fontSize: 16,
    lineHeight: 22,
    paddingVertical: 4,
    paddingHorizontal: 0,
  },

  usernameInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  atPrefix: {
    fontFamily: typography.ui,
    fontSize: 16,
    fontWeight: '600',
  },
  usernameInput: {
    flex: 1,
  },
  statusSlot: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackText: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  retryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  retryLink: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '600',
  },

  quoteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingTop: 2,
  },
  quoteMark: {
    fontFamily: typography.editorial,
    fontSize: 34,
    lineHeight: 36,
    marginTop: -2,
  },
  bioInput: {
    flex: 1,
    minHeight: 74,
    fontFamily: typography.editorial,
    fontSize: 17,
    lineHeight: 25,
    paddingVertical: 2,
    paddingHorizontal: 0,
  },
  attributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dashPrefix: {
    fontFamily: typography.ui,
    fontSize: 15,
  },
  attributionInput: {
    flex: 1,
  },

  footer: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  pressed: controls.buttonPressed,
});
