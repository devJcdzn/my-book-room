import { useAppTheme } from '@/src/app-theme';
import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  Platform,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PrimaryButton } from "@/src/components/primary-button";
import { ScreenHeader } from "@/src/components/screen-header";
import { tactileReliefStyle } from "@/src/components/tactile-card";
import { useAuth } from "@/src/providers/auth-provider";
import { ACCOUNT_SYNC_ENABLED } from "@/src/config/features";
import { controls, radii, typography } from "@/src/theme";
import {
  notificationPermission,
  notificationPreferences,
  notificationScope,
  reconcileNotifications,
  useNotifications,
} from "@/src/services/notifications";
import { validNotificationPreferences } from "@/src/utils/notifications";

export default function NotificationsScreen() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { width, fontScale } = useWindowDimensions();
  const [choosingTime, setChoosingTime] = useState(false);
  const pendingInvitation = useNotifications(
    (state) => state.invitation === "pending",
  );
  const invited = pendingInvitation && from !== "settings";
  const permission = useNotifications((state) => state.permission);
  const [configuring, setConfiguring] = useState(!invited);
  const showConfiguration = configuring || from === "settings";
  const [preferences, setPreferences] = useState(notificationPreferences);
  const [editingScope] = useState(notificationScope);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const text = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const finish = () => {
    if (invited) {
      useNotifications.setState({
        invitation: "resolved",
        remindAfter: useNotifications.getState().permission === "granted"
          ? undefined : Date.now() + 86400000,
      });
      router.replace({ pathname: "/plus", params: { from: "onboarding" } });
    } else router.back();
  };
  const save = async () => {
    if (notificationScope() !== editingScope) {
      setMessage(
        "A conta mudou. Reabra esta tela para configurar suas notificações.",
      );
      return;
    }
    const value = preferences;
    if (!validNotificationPreferences(value)) {
      setMessage("Escolha ao menos um dia para receber seus lembretes.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const scope = notificationScope();
      const wantsNotifications = value.readingEnabled || value.monthlyEnabled ||
        (user && ACCOUNT_SYNC_ENABLED && (value.likesEnabled || value.followsEnabled));
      const status = await notificationPermission(Boolean(wantsNotifications));
      if (scope !== notificationScope()) return;
      useNotifications.setState((state) => ({
        remindAfter: undefined,
        scopes: { ...state.scopes, [scope]: value },
      }));
      if (wantsNotifications && status !== "granted" && !invited) {
        setMessage(status === "unavailable"
          ? "As notificações precisam da nova versão instalada do Nookly."
          : "Preferências salvas. Autorize as notificações nos ajustes do aparelho.");
        return;
      }
      try {
        await reconcileNotifications(user?.id, ACCOUNT_SYNC_ENABLED, true);
      } catch {
        if (!invited) {
          setMessage("Preferências salvas. Vamos tentar sincronizar ao reabrir o app.");
          return;
        }
      }
      finish();
    } catch {
      setMessage(
        "Não foi possível configurar as notificações agora. Tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  };
  const surface = night ? darkTheme.surface : colors.paper;
  const border = night ? darkTheme.border : colors.line;
  const dividerColor = night ? darkTheme.borderSubtle : colors.lineSubtle;
  const selection = night ? darkTheme.selection : colors.sageSoft;
  const time = `${String(preferences.hour).padStart(2, "0")}:${String(preferences.minute).padStart(2, "0")}`;
  const selectedTime = new Date();
  selectedTime.setHours(preferences.hour, preferences.minute, 0, 0);
  const permissionLabel =
    permission === "granted"
      ? "Notificações autorizadas"
      : permission === "denied"
        ? "Notificações desativadas"
        : permission === "unavailable"
          ? "Disponível na versão atualizada do app"
          : "Permissão ainda não solicitada";
  const validDays =
    !preferences.readingEnabled || preferences.weekdays.length > 0;
  const compactDays = width < 360 || fontScale > 1.25;
  const toggleDay = (day: number) => {
    setPreferences((p) => ({
      ...p,
      weekdays: p.weekdays.includes(day)
        ? p.weekdays.filter((d) => d !== day)
        : [...p.weekdays, day],
    }));
    if (Platform.OS === "ios") void Haptics.selectionAsync().catch(() => {});
  };
  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: night ? darkTheme.bg : colors.cream },
      ]}
    >
      <Stack.Screen
        options={{ headerShown: false, gestureEnabled: !invited }}
      />
      <ScreenHeader title="Notificações" isNight={night} onBack={finish} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {!showConfiguration ? (
          <View style={styles.invitation}>
            <Text
              accessibilityRole="header"
              style={[styles.invitationTitle, { color: text }]}
            >
              Um momento para ler
            </Text>
            <Text style={[styles.body, { color: muted }]}>
              Escolha quando receber um lembrete. Se você já registrou uma
              leitura no dia, deixamos esse momento passar. Com uma conta, você também pode receber avisos de curtidas e novos seguidores.
            </Text>
            <PrimaryButton
              label="Configurar notificações"
              isNight={night}
              onPress={() => {
                setPreferences((p) => ({ ...p, readingEnabled: true }));
                setConfiguring(true);
              }}
            />
          </View>
        ) : (
          <>
            <Text style={[styles.intro, { color: muted }]}>
              Escolha quando receber seus avisos.
            </Text>
            <View
              style={[
                styles.group,
                { backgroundColor: surface },
                tactileReliefStyle(night, { borderColor: border }),
              ]}
            >
              <View style={styles.sectionHeading}>
                <View
                  style={[styles.sectionIcon, { backgroundColor: selection }]}
                >
                  <Ionicons
                    name="book-outline"
                    size={20}
                    color={accent}
                    accessible={false}
                  />
                </View>
                <Text
                  accessibilityRole="header"
                  style={[styles.sectionTitle, { color: text }]}
                >
                  Lembretes de leitura
                </Text>
                <Switch
                  accessibilityLabel="Lembretes de leitura"
                  value={preferences.readingEnabled}
                  onValueChange={(readingEnabled) => {
                    setPreferences((p) => ({ ...p, readingEnabled }));
                    setChoosingTime(false);
                  }}
                  trackColor={{ true: colors.sageDark }}
                />
              </View>
              <Text style={[styles.description, { color: muted }]}>
                No seu horário, apenas nos dias sem leitura registrada.
              </Text>
              {preferences.readingEnabled && (
                <>
                  <View style={styles.daysHeading}>
                    <Text style={[styles.label, { color: text }]}>
                      Dias da semana
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        setPreferences((p) => ({
                          ...p,
                          weekdays: [0, 1, 2, 3, 4, 5, 6],
                        }))
                      }
                      style={({ pressed }) => [
                        styles.smallButton,
                        pressed && controls.buttonPressed,
                      ]}
                    >
                      <Text style={[styles.link, { color: accent }]}>
                        Todos os dias
                      </Text>
                    </Pressable>
                  </View>
                  <View style={styles.days}>
                    {WEEKDAYS.map((day) => {
                      const selected = preferences.weekdays.includes(day.value);
                      return (
                        <View
                          key={day.value}
                          style={{
                            width: compactDays ? "25%" : "14.2857%",
                            padding: 2,
                          }}
                        >
                          <Pressable
                            hitSlop={2}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: selected }}
                            accessibilityLabel={day.name}
                            onPress={() => toggleDay(day.value)}
                            style={({ pressed }) => [
                              styles.day,
                              {
                                backgroundColor: selected ? selection : surface,
                                borderColor: selected ? accent : dividerColor,
                                borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
                              },
                              pressed && controls.buttonPressed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayLabel,
                                { color: selected ? accent : muted },
                              ]}
                            >
                              {day.short}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                  {!validDays && (
                    <Text
                      accessibilityRole="alert"
                      style={[
                        styles.dayError,
                        { color: night ? darkTheme.danger : colors.danger },
                      ]}
                    >
                      Selecione ao menos um dia.
                    </Text>
                  )}
                  <View style={[styles.divider, { backgroundColor: dividerColor }]} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Horário do lembrete, ${time}`}
                    accessibilityState={{ expanded: choosingTime }}
                    onPress={() => setChoosingTime(!choosingTime)}
                    style={({ pressed }) => [
                      styles.timeRow,
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Ionicons
                      name="time-outline"
                      size={21}
                      color={accent}
                      accessible={false}
                    />
                    <Text style={[styles.label, styles.grow, { color: text }]}>
                      Horário
                    </Text>
                    <View
                      style={[styles.timeValue, { backgroundColor: selection }]}
                    >
                      <Text style={[styles.timeText, { color: accent }]}>
                        {time}
                      </Text>
                    </View>
                    <Ionicons
                      name={
                        choosingTime && Platform.OS === "ios"
                          ? "chevron-up"
                          : "chevron-forward"
                      }
                      size={17}
                      color={muted}
                      accessible={false}
                    />
                  </Pressable>
                  {choosingTime && (
                    <View style={styles.picker}>
                      <DateTimePicker
                        value={selectedTime}
                        mode="time"
                        display={Platform.OS === "ios" ? "spinner" : "default"}
                        presentation="dialog"
                        locale="pt_BR"
                        is24Hour
                        themeVariant={night ? "dark" : "light"}
                        accentColor={accent}
                        positiveButton={{ label: "Confirmar" }}
                        negativeButton={{ label: "Cancelar" }}
                        onDismiss={() => setChoosingTime(false)}
                        onValueChange={(_event, date) => {
                          setPreferences((p) => ({
                            ...p,
                            hour: date.getHours(),
                            minute: date.getMinutes(),
                          }));
                          if (Platform.OS === "android") setChoosingTime(false);
                        }}
                        style={
                          Platform.OS === "ios"
                            ? { width: "100%", minHeight: 190 }
                            : undefined
                        }
                      />
                      {Platform.OS === "ios" && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setChoosingTime(false)}
                          style={({ pressed }) => [
                            styles.pickerDone,
                            pressed && controls.buttonPressed,
                          ]}
                        >
                          <Text style={[styles.link, { color: accent }]}>
                            Concluir
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </>
              )}
            </View>
            <Text style={[styles.footnote, { color: muted }]}>
              Grátis, mesmo sem conta.
            </Text>
            {user && ACCOUNT_SYNC_ENABLED && (
              <View style={[styles.group, { backgroundColor: surface }, tactileReliefStyle(night, { borderColor: border })]}>
                <View style={styles.sectionHeading}>
                  <View style={[styles.sectionIcon, { backgroundColor: selection }]}>
                    <Ionicons name="people-outline" size={19} color={accent} accessible={false} />
                  </View>
                  <Text accessibilityRole="header" style={[styles.sectionTitle, { color: text }]}>Comunidade</Text>
                </View>
                <View style={[styles.divider, { backgroundColor: dividerColor, marginTop: 14 }]} />
                {([["likesEnabled", "Curtidas em posts e no cantinho"], ["followsEnabled", "Novos seguidores"]] as const).map(([key, label], index) => (
                  <View key={key}>
                    {index > 0 ? <View style={[styles.divider, { backgroundColor: dividerColor }]} /> : null}
                    <View style={styles.toggleRow}>
                      <Text style={[styles.toggleLabel, { color: text }]}>{label}</Text>
                      <Switch
                        accessibilityLabel={label}
                        value={preferences[key]}
                        onValueChange={enabled => setPreferences(p => ({ ...p, [key]: enabled }))}
                        trackColor={{ true: colors.sageDark }}
                      />
                    </View>
                  </View>
                ))}
              </View>
            )}
            <View
              style={[
                styles.group,
                { backgroundColor: surface },
                tactileReliefStyle(night, { borderColor: border }),
              ]}
            >
              <View style={styles.sectionHeading}>
                <View
                  style={[styles.sectionIcon, { backgroundColor: selection }]}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={20}
                    color={accent}
                    accessible={false}
                  />
                </View>
                <Text
                  accessibilityRole="header"
                  style={[styles.sectionTitle, { color: text }]}
                >
                  Retrospectiva mensal
                </Text>
                <Switch
                  accessibilityLabel="Retrospectiva mensal"
                  disabled={!user || !ACCOUNT_SYNC_ENABLED}
                  value={preferences.monthlyEnabled}
                  onValueChange={(monthlyEnabled) =>
                    setPreferences((p) => ({ ...p, monthlyEnabled }))
                  }
                  trackColor={{ true: colors.sageDark }}
                />
              </View>
              <Text style={[styles.description, { color: muted }]}>
                {user && ACCOUNT_SYNC_ENABLED
                  ? "No dia 1 de cada mês, receba um aviso silencioso quando seu Wrapped mensal estiver pronto. Requer leitura sincronizada."
                  : "Conecte sua conta para receber um convite silencioso todo dia 1 com seu Wrapped mensal."}
              </Text>
              {!user && ACCOUNT_SYNC_ENABLED && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/account")}
                  style={({ pressed }) => [
                    styles.accountLink,
                    pressed && controls.buttonPressed,
                  ]}
                >
                  <Text style={[styles.link, { color: accent }]}>
                    Conectar conta
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={17}
                    color={accent}
                    accessible={false}
                  />
                </Pressable>
              )}
            </View>
            <View style={styles.systemSection}>
              <Text
                accessibilityRole="header"
                style={[styles.systemTitle, { color: text }]}
              >
                No seu aparelho
              </Text>
              <View
                style={[
                  styles.group,
                  { backgroundColor: surface },
                  tactileReliefStyle(night, { borderColor: border }),
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir ajustes do sistema. ${permissionLabel}`}
                  onPress={() => {
                    void Linking.openSettings();
                  }}
                  style={({ pressed }) => [
                    styles.systemRow,
                    pressed && controls.buttonPressed,
                  ]}
                >
                  <View
                    style={[styles.systemIcon, { backgroundColor: selection }]}
                  >
                    <Ionicons
                      name="notifications-outline"
                      size={21}
                      color={accent}
                      accessible={false}
                    />
                  </View>
                  <View style={styles.grow}>
                    <Text style={[styles.label, { color: text }]}>
                      Ajustes de notificações
                    </Text>
                    <Text style={[styles.systemStatus, { color: muted }]}>
                      {permissionLabel}
                    </Text>
                  </View>
                  <Ionicons
                    name="open-outline"
                    size={19}
                    color={muted}
                    accessible={false}
                  />
                </Pressable>
              </View>
            </View>
          </>
        )}
        {message ? (
          <Text
            accessibilityRole="alert"
            style={[styles.body, { color: text }]}
          >
            {message}
          </Text>
        ) : null}
      </ScrollView>
      <View
        style={[
          styles.footer,
          {
            backgroundColor: night ? darkTheme.bg : colors.cream,
            borderColor: border,
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        {showConfiguration && (
          <PrimaryButton
            label="Salvar preferências"
            loading={busy}
            disabled={!validDays}
            isNight={night}
            onPress={() => {
              void save();
            }}
          />
        )}
        {invited && (
          <Pressable
            accessibilityRole="button"
            onPress={finish}
            style={({ pressed }) => [
              styles.skip,
              pressed && controls.buttonPressed,
            ]}
          >
            <Text style={[styles.link, { color: muted }]}>Agora não</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
const WEEKDAYS = [
  { value: 1, short: "Seg", name: "Segunda-feira" },
  { value: 2, short: "Ter", name: "Terça-feira" },
  { value: 3, short: "Qua", name: "Quarta-feira" },
  { value: 4, short: "Qui", name: "Quinta-feira" },
  { value: 5, short: "Sex", name: "Sexta-feira" },
  { value: 6, short: "Sáb", name: "Sábado" },
  { value: 0, short: "Dom", name: "Domingo" },
];
const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: 20,
    paddingTop: 8,
    paddingBottom: 36,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    gap: 16,
  },
  intro: { fontSize: 15, lineHeight: 22 },
  group: {
    borderRadius: radii.large,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: 18,
    gap: 12,
  },
  sectionIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: "600", flex: 1 },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 12,
    minHeight: 56,
  },
  toggleLabel: { fontSize: 15, lineHeight: 20, flex: 1 },
  description: {
    fontSize: 14,
    lineHeight: 21,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 18,
  },
  label: { fontSize: 16, fontWeight: "600" },
  body: { fontSize: 16, lineHeight: 24 },
  daysHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    gap: 8,
  },
  smallButton: { minHeight: 44, justifyContent: "center" },
  link: { fontSize: 15, fontWeight: "600" },
  days: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 14,
    paddingBottom: 16,
  },
  day: {
    minHeight: 44,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  dayLabel: { fontSize: 13, fontWeight: "600" },
  dayError: { fontSize: 14, paddingHorizontal: 18, paddingBottom: 16 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 18 },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 15,
    minHeight: 64,
  },
  grow: { flex: 1, gap: 4 },
  timeValue: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  timeText: { fontSize: 18, fontWeight: "600", fontVariant: ["tabular-nums"] },
  picker: { paddingHorizontal: 10, paddingBottom: 12 },
  pickerDone: {
    minHeight: 44,
    alignSelf: "flex-end",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 19,
    marginHorizontal: 6,
    marginTop: -6,
    marginBottom: 0,
  },
  accountLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 14,
    minHeight: 44,
  },
  systemSection: { marginTop: 4 },
  systemTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginLeft: 18,
    marginBottom: 10,
  },
  systemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 18,
    minHeight: 78,
  },
  systemIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  systemStatus: { fontSize: 13, lineHeight: 19 },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  skip: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    marginTop: 4,
  },
  invitation: { gap: 20, paddingVertical: 20 },
  invitationTitle: {
    fontFamily: typography.editorial,
    fontSize: 30,
    lineHeight: 38,
  },
});
