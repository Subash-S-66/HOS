"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { ChevronRight, Plus, RefreshCw, Users } from "lucide-react";
import { AttendanceGrid } from "./attendance-grid";
import { changeRegister, loadRegister } from "./actions";
import {
  statuses,
  type Change,
  type Register,
  type Section,
  type Session,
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
  const [capacity, setCapacity] = useState<20 | 25>(session?.capacity ?? 25);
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
          capacity,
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
      <label>
        Maximum participants
        <select
          value={capacity}
          onChange={(e) => setCapacity(e.target.value === "20" ? 20 : 25)}
        >
          <option value={20}>20 participants</option>
          <option value={25}>25 participants</option>
        </select>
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
                  disabled={
                    !picked.includes(m.key) &&
                    selection.length >= session.capacity - enlisted.size
                  }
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
            disabled={
              !selection.length ||
              selection.length > session.capacity - enlisted.size
            }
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
  canEdit,
}: {
  requested: string;
  canEdit: boolean;
}) {
  const [data, setData] = useState<Register>();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pinned, setPinned] = useState(requested);
  const [section, setSection] = useState<Section>("current");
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
      setError("");
    } catch {
      if (seq === revision.current)
        setError(
          "Could not load Roll Call. Check your connection, then refresh.",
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
  const pinnedSession = data?.sessions.find((s) => s.id === pinned);
  const tab = pinnedSession?.section ?? section;
  const choices = data?.sessions.filter((s) => s.section === tab) ?? [];
  if (tab === "history") choices.reverse();
  const active = pinnedSession;
  const showDetails = !!active && mode !== "create";
  useEffect(() => {
    if (showDetails && !dialog.current?.open) dialog.current?.showModal();
  }, [showDetails]);
  const sections: [Section, string][] = [
    ["current", "Current"],
    ["history", "History"],
    ["upcoming", "Upcoming"],
  ];
  if (canEdit && data?.sessions.some((s) => s.section === "officer"))
    sections.push(["officer", "Hidden"]);
  const chooseTab = (value: Section) => {
    setSection(value);
    setPinned("");
    setMode("view");
    setNotice("");
  };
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
          <nav className="roll-views" aria-label="Attendance views">
            {sections.map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={tab === value}
                onClick={() => chooseTab(value)}
              >
                {label}{" "}
                <span>
                  {data.sessions.filter((s) => s.section === value).length}
                </span>
              </button>
            ))}
          </nav>
          <div className="roll-tools">
            {canEdit ? (
              <button
                className="ghost-button"
                onClick={() => setMode("create")}
              >
                <Plus size={15} /> New session
              </button>
            ) : (
              <Link
                className="ghost-button"
                href={
                  "/admin/login?returnTo=roll-call" +
                  (active ? "&event=" + active.id : "")
                }
              >
                Admin sign in
              </Link>
            )}
            <button
              aria-label="Refresh roster"
              className="roll-refresh"
              onClick={refresh}
            >
              <RefreshCw size={16} />
            </button>
          </div>
          {canEdit && mode === "create" ? (
            <SessionForm
              apply={apply}
              done={(id) => {
                setPinned(id);
                setMode("view");
              }}
            />
          ) : (
            <>
              {choices.length ? (
                <ul aria-label="Roll call events">
                  {choices.map((item) => (
                    <li className="session-row" key={item.id}>
                      <div className="session-head">
                      <strong title={item.title}>{item.title}</strong>
                      <time dateTime={item.start}>
                        {displayDate(item.start)}
                      </time>
                      <button
                        className="ghost-button"
                        aria-label={"View " + item.title}
                        onClick={() => setPinned(item.id)}
                      >
                        View
                      </button>
                      </div>
                      <div className="session-stats">
                        <span>{item.rows.length}/{item.capacity} participants</span>
                        <span>{item.phase}</span>
                        {item.phase === "Ended" && Object.entries(statuses).map(([key, status]) => (
                          <span key={key} className={key}>
                            {item.rows.filter(row => row.status === key).length} {key === "played" ? "Played" : key === "signed" ? "Unmarked" : status.label}
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No {tab === "history" ? "past" : tab} rosters yet.</p>
              )}
              {canEdit && !active && <Directory data={data} apply={apply} />}
            </>
          )}
          {active && showDetails && (
            <dialog
              ref={dialog}
              className="session-dialog"
              aria-labelledby="session-title"
              onClose={(event) => {
                if (event.target !== event.currentTarget) return;
                setSection(active.section);
                setPinned("");
                setMode("view");
              }}
            >
              <header className="roster-heading">
                <div>
                  <p>
                    {active.linked ? "Linked event" : "Manual session"} ·{" "}
                    {displayDate(active.start)}
                  </p>
                  <h2 id="session-title">{active.title}</h2>
                </div>
                <button onClick={() => dialog.current?.close()}>Close</button>
              </header>
              {error && <p role="alert">{error}</p>}
              {notice && <p role="status">{notice}</p>}
              {canEdit && mode === "edit" ? (
                <SessionForm
                  session={active}
                  apply={apply}
                  done={() => setMode("view")}
                />
              ) : (
                <>
                  <div className="roll-summary">
                    {Object.entries(statuses).map(([key, status]) => (
                      <span className={"status-label " + key} key={key}>
                        <i />
                        {
                          active.rows.filter((r) => r.status === key).length
                        }{" "}
                        {status.label}
                      </span>
                    ))}
                    <span className="status-label empty">
                      <i />
                      {Math.max(0, active.capacity - active.rows.length)} Empty
                    </span>
                  </div>
                  {canEdit && (
                    <button
                      className="ghost-button"
                      onClick={() => setMode("edit")}
                    >
                      Edit session
                    </button>
                  )}
                  <AttendanceGrid
                    session={active}
                    canEdit={canEdit}
                    apply={apply}
                  />
                  {active.linked && (
                    <Link href="/events" className="roll-link">
                      Open alliance Events <ChevronRight size={15} />
                    </Link>
                  )}
                  {canEdit && (
                    <Directory
                      key={active.id}
                      data={data}
                      session={active}
                      apply={apply}
                    />
                  )}
                </>
              )}
            </dialog>
          )}
        </fieldset>
      )}
    </>
  );
}
