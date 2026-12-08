import type { Metadata, Viewport } from "next";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-600-italic.css";
import "./globals.css";
import { SiteProvider } from "@/components/SiteProvider";
import SiteHeader from "@/components/SiteHeader";
import PageBackButton from "@/components/PageBackButton";
import SiteFooter from "@/components/SiteFooter";
import GlobalNotifications from "@/components/GlobalNotifications";

import { siteUrl } from "@/lib/search-pages";

const SITE_URL = siteUrl.origin;

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),

  title: { default: "HOS · Evony Server 1895", template: "%s | HOS Evony Server 1895" },
  authors: [{ name: "HOS Leadership", url: SITE_URL }],
  creator: "House of Spanking (HOS)",
  publisher: "House of Spanking (HOS)",
  category: "Gaming",

  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      noimageindex: false,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },

  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/hos-crest.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/brand/hos-crest.png", sizes: "512x512", type: "image/png" }],
    shortcut: "/favicon.ico",
  },

  verification: {
    google: "googlefb28afcc616d4253",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "House of Spanking (HOS) — Evony Server 1895",
    alternateName: ["HOS", "HOS Evony 1895", "evonyhos1895"],
    url: SITE_URL,
    description:
      "Official headquarters of House of Spanking (HOS), an alliance on Evony Server 1895.",
    publisher: {
      "@type": "Organization",
      name: "House of Spanking (HOS)",
      url: SITE_URL,
      alternateName: ["HOS", "HOS Evony"],
      sameAs: ["https://svs.info/server/1895/alliance/hos"],
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/brand/hos-crest.png`,
        width: 512,
        height: 512,
      },
    },
  };

  return (
    <html
      lang="en"
      className="h-full antialiased dark"
    >
      <head>
        {/* JSON-LD: WebSite schema for Google Sitelinks */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        {/* Preconnect to external resources for performance */}
        <link rel="preconnect" href="https://res.cloudinary.com" />
        {/* Theme color for mobile browsers */}
        <meta name="theme-color" content="#12120f" />
        <meta name="color-scheme" content="dark" />
        {/* Geo tags to help local/game server discovery */}
        <meta name="application-name" content="HOS — Evony Server 1895" />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground relative selection:bg-hos-red selection:text-white">
        <SiteProvider>
          <SiteHeader />
          <PageBackButton />
          <main className="relative z-10 flex-1 flex flex-col">{children}</main>
          <SiteFooter />
          <GlobalNotifications />
        </SiteProvider>
      </body>
    </html>
  );
}
