import { getAdminSession } from "@/lib/auth";
import RollCallWorkspace from "./workspace";
import { statuses } from "./types";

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
    <>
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
    </>
  );
}
