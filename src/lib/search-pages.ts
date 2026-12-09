import type { Metadata } from "next";

export const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.evonyhos1895.me");
const publicPages = {
  "/": ["Evony Server 1895 | House of Spanking (HOS) Alliance", "House of Spanking (HOS) is an alliance on Evony Server 1895. Find alliance events, check attendance, explore SvS history, and apply to join."],
  "/events": ["Alliance Events", "Find HOS alliance events on Evony Server 1895, check the schedule, and sign up for battle."],
  "/gallery": ["Alliance Gallery", "Browse images shared by the House of Spanking community on Evony Server 1895."],
  "/tools": ["Alliance Tools", "Explore tools selected by HOS leadership for Evony Server 1895 players."],
  "/join": ["Join House of Spanking", "Apply to join the HOS alliance on Evony Server 1895."],
  "/svs-history": ["Server vs Server History", "Revisit Server 1895 SvS campaigns and explore the alliance battle archive."],
  "/war": ["War Command", "Find HOS campaign history and Server vs Server reports for Evony Server 1895."],
  "/chat": ["Alliance Chat", "Connect with other House of Spanking players in the Server 1895 alliance chat."],
  "/leaderboard": ["Alliance Leaderboard", "Check the publication status of the HOS alliance activity rankings for Evony Server 1895."],
} as const;

const noindexPages = new Set<string>(["/leaderboard", "/war"]);
export const indexablePaths = Object.keys(publicPages).filter(
  (path) => !noindexPages.has(path),
);

export function pageMetadata(path: keyof typeof publicPages): Metadata {
  const [label, description] = publicPages[path];
  const title = path === "/" ? label : label + " | HOS · Evony Server 1895";
  const url = new URL(path, siteUrl).href;
  const images = [new URL("/brand/og-banner.png", siteUrl).href];
  return {
    title: { absolute: title }, description, alternates: { canonical: url },
    ...(noindexPages.has(path) && { robots: { index: false, follow: true } }),
    openGraph: { type: "website", siteName: "HOS · Evony Server 1895", url, title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
