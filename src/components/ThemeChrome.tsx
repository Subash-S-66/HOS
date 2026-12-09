"use client";

import { useReducedMotion } from "framer-motion";
import FoundationHeader from "./FoundationHeader";
import FoundationFooter from "./FoundationFooter";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import ThreeBackgroundWrapper from "./ThreeBackgroundWrapper";
import { useFoundationTheme } from "./SiteTheme";

export function ThemeChrome() {
  const foundation = useFoundationTheme();
  const reducedMotion = useReducedMotion();

  return foundation ? (
    <>
      <div
        data-foundation-theme
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
      >
        {reducedMotion === false && <ThreeBackgroundWrapper />}
      </div>
      <FoundationHeader />
    </>
  ) : (
    <SiteHeader />
  );
}

export function ThemeFooter() {
  return useFoundationTheme() ? <FoundationFooter /> : <SiteFooter />;
}
