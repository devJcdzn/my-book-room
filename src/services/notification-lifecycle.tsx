import { router, usePathname, useRootNavigationState } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import { showAlert } from "@/src/components/app-dialog";
import { useAuth } from "@/src/providers/auth-provider";
import { ACCOUNT_SYNC_ENABLED } from "@/src/config/features";
import { useLibraryStore } from "@/src/store/library-store";
import { receiveDeepLink } from "./deep-links";
import {
  notificationsModule,
  notificationPermission,
  notificationScope,
  requestCommunityNotificationsOnce,
  reconcileNotifications,
  useNotifications,
} from "./notifications";

export function NotificationLifecycle() {
  const { user, isLoading } = useAuth();
  const hydrated = useLibraryStore((state) => state._hasHydrated);
  const notificationHydrated = useNotifications((state) => state.hydrated);
  const invitation = useNotifications((state) => state.invitation);
  const reward = useLibraryStore((state) => state.onboardingRewardPending);
  const paywall = useLibraryStore(state => state.onboardingPaywallPending);
  const status = useLibraryStore(state => state.onboardingStatus);
  const pathname = usePathname();
  const root = useRootNavigationState();
  const remindAfter = useNotifications(state => state.remindAfter);
  const communityPrompted = useNotifications(state => state.communityPrompted);
  useEffect(() => {
    if (
      communityPrompted ||
      invitation === "pending" ||
      isLoading ||
      !hydrated ||
      !notificationHydrated ||
      !root?.key ||
      reward ||
      paywall ||
      !["completed", "skipped"].includes(status) ||
      ["/onboarding", "/onboarding-reward", "/notifications", "/plus", "/auth/callback"].includes(pathname)
    ) return;

    let active = true;
    const timer = setTimeout(() => {
      if (active)
        void requestCommunityNotificationsOnce(user?.id, ACCOUNT_SYNC_ENABLED).catch(() => {});
    }, 1000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    communityPrompted,
    invitation,
    user?.id,
    isLoading,
    hydrated,
    notificationHydrated,
    root?.key,
    reward,
    paywall,
    status,
    pathname,
  ]);
  useEffect(() => {
    if (!remindAfter || !root?.key || isLoading || !hydrated || !notificationHydrated ||
        reward || paywall || status !== "completed" || pathname !== "/") return;
    let active = true;
    const suggest = async () => {
      const state = useNotifications.getState();
      if (!state.remindAfter || Date.now() < state.remindAfter) return;
      const permission = await notificationPermission().catch(() => undefined);
      if (!active || !permission || !useNotifications.getState().remindAfter || AppState.currentState !== "active") return;
      useNotifications.setState({ remindAfter: undefined });
      if (permission === "granted" || permission === "unavailable") return;
      showAlert("Ativar notificações?", "Escolha seus lembretes de leitura e avisos da comunidade.", [
        { text: "Agora não", style: "cancel" },
        { text: "Configurar", onPress: () => router.push({ pathname: "/notifications", params: { from: "settings" } }) },
      ]);
    };
    const timer = setTimeout(suggest, 1000);
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") suggest();
    });
    return () => { active = false; clearTimeout(timer); listener.remove(); };
  }, [remindAfter, root?.key, isLoading, hydrated, notificationHydrated, reward, paywall, status, pathname]);
  useEffect(() => {
    if (!isLoading && hydrated && notificationHydrated && paywall && !reward
      && invitation !== 'pending' && ['completed', 'skipped'].includes(status) && root?.key
      && !['/onboarding-reward', '/notifications', '/onboarding', '/auth/callback', '/plus'].includes(pathname)) {
      router.replace({ pathname: '/plus', params: { from: 'onboarding' } });
    }
  }, [isLoading, hydrated, notificationHydrated, paywall, reward, invitation, status, root?.key, pathname]);
  useEffect(() => {
    if (
      !isLoading &&
      hydrated &&
      notificationHydrated &&
      invitation === "pending" &&
      !reward &&
      root?.key &&
      ![
        "/notifications",
        "/onboarding-reward",
        "/onboarding",
        "/auth/callback",
      ].includes(pathname)
    )
      router.replace("/notifications");
  }, [
    isLoading,
    hydrated,
    notificationHydrated,
    invitation,
    reward,
    root?.key,
    pathname,
  ]);
  useEffect(() => {
    if (isLoading || !hydrated || !notificationHydrated || !root?.key) return;
    let active = true;
    const refresh = (touch = false) => {
      if (active)
        void reconcileNotifications(
          user?.id,
          ACCOUNT_SYNC_ENABLED,
          touch,
        ).catch(() => {
          // Offline enrollment is retried on the next foreground or preference change.
        });
    };
    refresh(true);
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh(true);
    });
    const library = useLibraryStore.subscribe((state, previous) => {
      if (
        state.readingDays !== previous.readingDays ||
        state.readingSessions !== previous.readingSessions
      )
        refresh();
    });
    const preferences = useNotifications.subscribe((state, previous) => {
      if (state.scopes !== previous.scopes) refresh();
    });
    let removeListeners = () => {};
    void notificationsModule()
      .then(async (module) => {
        if (!module || !active) return;
        const response = async (
          value: import("expo-notifications").NotificationResponse | null,
        ) => {
          if (!value || !active) return;
          const request = value.notification.request;
          const data = request.content.data ?? {};
          if (
            !["reading-reminder", "monthly-retrospective", "community"].includes(
              String(data?.kind),
            )
          )
            return;
          const id = `${request.identifier}:${value.actionIdentifier}`;
          if (useNotifications.getState().lastResponse === id) return;
          useNotifications.setState({ lastResponse: id });
          await module.clearLastNotificationResponseAsync();
          if (
            (data.scope && data.scope !== notificationScope()) ||
            (data.ownerId && data.ownerId !== user?.id)
          )
            return;
          if (data.kind === "community" && user?.id && data.ownerId === user.id) {
            router.push({ pathname: "/community", params: { view: "notifications" } });
            return;
          }
          if (typeof data.url === "string") {
            const path = await receiveDeepLink(data.url);
            if (active && path === "/open-link") router.replace("/open-link");
          }
        };
        const subscription = module.addNotificationResponseReceivedListener(
          (value) => {
            void response(value).catch(() => {});
          },
        );
        const token = module.addPushTokenListener(() => refresh());
        removeListeners = () => {
          subscription.remove();
          token.remove();
        };
        await response(await module.getLastNotificationResponseAsync());
      })
      .catch(() => {});
    return () => {
      active = false;
      foreground.remove();
      library();
      preferences();
      removeListeners();
    };
  }, [user?.id, isLoading, hydrated, notificationHydrated, root?.key]);
  return null;
}
