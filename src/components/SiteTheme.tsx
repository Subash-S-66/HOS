"use client";

import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { Sparkles } from "lucide-react";

const storageKey = "hos-visual-theme";
const changeEvent = "hos-theme-change";

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

let preference: boolean | undefined;
function readTheme() {
  try {
    return localStorage.getItem(storageKey) === "foundation";
  } catch {
    return preference ?? false;
  }
}

export function useFoundationTheme() {
  return useSyncExternalStore(subscribe, readTheme, () => false);
}

export function ThemeButton() {
  const foundation = useFoundationTheme();

  function switchTheme() {
    const update = () => {
      preference = !foundation;
      try {
        localStorage.setItem(
          storageKey,
          preference ? "foundation" : "headquarters",
        );
      } catch {
        // Keep the selection in memory when storage is unavailable.
      }
      window.dispatchEvent(new Event(changeEvent));
    };

    if (
      document.startViewTransition &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      document.startViewTransition(() => flushSync(update));
    } else {
      update();
    }
  }

  return (
    <button
      type="button"
      className="site-theme-button"
      aria-label="Foundation theme"
      aria-pressed={foundation}
      onClick={switchTheme}
    >
      <Sparkles size={17} aria-hidden />
      <span>Theme</span>
    </button>
  );
}
