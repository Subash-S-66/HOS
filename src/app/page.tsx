"use client";

import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ClipboardList,
  Flag,
  Images,
  MessageSquare,
  Shield,
  Swords,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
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
];
export default function Home() {
  const { config } = useSiteConfig();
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
          <p className="eyeline">
            <span />
            Evony <b>◆</b> Server 1895
          </p>
          <h1>
            House of
            <br />
            <em>Spanking</em>
          </h1>
          <p className="hero-description">
            {config.banner ||
              "Power through unity. The alliance headquarters for Evony Server 1895."}
          </p>
          <div className="hero-actions">
            <Link href="/events" className="gold-button">
              <Swords size={17} /> View events <ArrowRight size={16} />
            </Link>
            <Link href="/join" className="ghost-button">
              Join the alliance <ArrowUpRight size={15} />
            </Link>
          </div>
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
            <span /> Alliance operations
          </span>
          <h2>Command center</h2>
        </div>
        <AllianceStandard />
        <div className="station-grid">
          {stations.map(({ title, text, href, image, icon: Icon }) => (
            <Link key={href} href={href} className="station">
              <Image
                src={"/brand/" + image + ".webp"}
                fill
                sizes="(max-width: 700px) 100vw, 33vw"
                alt=""
              />
              <span className="station-shade" />
              <span className="station-content">
                <Icon size={21} />
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
              <ArrowUpRight className="station-arrow" size={18} />
            </Link>
          ))}
        </div>
        <div className="atlas-links">
          {[
            { name: "Tools", href: "/tools", icon: Wrench },
            { name: "Gallery", href: "/gallery", icon: Images },
          ].map(({ name, href, icon: Icon }) => (
            <Link href={href} key={href} className="atlas-link">
              <span className="atlas-dial">
                <Image
                  src={"/brand/" + name.toLowerCase() + ".webp"}
                  fill
                  sizes="120px"
                  alt=""
                />
              </span>
              <span>
                <Icon size={17} />
                <strong>{name}</strong>
              </span>
              <ArrowUpRight size={18} />
            </Link>
          ))}
        </div>
        <nav className="field-links" aria-label="More alliance resources">
          <Link href="/chat">
            <MessageSquare /> Alliance chat
          </Link>

          <a
            href="https://svs.info/server/1895/alliance/hos"
            rel="noreferrer"
            target="_blank"
          >
            <Shield /> Members <ArrowUpRight />
          </a>
        </nav>
      </section>
      <Assistant />
    </>
  );
}
