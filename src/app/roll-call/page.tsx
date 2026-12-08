import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import { getAdminSession } from "@/lib/auth";
import RollCallWorkspace from "./workspace";
import { statuses } from "./types";
import "./roll-call.css";

export const metadata = {
  title: "Roll Call",
  robots: { index: false, follow: false },
};

export default async function RollCallPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  const session = await getAdminSession();
  const requested = (await searchParams).event;
  const id =
    typeof requested === "string" && /^[a-f0-9]{24}$/.test(requested)
      ? requested
      : "";
  return (
    <div className="roll-page hq-width">
      <header className="roll-intro">
        <div>
          <p className="eyeline">
            <span /> Alliance operations
          </p>
          <h1 className="roll-title">Roll Call</h1>
          <p>
            Schedule a session, muster your members, and record who took the
            field.
          </p>
        </div>
        <ClipboardList aria-hidden size={48} strokeWidth={1} />
      </header>
      {session ? (
        <RollCallWorkspace requested={id} />
      ) : (
        <section className="roll-panel">
          <h2>Officer access</h2>
          <p>
            Sign in with your HOS administrator account to manage rosters and
            attendance.
          </p>
          <Link
            href={
              "/admin/login?returnTo=roll-call" + (id ? "&event=" + id : "")
            }
            className="gold-button"
          >
            Sign in to Roll Call <ArrowRight size={15} />
          </Link>
        </section>
      )}
      <aside className="roll-legend" aria-label="Attendance color guide">
        {Object.entries(statuses).map(([key, item]) => (
          <div key={key}>
            <strong className={"status-label " + key}>
              <i />
              {item.label}
            </strong>
            <p>{item.meaning}</p>
          </div>
        ))}
      </aside>
    </div>
  );
}
