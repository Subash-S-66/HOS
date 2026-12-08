"use client";
import { usePathname } from "next/navigation";
import { useSiteConfig } from "./SiteProvider";
export default function SiteFooter() {
  const path = usePathname();
  const { config } = useSiteConfig();
  if (path !== "/") return null;
  return (
    <footer className="hq-footer">
      <div className="hq-width">
        {config.footer || "House of Spanking · Server 1895"}
      </div>
    </footer>
  );
}
