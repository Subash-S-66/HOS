"use client";

import { useRef, useState } from "react";
import { Pencil, X } from "lucide-react";
import { statuses, type Change, type Session, type Status } from "./types";

export function AttendanceGrid({
  session,
  canEdit,
  apply,
  onEmpty,
}: {
  session: Session;
  canEdit: boolean;
  onEmpty: () => void;
  apply: (change: Change, message: string) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState("");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const row = session.rows.find((r) => r.key === key);
  async function save(change: Change, message: string) {
    setPending(true);
    try {
      if (await apply(change, message)) dialog.current?.close();
      else
        setProblem(
          "Could not save this change. Close the editor to see the details.",
        );
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      {[
        session.rows.slice(0, session.capacity),
        session.rows.slice(session.capacity),
      ].map(
        (rows, group) =>
          (group === 0 || rows.length > 0) && (
            <section key={group}>
              {group === 1 && <h3>Additional participants ({rows.length})</h3>}
              <ul
                className="roster-grid"
                aria-label={
                  group ? "Additional participants" : "Participant attendance"
                }
              >
                {rows.map((r) => {
                  const content = (
                    <>
                      <strong>{r.name}</strong>
                      <span className="tile-status">
                        <i />
                        {statuses[r.status].label}
                      </span>
                    </>
                  );
                  return (
                    <li key={r.key} className={"roster-tile " + r.status}>
                      {canEdit ? (
                        <button
                          type="button"
                          className="tile-face"
                          aria-label={"Edit attendance for " + r.name}
                          onClick={() => {
                            setKey(r.key);
                            setProblem("");
                            dialog.current?.showModal();
                          }}
                        >
                          <Pencil size={13} aria-hidden />
                          {content}
                        </button>
                      ) : (
                        <div className="tile-face">{content}</div>
                      )}
                    </li>
                  );
                })}
                {group === 0 &&
                  Array.from(
                    { length: session.capacity - rows.length },
                    (_, index) => (
                      <li
                        key={index}
                        className="roster-tile empty"
                        aria-label="Empty place"
                      >
                        {canEdit ? (
                          <button
                            type="button"
                            className="tile-face"
                            aria-label={
                              "Add member to empty place " +
                              (rows.length + index + 1)
                            }
                            onClick={onEmpty}
                          >
                            +
                          </button>
                        ) : (
                          "—"
                        )}
                      </li>
                    ),
                  )}
              </ul>
            </section>
          ),
      )}
      {canEdit && (
        <dialog
          ref={dialog}
          className="attendance-editor"
          aria-label="Edit participant attendance"
        >
          <button
            type="button"
            className="editor-close"
            aria-label="Close attendance editor"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
          {row ? (
            <>
              <h3>{row.name}</h3>
              <p>{row.source ? "Event signup" : "Added by officer"}</p>
              <label>
                Attendance for {row.name}
                <select
                  aria-label={"Attendance for " + row.name}
                  disabled={pending || session.phase !== "In progress"}
                  value={row.status}
                  onChange={(e) =>
                    void save(
                      {
                        kind: "status",
                        id: session.id,
                        key,
                        status: e.target.value as Status,
                      },
                      "Attendance updated.",
                    )
                  }
                >
                  {Object.entries(statuses).map(([value, s]) => (
                    <option key={value} value={value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              {session.phase !== "In progress" && (
                <p>Attendance can be marked once the event starts.</p>
              )}
              {
                <button
                  disabled={pending}
                  className="remove"
                  onClick={() =>
                    void save(
                      { kind: "remove", id: session.id, key },
                      "Member removed from this roster.",
                    )
                  }
                >
                  Remove from Roll Call
                </button>
              }
            </>
          ) : (
            <p>Member has left this roster.</p>
          )}
          {problem && <p role="alert">{problem}</p>}
        </dialog>
      )}
    </>
  );
}
