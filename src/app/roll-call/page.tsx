import { ClipboardList } from "lucide-react";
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
            See who signed up, who played, and how the alliance turned out for
            past events.
          </p>
        </div>
        <ClipboardList aria-hidden size={48} strokeWidth={1} />
      </header>
      <RollCallWorkspace requested={id} canEdit={Boolean(session)} />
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
