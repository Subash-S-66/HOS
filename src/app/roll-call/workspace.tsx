"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { changeRegister, loadRegister } from "./actions";
import {
  statuses,
  type Change,
  type Register,
  type Session,
  type Status,
} from "./types";

const localDate = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
};
const displayDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
type Apply = (change: Change, message: string) => Promise<boolean>;

function SessionForm({
  session,
  apply,
  done,
}: {
  session?: Session;
  apply: Apply;
  done: (id: string) => void;
}) {
  const [title, setTitle] = useState(session?.title || "");
  const [start, setStart] = useState(session ? localDate(session.start) : "");
  const [id] = useState(
    () => session?.id || crypto.randomUUID().replaceAll("-", "").slice(0, 24),
  );
  async function save(e: FormEvent) {
    e.preventDefault();
    if (
      await apply(
        {
          kind: session ? "edit" : "create",
          id,
          title,
          start: new Date(start).toISOString(),
        },
        "Session saved.",
      )
    )
      done(id);
  }
  return (
    <form className="roll-panel roll-form" onSubmit={save}>
      <h2>{session ? "Edit session" : "Schedule a session"}</h2>
      <p>
        {session?.linked
          ? "These edits apply to Roll Call. Public event signups stay linked."
          : "A manual session has its own schedule and roster."}
      </p>
      <label>
        Session title
        <input
          required
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        Start time · local
        <input
          type="datetime-local"
          required
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <div className="roll-buttons">
        <button className="gold-button">Save session</button>
        <button type="button" onClick={() => done(session?.id || "")}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Directory({
  data,
  session,
  apply,
}: {
  data: Register;
  session?: Session;
  apply: Apply;
}) {
  const [names, setNames] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const enlisted = new Set(session?.rows.map((r) => r.key));
  const available = data.members.filter(
    (m) =>
      !enlisted.has(m.key) &&
      m.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const selection = picked.filter((key) => !enlisted.has(key));
  async function add(e: FormEvent) {
    e.preventDefault();
    const list = names
      .split(/[,\n]/)
      .map((n) => n.trim())
      .filter(Boolean);
    if (
      await apply(
        { kind: "members", names: list },
        "Members saved to the directory.",
      )
    )
      setNames("");
  }
  return (
    <aside className="roll-panel directory">
      <Users size={20} />
      <h2>Member directory</h2>
      <form onSubmit={add}>
        <label>
          Save game names
          <textarea
            required
            rows={3}
            value={names}
            placeholder={"One name per line, or separate with commas"}
            onChange={(e) => setNames(e.target.value)}
          />
        </label>
        <button className="ghost-button">Save members</button>
      </form>
      {session && (
        <>
          <hr />
          <label>
            Pick members for this session
            <input
              type="search"
              placeholder="Find a saved member"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="member-list">
            {available.map((m) => (
              <label key={m.key}>
                <input
                  type="checkbox"
                  checked={picked.includes(m.key)}
                  onChange={(e) =>
                    setPicked(
                      e.target.checked
                        ? [...picked, m.key]
                        : picked.filter((k) => k !== m.key),
                    )
                  }
                />
                {m.name}
              </label>
            ))}
            {!available.length && (
              <p>
                {data.members.length
                  ? "No matching members available to add."
                  : "Save game names above to start your directory."}
              </p>
            )}
          </div>
          <button
            className="gold-button"
            disabled={!selection.length}
            onClick={async () => {
              if (
                await apply(
                  { kind: "enroll", id: session.id, keys: selection },
                  "Members added to the roster.",
                )
              )
                setPicked([]);
            }}
          >
            Add selected ({selection.length})
          </button>
        </>
      )}
      {!session && <p>{data.members.length} saved members</p>}
    </aside>
  );
}

export default function RollCallWorkspace({
  requested,
}: {
  requested: string;
}) {
  const [data, setData] = useState<Register>();
  const [selected, setSelected] = useState(requested);
  const [mode, setMode] = useState<"view" | "edit" | "create">("view");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const revision = useRef(0);
  const writing = useRef(false);
  const refresh = useCallback(async () => {
    const seq = ++revision.current;
    try {
      const fresh = await loadRegister();
      if (seq !== revision.current) return;
      setData(fresh);
      setSelected((current) =>
        fresh.sessions.some((s) => s.id === current)
          ? current
          : (
              fresh.sessions.find(
                (s) => !s.archived && Date.parse(s.start) >= Date.now(),
              ) || fresh.sessions.at(-1)
            )?.id || "",
      );
      setError("");
    } catch {
      if (seq === revision.current)
        setError(
          "Could not load Roll Call. Check your connection and officer session, then refresh.",
        );
    }
  }, []);
  useEffect(() => {
    const update = () => {
      if (!document.hidden && !writing.current) void refresh();
    };
    const initial = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 20000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);
  const apply: Apply = async (change, message) => {
    if (writing.current) return false;
    writing.current = true;
    revision.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await changeRegister(change);
      if (result.error) {
        setError(result.error);
        return false;
      }
      await refresh();
      setNotice(message);
      return true;
    } catch {
      setError(
        "Could not confirm the change. Refresh the roster before retrying.",
      );
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  const active = data?.sessions.find((s) => s.id === selected);
  return (
    <>
      {error && (
        <p className="roll-error" role="alert">
          {error} <button onClick={refresh}>Refresh</button>
        </p>
      )}
      <div role="status" className="roll-notice">
        {notice}
      </div>
      {!data ? (
        <p aria-live="polite">{error ? "" : "Loading roster…"}</p>
      ) : (
        <fieldset disabled={busy} className="roll-work">
          <div className="roll-tools">
            <label>
              Session
              <select
                value={selected}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setMode("view");
                  setNotice("");
                }}
              >
                {!data.sessions.length && (
                  <option value="">No sessions yet</option>
                )}
                {data.sessions.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.title} · {displayDate(s.start)}
                    {s.archived ? " · Archived" : ""}
                  </option>
                ))}
              </select>
            </label>
            <button className="ghost-button" onClick={() => setMode("create")}>
              <Plus size={15} /> New session
            </button>
            <button
              aria-label="Refresh roster"
              className="roll-refresh"
              onClick={refresh}
            >
              <RefreshCw size={16} />
            </button>
          </div>
          <div className="roll-columns">
            <div>
              {mode === "create" || (mode === "edit" && active) ? (
                <SessionForm
                  key={mode + selected}
                  session={mode === "edit" ? active : undefined}
                  apply={apply}
                  done={(id) => {
                    if (id) setSelected(id);
                    setMode("view");
                  }}
                />
              ) : active ? (
                <section className="roll-panel">
                  <div className="roster-heading">
                    <div>
                      <p className="eyeline">
                        {active.linked ? "Linked event" : "Manual session"}
                        {active.archived && " · Archived"}
                      </p>
                      <h2>{active.title}</h2>
                      <p>
                        <CalendarDays size={14} /> {displayDate(active.start)}
                      </p>
                    </div>
                    <button onClick={() => setMode("edit")}>
                      Edit session
                    </button>
                  </div>
                  <div className="roll-summary">
                    {Object.entries(statuses).map(([key, s]) => (
                      <span className={"status-label " + key} key={key}>
                        <i />
                        {
                          active.rows.filter((r) => r.status === key).length
                        }{" "}
                        {s.label}
                      </span>
                    ))}
                  </div>
                  <h3>
                    Attendance roster <small>({active.rows.length})</small>
                  </h3>
                  {active.rows.length ? (
                    <ul className="roster">
                      {active.rows.map((row) => (
                        <li key={row.key}>
                          <span>
                            <strong>{row.name}</strong>
                            <small>
                              {row.source ? "Event signup" : "Added by officer"}
                            </small>
                          </span>
                          <div>
                            <select
                              aria-label={"Attendance for " + row.name}
                              className={"attendance " + row.status}
                              value={row.status}
                              onChange={(e) =>
                                void apply(
                                  {
                                    kind: "status",
                                    id: active.id,
                                    key: row.key,
                                    status: e.target.value as Status,
                                  },
                                  "Attendance updated.",
                                )
                              }
                            >
                              {Object.entries(statuses).map(([value, s]) => (
                                <option value={value} key={value}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                            {!row.source && (
                              <button
                                className="remove"
                                aria-label={
                                  "Remove " + row.name + " from roster"
                                }
                                onClick={() =>
                                  void apply(
                                    {
                                      kind: "remove",
                                      id: active.id,
                                      key: row.key,
                                    },
                                    "Member removed from this roster.",
                                  )
                                }
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>
                      Pick saved members to start the roster.
                      {active.linked &&
                        " Signups from Events appear here automatically."}
                    </p>
                  )}
                  {active.linked && (
                    <Link href="/events" className="roll-link">
                      Open alliance Events <ChevronRight size={15} />
                    </Link>
                  )}
                </section>
              ) : (
                <section className="roll-panel">
                  <h2>No sessions yet</h2>
                  <p>
                    Schedule a manual session above. Events scheduled on the
                    Events page appear here automatically.
                  </p>
                </section>
              )}
            </div>
            {mode !== "create" && (
              <Directory
                key={selected}
                data={data}
                session={active}
                apply={apply}
              />
            )}
          </div>
        </fieldset>
      )}
    </>
  );
}
