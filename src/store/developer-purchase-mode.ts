import { create } from 'zustand';

export const IS_DEV_BUILD = typeof __DEV__ === 'undefined'
  ? process.env.NODE_ENV !== 'production'
  : __DEV__;

type DeveloperPurchaseMode = {
  purchaseTesting: boolean;
  setPurchaseTesting: (enabled: boolean) => void;
};

export const useDeveloperPurchaseMode = create<DeveloperPurchaseMode>((set) => ({
  purchaseTesting: false,
  setPurchaseTesting: (enabled) => {
    if (IS_DEV_BUILD) set({ purchaseTesting: enabled });
  },
}));
