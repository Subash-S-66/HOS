import type { ReactNode } from "react";
import { ClipboardList } from "lucide-react";
import "./roll-call.css";

export default function RollCallLayout({ children }: { children: ReactNode }) {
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
      {children}
    </div>
  );
}
