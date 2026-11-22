import { router, Stack } from "expo-router";
import { useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PrimaryButton } from "@/src/components/primary-button";
import { ScreenHeader } from "@/src/components/screen-header";
import { useAuth } from "@/src/providers/auth-provider";
import { ACCOUNT_SYNC_ENABLED } from "@/src/config/features";
import { useLibraryStore } from "@/src/store/library-store";
import { colors, darkTheme, radii, typography } from "@/src/theme";
import { resolveAmbience } from "@/src/types/ambience";
import {
  notificationPermission,
  notificationPreferences,
  notificationScope,
  reconcileNotifications,
  useNotifications,
} from "@/src/services/notifications";
import { validNotificationPreferences } from "@/src/utils/notifications";

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const invited = useNotifications((state) => state.invitation === "pending");
  const permission = useNotifications((state) => state.permission);
  const [configuring, setConfiguring] = useState(!invited);
  const [preferences, setPreferences] = useState(notificationPreferences);
  const [editingScope] = useState(notificationScope);
  const [time, setTime] = useState(
    `${String(preferences.hour).padStart(2, "0")}:${String(preferences.minute).padStart(2, "0")}`,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const night =
    resolveAmbience(useLibraryStore((state) => state.ambienceMode)) === "night";
  const text = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const finish = () => {
    if (invited) {
      useNotifications.setState({ invitation: "resolved" });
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
    const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
    const value = {
      ...preferences,
      hour: match ? Number(match[1]) : -1,
      minute: match ? Number(match[2]) : -1,
    };
    if (!validNotificationPreferences(value)) {
      setMessage("Escolha ao menos um dia e um horário válido, como 20:00.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const scope = notificationScope();
      if (value.readingEnabled || value.monthlyEnabled) {
        const status = await notificationPermission(true);
        if (status !== "granted") {
          if (status === "denied" && invited) {
            finish();
            return;
          }
          setMessage(
            status === "unavailable"
              ? "As notificações precisam da nova versão instalada do Nookly."
              : "As notificações estão desativadas no sistema. Você pode autorizá-las nos ajustes.",
          );
          return;
        }
      }
      if (scope !== notificationScope()) return;
      useNotifications.setState((state) => ({
        scopes: { ...state.scopes, [scope]: value },
      }));
      await reconcileNotifications(user?.id, ACCOUNT_SYNC_ENABLED, true).catch(
        () => undefined,
      );
      finish();
    } catch {
      setMessage(
        "Não foi possível configurar as notificações agora. Tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <View
      style={{ flex: 1, backgroundColor: night ? darkTheme.bg : colors.cream }}
    >
      <Stack.Screen
        options={{ headerShown: false, gestureEnabled: !invited }}
      />
      <ScreenHeader title="Notificações" isNight={night} onBack={finish} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: text }]}
        >
          Um espaço para a leitura
        </Text>
        <Text style={[styles.body, { color: muted }]}>
          Escolha quando receber um lembrete. Nos dias em que você já tiver
          registrado uma leitura, o Nookly deixa você no seu ritmo.
        </Text>
        {!configuring ? (
          <>
            <PrimaryButton
              label="Configurar notificações"
              isNight={night}
              onPress={() => {
                setPreferences((p) => ({ ...p, readingEnabled: true }));
                setConfiguring(true);
              }}
            />
            <PrimaryButton
              label="Agora não"
              tone="secondary"
              isNight={night}
              onPress={finish}
            />
          </>
        ) : (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: night ? darkTheme.surface : colors.paper },
              ]}
            >
              <View style={styles.row}>
                <Text style={[styles.label, { color: text }]}>
                  Lembretes de leitura
                </Text>
                <Switch
                  accessibilityLabel="Lembretes de leitura"
                  value={preferences.readingEnabled}
                  onValueChange={(readingEnabled) =>
                    setPreferences((p) => ({ ...p, readingEnabled }))
                  }
                  trackColor={{ true: colors.sageDark }}
                />
              </View>
              <Text style={[styles.body, { color: muted }]}>
                Grátis, com ou sem conta. Até um lembrete por dia, nos dias que
                você escolher.
              </Text>
              {preferences.readingEnabled && (
                <>
                  <View style={styles.days}>
                    {[1, 2, 3, 4, 5, 6, 0].map((day, index) => (
                      <Pressable
                        key={day}
                        accessibilityRole="checkbox"
                        accessibilityState={{
                          checked: preferences.weekdays.includes(day),
                        }}
                        accessibilityLabel={
                          [
                            "Segunda",
                            "Terça",
                            "Quarta",
                            "Quinta",
                            "Sexta",
                            "Sábado",
                            "Domingo",
                          ][index]
                        }
                        onPress={() =>
                          setPreferences((p) => ({
                            ...p,
                            weekdays: p.weekdays.includes(day)
                              ? p.weekdays.filter((d) => d !== day)
                              : [...p.weekdays, day],
                          }))
                        }
                        style={[
                          styles.day,
                          {
                            backgroundColor: preferences.weekdays.includes(day)
                              ? colors.sageDark
                              : night
                                ? darkTheme.bg
                                : colors.cream,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: preferences.weekdays.includes(day)
                              ? colors.white
                              : text,
                          }}
                        >
                          {["S", "T", "Q", "Q", "S", "S", "D"][index]}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.row}>
                    <Text style={[styles.label, { color: text }]}>Horário</Text>
                    <TextInput
                      accessibilityLabel="Horário do lembrete, horas e minutos"
                      placeholder="20:00"
                      value={time}
                      onChangeText={setTime}
                      maxLength={5}
                      keyboardType="numbers-and-punctuation"
                      style={[styles.time, { color: text, borderColor: muted }]}
                    />
                  </View>
                </>
              )}
            </View>
            <View
              style={[
                styles.card,
                { backgroundColor: night ? darkTheme.surface : colors.paper },
              ]}
            >
              <View style={styles.row}>
                <Text style={[styles.label, { color: text }]}>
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
              <Text style={[styles.body, { color: muted }]}>
                {user && ACCOUNT_SYNC_ENABLED
                  ? "No dia 1, um convite silencioso para rever o mês anterior. Enviado a apenas um dos seus aparelhos, quando houver leitura sincronizada."
                  : "Conecte sua conta e ative a sincronização para receber um convite para rever sua leitura do mês anterior."}
              </Text>
            </View>
            <Text style={[styles.body, { color: muted }]}>
              Permissão do sistema:{" "}
              {permission === "granted"
                ? "autorizada"
                : permission === "denied"
                  ? "desativada"
                  : permission === "unavailable"
                    ? "indisponível nesta versão"
                    : "ainda não solicitada"}
              .
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void Linking.openSettings();
              }}
            >
              <Text style={[styles.label, { color: accent }]}>
                Abrir ajustes do sistema
              </Text>
            </Pressable>
            {message ? (
              <Text
                accessibilityRole="alert"
                style={[styles.body, { color: text }]}
              >
                {message}
              </Text>
            ) : null}
            <PrimaryButton
              label="Salvar preferências"
              loading={busy}
              isNight={night}
              onPress={() => {
                void save();
              }}
            />
            {invited && (
              <PrimaryButton
                label="Agora não"
                tone="secondary"
                isNight={night}
                onPress={finish}
              />
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  content: { padding: 20, gap: 20 },
  title: { fontFamily: typography.editorial, fontSize: 30 },
  body: { fontSize: 15, lineHeight: 23 },
  label: { fontSize: 16, fontWeight: "600", flexShrink: 1 },
  card: { padding: 18, borderRadius: radii.large, gap: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  days: { flexDirection: "row", gap: 6 },
  day: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
  },
  time: {
    minWidth: 90,
    minHeight: 44,
    fontSize: 18,
    textAlign: "center",
    borderWidth: 1,
    borderRadius: 12,
  },
});
