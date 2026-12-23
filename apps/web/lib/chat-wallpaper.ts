"use client";
import { create } from "zustand";

export const wallpaperConfig = [
  { id: "cozy", name: "Cozy Doodles" },
  { id: "dhaka", name: "Dhaka Nights" },
  { id: "rain", name: "Rainy Window" },
  { id: "peach", name: "Peach Sunset" },
  { id: "default", name: "Default" },
] as const;
export type WallpaperId = (typeof wallpaperConfig)[number]["id"];
type Appearance = { id: WallpaperId; brightness: number; blur: number };
const key = "strangersmeet_chat_appearance_v1";
export const original: Appearance = { id: "default", brightness: 100, blur: 0 };

function restore(): Appearance {
  if (typeof window === "undefined") return original;
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    const theme = wallpaperConfig.find(({ id }) => id === value?.id);
    if (!theme || theme.id === "default") return original;
    const { brightness, blur } = value;
    return {
      id: theme.id,
      brightness:
        Number.isInteger(brightness) && brightness >= 40 && brightness <= 140
          ? brightness
          : 100,
      blur: Number.isInteger(blur) && blur >= 0 && blur <= 10 ? blur : 0,
    };
  } catch {
    return original;
  }
}

export const useChatWallpaper = create<{
  saved: Appearance;
  draft?: Appearance;
}>(() => ({ saved: restore() }));

export function preview(change: Partial<Appearance>) {
  useChatWallpaper.setState(({ saved, draft }) => ({
    draft: { ...(draft ?? saved), ...change },
  }));
}

export function dismiss() {
  useChatWallpaper.setState({ draft: undefined });
}

export function apply() {
  const { draft } = useChatWallpaper.getState();
  if (!draft) return;
  const saved = draft.id === "default" ? original : draft;
  useChatWallpaper.setState({ saved, draft: undefined });
  try {
    localStorage.setItem(key, JSON.stringify(saved));
  } catch {
    // Keep the selection for subsequent rooms in this tab.
  }
}
