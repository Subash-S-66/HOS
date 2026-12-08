"use client";

import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ClipboardList,
  Flag,
  Images,
  Play,
  MessageSquare,
  Shield,
  Swords,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import CommandWheel from "@/components/CommandWheel";
import AllianceStandard from "@/components/AllianceStandard";
import CitadelCamera from "@/components/CitadelCamera";
import { useSiteConfig } from "@/components/SiteProvider";

const Assistant = dynamic(() => import("@/components/AIAssistant"), {
  ssr: false,
});
const stations = [
  {
    title: "Alliance Events",
    text: "Find the next battle and reserve your place.",
    href: "/events",
    image: "council",
    icon: CalendarDays,
  },
  {
    title: "Roll Call",
    text: "Build your roster and record who took the field.",
    href: "/roll-call",
    image: "ledger",
    icon: ClipboardList,
  },
  {
    title: "SVS History",
    text: "Revisit the campaigns of Server 1895.",
    href: "/svs-history",
    image: "rider",
    icon: Flag,
  },
  {title:"Tools",text:"Open the alliance toolkit.",href:"/tools",image:"tools",icon:Wrench},
  {title:"Gallery",text:"Browse the alliance collection.",href:"/gallery",image:"gallery",icon:Images},
  {title:"Alliance chat",text:"Talk with your alliance.",href:"/chat",image:"citadel",icon:MessageSquare},
  {title:"Members",text:"Explore the Server 1895 roster.",href:"https://svs.info/server/1895/alliance/hos",image:"standard-crest",icon:Shield},
];
function socialUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

export default function Home() {
  const { config } = useSiteConfig();
  const youtube = socialUrl(config.youtubeUrl);
  const socials = [
    { title: "Discord", image: "discord", icon: MessageSquare, text: "Join the alliance on Discord.", href: socialUrl(config.discordUrl) },
    { title: "YouTube", image: "youtube", icon: Play, text: "Watch alliance videos.", href: youtube },
  ];
  const compass = youtube
    ? [...stations, { title: "YouTube", href: youtube, icon: Play }]
    : stations;
  return (
    <>
      <section className="citadel">
        <CitadelCamera />
        <div aria-hidden="true" className="citadel-shade" />
        <div aria-hidden="true" className="cinders">
          {Array.from({ length: 9 }, (_, i) => (
            <i
              key={i}
              style={{ left: 12 + i * 9 + "%", animationDelay: -i * 1.7 + "s" }}
            />
          ))}
        </div>
        <div className="hq-width hero-body">
          <p className="eyeline">Evony Server 1895</p>
          <h1>
            House of
            <br />
            <em>Spanking</em>
          </h1>
          <p className="hero-description">
            {config.banner ||
              "The headquarters of House of Spanking on Evony Server 1895. Find your next event or join the alliance."}
          </p>
          <div className="hero-actions">
            <Link href="/events" className="gold-button">
              <Swords size={17} /> View events <ArrowRight size={16} />
            </Link>
            <Link href="/join" className="ghost-button">
              Join the alliance <ArrowUpRight size={15} />
            </Link>
          </div>
          <nav className="hero-socials" aria-label="Alliance social channels">
            {socials.map(({ title, image, href }) => {
              const label = (
                <>
                  <Image src={"/brand/" + image + ".svg"} width={24} height={24} alt="" />
                  {title}
                </>
              );
              return href ? (
                <a key={title} className="ghost-button" href={href} target="_blank" rel="noreferrer">
                  {label}<ArrowUpRight size={15} />
                </a>
              ) : (
                <span key={title} className="ghost-button" aria-disabled="true">
                  {label}<small>Link pending</small>
                </span>
              );
            })}
          </nav>
        </div>

        <a
          className="hero-down"
          href="#command"
          aria-label="Scroll to Command center"
        >
          <ArrowDown size={18} />
        </a>
      </section>
      <section id="command" className="hq-width hq-section">
        <div className="section-cap">
          <span className="eyeline">
            Alliance operations
          </span>
          <h2>Command center</h2>
        </div>
        <CommandWheel items={compass} />
        <AllianceStandard />
        <nav className="command-portals" aria-label="Alliance destinations">
          {[...stations, ...socials].map(({ title, text, href, image, icon: Icon }) => {
            const external = href.startsWith("https:");
            const className = "command-portal portal-" + image;
            const content = (
              <>
                <span className="portal-medal" aria-hidden="true">
                  <Image src={"/brand/" + image + ".webp"} fill sizes="110px" alt="" />
                  <span className="portal-orbit" />
                  <span className="portal-seal"><Icon size={18} /></span>
                </span>
                <span className="portal-caption">
                  <strong>{title}</strong><small>{href ? text : "Link pending"}</small>
                </span>
                {href && <ArrowUpRight className="portal-arrow" size={17} />}
              </>
            );
            return href ? (
              <Link key={title} href={href} className={className}
                target={external ? "_blank" : undefined}
                rel={external ? "noreferrer" : undefined}>
                {content}
              </Link>
            ) : (
              <div key={title} className={className} aria-disabled="true">{content}</div>
            );
          })}
        </nav>
      </section>
      <Assistant />
    </>
  );
}
