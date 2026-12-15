import type { ThemeId } from "./types";

const STORAGE_KEY = "soundpage.theme.v1";

export interface ThemeDefinition {
  id: ThemeId;
  label: string;
  english: string;
  tagline: string;
  description: string;
  canvas: string;
  scheme: "light" | "dark";
}

export const THEMES: ThemeDefinition[] = [
  {
    id: "classic",
    label: "经典",
    english: "CLASSIC",
    tagline: "纸页 · 墨色 · 朱砂",
    description: "原始工作台配色：暖纸底色、墨色文字与朱砂强调，适合长时间阅读与备稿。",
    canvas: "#efebe2",
    scheme: "light",
  },
  {
    id: "light",
    label: "浅色",
    english: "LIGHT",
    tagline: "白昼 · 通透 · 克制",
    description: "Apple 式浅色材质：近白底、纯白浮层、细描边与更低饱和的中性层级。",
    canvas: "#f5f5f7",
    scheme: "light",
  },
  {
    id: "dark",
    label: "深色",
    english: "DARK",
    tagline: "深空 · 暖墨 · 柔光",
    description: "Apple 式深色材质：石墨底、抬升的浮层与更柔和的暖色强调，夜间同样清晰。",
    canvas: "#0e0e10",
    scheme: "dark",
  },
];

const THEME_IDS: ThemeId[] = ["classic", "dark", "light"];

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEME_IDS as string[]).includes(value);
}

export function readCachedTheme(): ThemeId {
  try {
    const cached = window.localStorage.getItem(STORAGE_KEY);
    if (isThemeId(cached)) return cached;
  } catch {
    // localStorage can be unavailable in hardened webviews.
  }
  return "classic";
}

export function applyTheme(theme: ThemeId) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme === "dark" ? "dark" : "light";
  const definition = THEMES.find((item) => item.id === theme) ?? THEMES[0];
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = definition.canvas;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignore storage failures; the backend still persists the theme.
  }
}

interface ViewTransitionDocument {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
}

/**
 * Apply a theme change with a circular, origin-anchored View Transition.
 * Falls back to an instant swap when the API or motion preference says no.
 */
export function transitionTheme(mutate: () => void, origin?: { x: number; y: number } | null) {
  const doc = document as unknown as ViewTransitionDocument;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  if (!doc.startViewTransition || reduceMotion) {
    mutate();
    return;
  }
  const root = document.documentElement;
  if (origin) {
    root.style.setProperty("--theme-origin-x", `${origin.x}px`);
    root.style.setProperty("--theme-origin-y", `${origin.y}px`);
  } else {
    root.style.removeProperty("--theme-origin-x");
    root.style.removeProperty("--theme-origin-y");
  }
  root.classList.add("is-theme-transitioning");
  const transition = doc.startViewTransition(() => mutate());
  void transition.finished.finally(() => {
    root.classList.remove("is-theme-transitioning");
  });
}
