"use client";

import { create } from "zustand";

/** Which fixed bottom bars are on screen, so floating buttons (chat) can sit above them instead of covering them. */
interface BottomBarState {
  buyBarVisible: boolean;
  setBuyBarVisible: (visible: boolean) => void;
}

export const useBottomBarStore = create<BottomBarState>((set) => ({
  buyBarVisible: false,
  setBuyBarVisible: (visible) => set((state) => (state.buyBarVisible === visible ? state : { buyBarVisible: visible })),
}));
