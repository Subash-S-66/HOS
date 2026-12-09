"use client";

import { ThemeButton } from "./SiteTheme";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, Shield, Swords, X } from "lucide-react";
import { useSiteConfig } from "./SiteProvider";

const primary = [
  ["Headquarters", "/"],
  ["Events", "/events"],
  ["Roll Call", "/roll-call"],
    ["Hive Map", "/hive-map"],
  ["Gallery", "/gallery"],
];

export default function SiteHeader() {
  const pathname = usePathname();
  const { config } = useSiteConfig();
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  if (pathname.startsWith("/admin")) return null;
  const extra = [
    ["Tools", "/tools"],
    ["Chat", "/chat"],
    ["Members", "https://svs.info/server/1895/alliance/hos"],
    ["SVS History", "/svs-history"],
    ["Join HOS", "/join"],
    ["Discord", config.discordUrl],
    ["YouTube", config.youtubeUrl],
  ].filter(([, href]) => href);
  function navLink([title, href]: string[]) {
    return (
      <Link
        key={href}
        href={href}
        onClick={() => setOpen(false)}
        aria-current={pathname === href ? "page" : undefined}
        target={href.startsWith("https:") ? "_blank" : undefined}
        rel={href.startsWith("https:") ? "noreferrer" : undefined}
      >
        {title}
      </Link>
    );
  }
  return (
    <header className="hq-header" ref={header}>
      <div className="hq-bar">
        <Link
          href="/"
          className="hq-brand"
          onClick={() => setOpen(false)}
          aria-label="HOS headquarters"
        >
          <span className="hq-sigil">
            <Swords size={25} strokeWidth={1.45} />
          </span>
          <strong>HOS</strong>
          <span className="hq-brand-sub">Alliance HQ</span>
        </Link>
        <nav className="hq-primary" aria-label="Main navigation">
          {primary.map(navLink)}
        </nav>
        <button
          ref={toggle}
          className="hq-menu"
          aria-label="Alliance navigation"
          aria-expanded={open}
          aria-controls="alliance-links"
          onClick={() => setOpen(!open)}
        >
          <span>Explore</span>
          {open ? (
            <X size={16} />
          ) : (
            <>
              <ChevronDown className="wide-icon" size={15} />
              <Menu className="mobile-icon" size={21} />
            </>
          )}
        </button>
        <ThemeButton />
        <Link href="/admin" prefetch={false} className="hq-admin">
          <Shield size={14} /> Admin
        </Link>
        {open && (
          <nav
            id="alliance-links"
            className="hq-popover"
            aria-label="Alliance directory"
          >
            <div className="hq-mobile-links">{primary.map(navLink)}</div>
            {extra.map(navLink)}
          </nav>
        )}
      </div>
    </header>
  );
}
