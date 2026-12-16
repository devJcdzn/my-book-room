import { reportSync } from "./sync-diagnostics";
import { useNotifications } from "@/src/store/notification-store";
import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { supabase } from "./supabase";
import { useLibraryStore } from "@/src/store/library-store";
import {
  defaultNotificationPreferences,
  reminderDates,
  replaceReminderSchedule,
} from "@/src/utils/notifications";
import { readingHistoryDays } from "@/src/utils/reading-days";

export { useNotifications } from "@/src/store/notification-store";

export const notificationScope = () =>
  useLibraryStore.persist.getOptions().name ?? "nookly:guest";
export const notificationPreferences = () => ({
  ...defaultNotificationPreferences(),
  ...useNotifications.getState().scopes[notificationScope()],
});
export function inviteNotifications() {
  if (useNotifications.getState().invitation === "unseen")
    useNotifications.setState({ invitation: "pending" });
  return useNotifications.getState().invitation === "pending";
}
let modulePromise:
  Promise<typeof import("expo-notifications") | undefined> | undefined;
export function notificationsModule() {
  if (Platform.OS !== "ios" && Platform.OS !== "android")
    return Promise.resolve(undefined);
  return (modulePromise ??= import("expo-notifications")
    .then((module) => {
      module.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: false,
          shouldShowList: false,
          shouldPlaySound: false,
          shouldSetBadge: false,
        }),
      });
      return module;
    })
    .catch(() => { modulePromise = undefined; return undefined; }));
}
export async function notificationPermission(request = false) {
  const module = await notificationsModule();
  if (!module) {
    useNotifications.setState({ permission: "unavailable" });
    return "unavailable";
  }
  if (Platform.OS === "android") {
    await module.setNotificationChannelAsync("reading-reminders", {
      name: "Lembretes de leitura",
      importance: module.AndroidImportance.DEFAULT,
      sound: "default",
    });
    await module.setNotificationChannelAsync("community", {
      name: "Comunidade",
      importance: module.AndroidImportance.DEFAULT,
      sound: "default",
    });
    await module.setNotificationChannelAsync("monthly-retrospective", {
      name: "Retrospectiva mensal",
      importance: module.AndroidImportance.LOW,
      sound: null,
    });
  }
  let permission = await module.getPermissionsAsync();
  if (
    request &&
    permission.status === "undetermined" &&
    permission.canAskAgain &&
    !useNotifications.getState().asked
  ) {
    useNotifications.setState({
      asked: true,
      communityPrompted: true,
      remindAfter: undefined,
    });
    permission = await module.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
  }
  const status =
    permission.granted ||
    permission.ios?.status === module.IosAuthorizationStatus.PROVISIONAL
      ? "granted"
      : permission.status;
  useNotifications.setState({ permission: status });
  return status;
}

let communityPermissionPrompt: Promise<string> | undefined;
export function requestCommunityNotificationsOnce(
  userId?: string,
  syncEnabled = false,
) {
  if (useNotifications.getState().communityPrompted)
    return Promise.resolve(useNotifications.getState().permission);
  if (communityPermissionPrompt) return communityPermissionPrompt;

  communityPermissionPrompt = (async () => {
    const module = await notificationsModule();
    if (!module) return "unavailable";

    const current = await notificationPermission();
    if (current === "unavailable") return current;
    const permission = await module.getPermissionsAsync();
    if (current === "granted" || !permission.canAskAgain) {
      useNotifications.setState({
        communityPrompted: true,
        remindAfter: undefined,
      });
      return current;
    }

    // Persist before opening the system dialog so app resumes cannot ask twice.
    useNotifications.setState({
      asked: true,
      communityPrompted: true,
      remindAfter: undefined,
    });
    const requested = await module.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    const status =
      requested.granted ||
      requested.ios?.status === module.IosAuthorizationStatus.PROVISIONAL
        ? "granted"
        : requested.status;
    useNotifications.setState({ permission: status });
    if (status === "granted")
      await reconcileNotifications(userId, syncEnabled, true, false);
    return status;
  })().catch((error) => {
    if (!useNotifications.getState().communityPrompted)
      communityPermissionPrompt = undefined;
    throw error;
  }).finally(() => {
    if (!useNotifications.getState().communityPrompted)
      communityPermissionPrompt = undefined;
  });

  return communityPermissionPrompt;
}

async function generateUuid(): Promise<string> {
  if (requireOptionalNativeModule("ExpoCrypto")) {
    return (await import("expo-crypto")).randomUUID();
  }
  if (typeof globalThis.crypto?.randomUUID === "function")
    return globalThis.crypto.randomUUID();
  throw new Error(
    "Esta versão precisa do módulo nativo de notificações atualizado.",
  );
}

