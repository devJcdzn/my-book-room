import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { NotificationPreferences } from "@/src/utils/notifications";

type State = {
  scopes: Record<string, NotificationPreferences>;
  scheduled: string[];
  invitation: "unseen" | "pending" | "resolved";
  remindAfter?: number;
  asked: boolean;
  communityPrompted: boolean;
  lastResponse?: string;
  permission: string;
  hydrated: boolean;
};
export const useNotifications = create<State>()(
  persist<State>(
    () => ({
      scopes: {},
      scheduled: [],
      invitation: "unseen",
      asked: false,
      communityPrompted: false,
      permission: "undetermined",
      hydrated: false,
    }),
    {
      name: "nookly:notifications:v1",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        ...state,
        hydrated: false,
        permission: "undetermined",
      }),
      onRehydrateStorage: () => () =>
        useNotifications.setState({ hydrated: true }),
    },
  ),
);
