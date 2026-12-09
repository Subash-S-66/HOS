import RollCallWorkspace from "./workspace";
import { statuses } from "./types";

export const metadata = {
  title: "Roll Call",
  robots: { index: false, follow: false },
};

export default async function RollCallPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string; edit?: string; tab?: string }>;
}) {
  const { event: requested, edit, tab } = await searchParams;
  const id =
    typeof requested === "string" && /^[a-f0-9]{24}$/.test(requested)
      ? requested
      : "";
  return (
    <>
      <RollCallWorkspace
        requested={tab === "members" ? "" : id}
        startInMemberStats={tab === "members"}
        startEditing={edit === "1"}
      />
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