type Identity = { id: string; secret: string; owner?: string };
let identityPromise: Promise<Identity> | undefined;
async function identity() {
  return (identityPromise ??= (async () => {
    const raw = await SecureStore.getItemAsync("nookly.push.installation");
    if (raw) return JSON.parse(raw) as Identity;
    const value: Identity = {
      id: await generateUuid(),
      secret: `${await generateUuid()}${await generateUuid()}`,
    };
    await SecureStore.setItemAsync(
      "nookly.push.installation",
      JSON.stringify(value),
    );
    return value;
  })().catch((error) => {
    identityPromise = undefined;
    throw error;
  }));
}
let queue: Promise<unknown> = Promise.resolve();
export function reconcileNotifications(
  userId?: string,
  syncEnabled = false,
  touch = false,
  includeReminders = true,
) {
  const scope = notificationScope();
  let stage = "module";
  const work = async () => {
    const module = await notificationsModule();
    if (!module) return reportSync(userId, "push", "module");
    stage = "identity";
    const installation = await identity();
    stage = "permission";
    const permission = await notificationPermission();
    const preferences = notificationPreferences();
    const reminders = async () => {
      const library = useLibraryStore.getState();
      const scheduled = await replaceReminderSchedule({
        installationId: installation.id,
        existing: (await module.getAllScheduledNotificationsAsync()).map(
          (item) => ({ identifier: item.identifier, data: item.content.data }),
        ),
        dates:
          permission === "granted" && scope === notificationScope()
            ? reminderDates(
                preferences,
                readingHistoryDays(library.readingDays, library.readingSessions),
              )
            : [],
        cancel: (identifier) =>
          module.cancelScheduledNotificationAsync(identifier),
        isCurrent: () => scope === notificationScope(),
        schedule: (date) =>
          module.scheduleNotificationAsync({
            content: {
              title: "Um momento para ler",
              body: "Seu livro espera por você. Que tal ler um pouco hoje?",
              sound: "default",
              data: {
                kind: "reading-reminder",
                installationId: installation.id,
                scope,
                url: "https://nooklyapp.site/app/reading-timer",
              },
            },
            trigger: {
              type: module.SchedulableTriggerInputTypes.DATE,
              date,
              channelId: "reading-reminders",
            },
          }),
      });
      if (scope !== notificationScope()) return;
      useNotifications.setState({ scheduled });
      reportSync(userId, "reminders", "ok");
    };
    const push = async () => {
      if (!supabase) return;
      const enabled = Boolean(
        userId &&
        syncEnabled &&
        (preferences.monthlyEnabled || preferences.likesEnabled || preferences.followsEnabled) &&
        permission === "granted",
      );
      if (installation.owner && (!enabled || installation.owner !== userId)) {
        stage = "detach";
        const { error } = await supabase.functions.invoke("push-notifications", {
          body: {
            action: "detach",
            installationId: installation.id,
            secret: installation.secret,
            ownerId: installation.owner,
          },
        });
        if (error) throw error;
        delete installation.owner;
        await SecureStore.setItemAsync(
          "nookly.push.installation",
          JSON.stringify(installation),
        );
      }
      if (scope !== notificationScope()) return;
      if (!enabled) return reportSync(userId, "push", permission === "granted" ? "disabled" : permission);
      stage = "token";
      const token = (
        await module.getExpoPushTokenAsync({
          projectId:
            Constants.easConfig?.projectId ??
            Constants.expoConfig?.extra?.eas?.projectId,
        })
      ).data;
      if (scope !== notificationScope()) return;
      stage = "session";
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (scope !== notificationScope()) return;
      if (!session || session.user.id !== userId) return reportSync(userId, "push", "session");
      stage = "register";
      const { error } = await supabase.functions.invoke("push-notifications", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: {
          action: "register",
          monthlyEnabled: preferences.monthlyEnabled,
          likesEnabled: preferences.likesEnabled,
          followsEnabled: preferences.followsEnabled,
          installationId: installation.id,
          secret: installation.secret,
          token,
          platform: Platform.OS,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          touch,
        },
      });
      if (error) throw error;
      stage = "persist";
      installation.owner = userId;
      await SecureStore.setItemAsync(
        "nookly.push.installation",
        JSON.stringify(installation),
      );
      reportSync(userId, "push", "ok");
    };
    // Local alarms and remote enrollment must not block one another.
    stage = "local";
    const [remote, local] = await Promise.allSettled([
      push(),
      includeReminders ? reminders() : Promise.resolve(),
    ]);
    if (local.status === "rejected") reportSync(userId, "reminders", "schedule");
    if (remote.status === "rejected") throw remote.reason;
    if (local.status === "rejected") { stage = "local"; throw local.reason; }
  };
  const result = queue.then(work, work);
  queue = result.catch(() => {
    if (stage !== "local") reportSync(userId, "push", stage);
  });
  return result;
}
