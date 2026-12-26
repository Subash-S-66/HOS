"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { formatUtcToTimezone, parseDateTimeInTimezone } from "@/lib/event-time";
import { ChevronRight, Plus, RefreshCw, Users } from "lucide-react";
import { AttendanceGrid } from "./attendance-grid";
import {
  changeRegister,
  loadHistoryPage,
  loadMemberStatsPage,
  loadRegister,
} from "./actions";
import {
  statuses,
  type Change,
  type Member,
  type MemberStat,
  type Register,
  type Section,
  type Session,
  type Status,
} from "./types";

const HISTORY_PAGE_SIZE = 15;
const MEMBER_PAGE_SIZE = 25;

function useInfiniteScroll(
  hasMore: boolean,
  disabled: boolean,
  onLoadMore: () => void,
  rootRef?: React.RefObject<HTMLElement | null>,
) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onLoadMore);
  callbackRef.current = onLoadMore;

  useEffect(() => {
    if (!hasMore || disabled) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          callbackRef.current();
        }
      },
      { root: rootRef?.current ?? null, rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, disabled, rootRef]);

  return sentinelRef;
}

const eventZone = "America/New_York";
const displayDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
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
  const [timeError, setTimeError] = useState("");
  const [title, setTitle] = useState(session?.title || "");
  const [start, setStart] = useState(
    session ? formatUtcToTimezone(session.start, eventZone) : "",
  );
  const [capacity, setCapacity] = useState<20 | 25>(session?.capacity ?? 25);
  const [id] = useState(
    () => session?.id || crypto.randomUUID().replaceAll("-", "").slice(0, 24),
  );
  async function save(e: FormEvent) {
    e.preventDefault();
    let scheduled: string;
    try {
      scheduled = parseDateTimeInTimezone(start, eventZone).toISOString();
      setTimeError("");
    } catch {
      setTimeError(
        "Enter a valid Eastern time outside the daylight-saving gap.",
      );
      return;
    }
    if (
      await apply(
        {
          kind: session ? "edit" : "create",
          id,
          capacity,
          title,
          start: scheduled,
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
          ? "Change the roster capacity here. Edit the name and schedule in Events."
          : "A manual session has its own schedule and roster."}
      </p>
      {!session?.linked && (
        <>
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
            Start time · Eastern (EDT/EST)
            <input
              type="datetime-local"
              required
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
        </>
      )}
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
      {timeError && <p role="alert">{timeError}</p>}
      <div className="roll-buttons">
        <button className="gold-button">Save session</button>
        <button type="button" onClick={() => done(session?.id || "")}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function AddMembers({
  apply,
  onSaved,
}: {
  apply: Apply;
  onSaved?: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [names, setNames] = useState("");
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
    ) {
      setNames("");
      onSaved?.();
      setAdding(false);
    }
  }
  if (!adding) {
    return (
      <button
        type="button"
        className="ghost-button"
        onClick={() => setAdding(true)}
      >
        Add members
      </button>
    );
  }
  return (
    <form className="roll-member-form" onSubmit={add}>
      <label>
        Save game names
        <textarea
          required
          rows={3}
          value={names}
          placeholder="One name per line, or separate with commas"
          onChange={(event) => setNames(event.target.value)}
        />
      </label>
      <div className="roll-member-actions">
        <button className="gold-button">Save members</button>
        <button
          type="button"
          className="ghost-button"
          onClick={() => setAdding(false)}
        >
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
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [renaming, setRenaming] = useState("");
  const [newName, setNewName] = useState("");
  const [deleting, setDeleting] = useState("");
  const [visibleCount, setVisibleCount] = useState(MEMBER_PAGE_SIZE);
  const pickerListRef = useRef<HTMLDivElement>(null);
  const savedListRef = useRef<HTMLUListElement>(null);
  const enlisted = new Set(session?.rows.map((r) => r.key));
  const available = data.members.filter(
    (m) =>
      !enlisted.has(m.key) &&
      m.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const selection = picked.filter((key) => !enlisted.has(key));
  const visibleAvailable = available.slice(0, visibleCount);
  const visibleMembers = data.members.slice(0, visibleCount);
  const hasMorePicker = Boolean(session && visibleCount < available.length);
  const hasMoreSaved = Boolean(!session && visibleCount < data.members.length);
  const pickerSentinelRef = useInfiniteScroll(
    hasMorePicker,
    false,
    () => setVisibleCount((c) => c + MEMBER_PAGE_SIZE),
    pickerListRef,
  );
  const savedSentinelRef = useInfiniteScroll(
    hasMoreSaved,
    false,
    () => setVisibleCount((c) => c + MEMBER_PAGE_SIZE),
    savedListRef,
  );
  return (
    <aside className="roll-panel directory">
      <Users size={20} />
      <h2>Member directory</h2>
      {session && <AddMembers apply={apply} onSaved={() => setQuery("")} />}
      {session && (
        <>
          <hr />
          <label>
            Pick members for this session
            <input
              type="search"
              placeholder="Find a saved member"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(MEMBER_PAGE_SIZE);
              }}
            />
          </label>
          <button
            type="button"
            className="ghost-button"
            disabled={
              !available.length ||
              selection.length >= session.capacity - enlisted.size
            }
            onClick={() => {
              const remaining =
                session.capacity - enlisted.size - selection.length;
              setPicked([
                ...selection,
                ...available
                  .filter((member) => !selection.includes(member.key))
                  .slice(0, remaining)
                  .map((member) => member.key),
              ]);
            }}
          >
            Select available
          </button>
          <div className="member-list" ref={pickerListRef}>
            {visibleAvailable.map((m) => (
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
            {hasMorePicker && (
              <>
                <div ref={pickerSentinelRef} aria-hidden="true" />
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setVisibleCount((c) => c + MEMBER_PAGE_SIZE)}
                >
                  Show more ({available.length - visibleAvailable.length} left)
                </button>
              </>
            )}
            {!available.length && (
              <p>
                {data.members.length
                  ? "No matching members available to add."
                  : "Use Add new members to start your directory."}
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
      {!session && (
        <ul
          className="member-list"
          aria-label="Saved members"
          ref={savedListRef}
        >
          {visibleMembers.map((member) => (
            <li key={member.key} className="member-directory-row">
              {data.canEdit && renaming === member.key ? (
                <form
                  className="roll-buttons"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (
                      await apply(
                        {
                          kind: "rename-member",
                          key: member.key,
                          name: newName,
                        },
                        "Member name updated.",
                      )
                    )
                      setRenaming("");
                  }}
                >
                  <input
                    required
                    maxLength={40}
                    aria-label="New member name"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                  />
                  <button className="ghost-button">Save name</button>
                  <button type="button" onClick={() => setRenaming("")}>
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <strong>{member.name}</strong>
                  {!data.canEdit ? null : deleting === member.key ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            await apply(
                              { kind: "delete-member", key: member.key },
                              "Member removed from the directory.",
                            )
                          )
                            setDeleting("");
                        }}
                      >
                        Confirm removal
                      </button>
                      <button type="button" onClick={() => setDeleting("")}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-label={`Edit ${member.name}`}
                        onClick={() => {
                          setRenaming(member.key);
                          setNewName(member.name);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${member.name}`}
                        onClick={() => setDeleting(member.key)}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
          {hasMoreSaved && (
            <li className="member-directory-row">
              <div ref={savedSentinelRef} aria-hidden="true" />
              <button
                type="button"
                className="ghost-button"
                onClick={() => setVisibleCount((c) => c + MEMBER_PAGE_SIZE)}
              >
                Show more ({data.members.length - visibleMembers.length} left)
              </button>
            </li>
          )}
        </ul>
      )}
    </aside>
  );
}

function EventTimer({ session }: { session: Session }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const startsIn = Date.parse(session.start) - now;
  const endsIn = Date.parse(session.end) - now;
  if (endsIn <= 0) return <span>Ended</span>;
  const seconds = Math.ceil((startsIn > 0 ? startsIn : endsIn) / 1000);
  const days = Math.floor(seconds / 86400);
  const clock = [
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return (
    <span>
      {startsIn > 0 ? "Starts in" : "Ends in"} {days > 0 && `${days}d `}
      {clock}
    </span>
  );
}

function BulkAttendance({
  session,
  apply,
}: {
  session: Session;
  apply: Apply;
}) {
  const [draft, setDraft] = useState<Record<string, Status>>({});
  const [groupStatus, setGroupStatus] = useState<Status>("played");
  const updates = session.rows.flatMap((row) =>
    draft[row.key] && draft[row.key] !== row.status
      ? [{ key: row.key, status: draft[row.key] }]
      : [],
  );
  if (session.phase !== "In progress" || !session.rows.length) return null;
  return (
    <details className="roll-panel bulk-attendance">
      <summary>Mark attendance in bulk</summary>
      <div className="roll-buttons">
        <label>
          Group status
          <select
            value={groupStatus}
            onChange={(event) => setGroupStatus(event.target.value as Status)}
          >
            {Object.entries(statuses).map(([key, status]) => (
              <option key={key} value={key}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="ghost-button"
          onClick={() =>
            setDraft(
              Object.fromEntries(
                session.rows
                  .filter((row) => row.status === "signed")
                  .map((row) => [row.key, groupStatus]),
              ),
            )
          }
        >
          Set all signed-up members
        </button>
      </div>
      <ul className="member-list">
        {session.rows.map((row) => (
          <li key={row.key}>
            <label>
              {row.name}
              <select
                aria-label={`Bulk status for ${row.name}`}
                value={draft[row.key] ?? row.status}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    [row.key]: event.target.value as Status,
                  }))
                }
              >
                {Object.entries(statuses).map(([key, status]) => (
                  <option key={key} value={key}>
                    {status.label}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
      <button
        className="gold-button"
        disabled={!updates.length}
        onClick={async () => {
          if (
            await apply(
              { kind: "bulk-status", id: session.id, updates },
              "Attendance saved.",
            )
          )
            setDraft({});
        }}
      >
        Save changes ({updates.length})
      </button>
    </details>
  );
}

function MemberStats({
  addMembers,
  refreshKey,
}: {
  addMembers?: Apply;
  refreshKey: number;
}) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [items, setItems] = useState<MemberStat[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const seqRef = useRef(0);
  const itemsRef = useRef<MemberStat[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const fetchStats = useCallback(
    async (reset: boolean) => {
      const seq = ++seqRef.current;
      const offset = reset ? 0 : itemsRef.current.length;
      if (reset) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }
      setLoadError("");
      try {
        const page = await loadMemberStatsPage(
          offset,
          MEMBER_PAGE_SIZE,
          debouncedQuery,
        );
        if (seq !== seqRef.current) return;
        setItems((current) => {
          if (reset) return page.items;
          const seen = new Set(current.map((entry) => entry.key));
          return [
            ...current,
            ...page.items.filter((entry) => !seen.has(entry.key)),
          ];
        });
        setTotal(page.total);
        setHasMore(page.hasMore);
      } catch {
        if (seq === seqRef.current) {
          setLoadError("Could not load member stats. Try again.");
        }
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debouncedQuery],
  );

  useEffect(() => {
    void fetchStats(true);
  }, [fetchStats, refreshKey]);

  const sentinelRef = useInfiniteScroll(hasMore, loading || loadingMore, () => {
    void fetchStats(false);
  });

  return (
    <section className="roll-panel" aria-label="Member stats">
      <div className="roll-member-tools">
        {addMembers ? (
          <AddMembers apply={addMembers} />
        ) : (
          <Link
            className="ghost-button"
            href="/admin/login?returnTo=roll-call&tab=members"
          >
            Admin sign in
          </Link>
        )}
      </div>
      <label>
        Search member stats
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {loadError && (
        <p className="roll-error" role="alert">
          {loadError}{" "}
          <button type="button" onClick={() => void fetchStats(true)}>
            Retry
          </button>
        </p>
      )}
      {loading ? (
        <p aria-live="polite">Loading member stats…</p>
      ) : items.length ? (
        <>
          <ul className="member-stats-list">
            {items.map((member) => (
              <li key={member.key}>
                <strong>{member.name}</strong>
                <div className="session-stats">
                  <span className="signed">{member.joined} signups</span>
                  <span className="played">{member.played} played</span>
                  <span className="absent">{member.absent} no-show</span>
                  <span className="afk">{member.afk} AFK</span>
                  <span>{member.signed} unmarked</span>
                </div>
              </li>
            ))}
          </ul>
          {hasMore && (
            <div className="roll-buttons">
              <div ref={sentinelRef} aria-hidden="true" />
              <button
                type="button"
                className="ghost-button"
                disabled={loadingMore}
                onClick={() => void fetchStats(false)}
              >
                {loadingMore
                  ? "Loading more…"
                  : `Load more (${Math.max(0, (total ?? items.length) - items.length)} remaining)`}
              </button>
            </div>
          )}
        </>
      ) : (
        <p>No members found.</p>
      )}
    </section>
  );
}

export default function RollCallWorkspace({
  requested,
  startEditing,
  startInMemberStats,
}: {
  requested: string;
  startEditing: boolean;
  startInMemberStats: boolean;
}) {
  const [data, setData] = useState<Register>();
  const canEdit = data?.canEdit === true;
  const dialog = useRef<HTMLDialogElement>(null);
  const memberDialog = useRef<HTMLDialogElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showStats, setShowStats] = useState(startInMemberStats);
  const [editingRoster, setEditingRoster] = useState(startEditing);
  const [pinned, setPinned] = useState(requested);
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const [section, setSection] = useState<Section>("upcoming");
  const [mode, setMode] = useState<"view" | "edit" | "create">("view");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const [historyItems, setHistoryItems] = useState<Session[]>([]);
  const [historyTotal, setHistoryTotal] = useState<number | null>(null);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const historySeq = useRef(0);
  const historyItemsRef = useRef<Session[]>([]);
  historyItemsRef.current = historyItems;
  const revision = useRef(0);
  const writing = useRef(false);

  const loadHistory = useCallback(async (reset: boolean) => {
    const seq = ++historySeq.current;
    const offset = reset ? 0 : historyItemsRef.current.length;
    const limit = reset
      ? Math.max(HISTORY_PAGE_SIZE, historyItemsRef.current.length || HISTORY_PAGE_SIZE)
      : HISTORY_PAGE_SIZE;
    if (reset) {
      setHistoryLoading(true);
    } else {
      setHistoryLoadingMore(true);
    }
    try {
      const page = await loadHistoryPage(offset, limit);
      if (seq !== historySeq.current) return;
      setHistoryItems((current) => {
        if (reset) return page.sessions;
        const seen = new Set(current.map((s) => s.id));
        return [
          ...current,
          ...page.sessions.filter((s) => !seen.has(s.id)),
        ];
      });
      setHistoryTotal(page.total);
      setHistoryHasMore(page.hasMore);
      setError("");
    } catch {
      if (seq === historySeq.current) {
        setError(
          "Could not load Roll Call history. Check your connection, then refresh.",
        );
      }
    } finally {
      if (seq === historySeq.current) {
        setHistoryLoading(false);
        setHistoryLoadingMore(false);
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    const seq = ++revision.current;
    try {
      const fresh = await loadRegister({
        view: "upcoming",
        include: pinnedRef.current || requested || undefined,
      });
      if (seq !== revision.current) return;
      setData(fresh);
      setError("");
      return true;
    } catch {
      if (seq === revision.current)
        setError(
          "Could not load Roll Call. Check your connection, then refresh.",
        );
    }
  }, [requested]);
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
      if (change.kind === "enroll" && result.enrolled) {
        const enrolled = result.enrolled;
        setData(
          (current) =>
            current && {
              ...current,
              sessions: current.sessions.map((session) => {
                if (session.id !== change.id) return session;
                const rows = [...session.rows];
                for (const member of enrolled) {
                  if (!rows.some((row) => row.key === member.key))
                    rows.push({ ...member, source: false, status: "signed" });
                }
                return {
                  ...session,
                  rows: rows.sort((a, b) => a.name.localeCompare(b.name)),
                };
              }),
            },
        );
      } else if (!(await refresh())) {
        setError(
          "The change was saved, but the list could not refresh. Use Refresh roster to reload it.",
        );
        return false;
      }
      setStatsRefreshKey((key) => key + 1);
      if (historyTotal !== null) {
        if (section === "history" && !showStats) void loadHistory(true);
        else setHistoryTotal(null);
      }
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
  const pinnedSession =
    data?.sessions.find((s) => s.id === pinned) ??
    historyItems.find((s) => s.id === pinned);
  const tab = pinnedSession?.section ?? section;
  const upcomingChoices =
    data?.sessions.filter((s) => s.section === "upcoming") ?? [];
  const choices = tab === "history" ? historyItems : upcomingChoices;
  useEffect(() => {
    if (
      data &&
      !showStats &&
      tab === "history" &&
      historyTotal === null &&
      !historyLoading
    ) {
      void loadHistory(true);
    }
  }, [data, showStats, tab, historyTotal, historyLoading, loadHistory]);
  const historySentinelRef = useInfiniteScroll(
    !showStats && tab === "history" && historyHasMore,
    historyLoading || historyLoadingMore,
    () => {
      void loadHistory(false);
    },
  );
  const active = pinnedSession;
  const canEditActive = canEdit && active?.section === "upcoming";
  const showDetails = !!active && mode !== "create";
  useEffect(() => {
    if (showDetails && !dialog.current?.open) dialog.current?.showModal();
  }, [showDetails]);
  const sections: [Section, string][] = [
    ["upcoming", "Upcoming"],
    ["history", "History"],
  ];

  const chooseTab = (value: Section) => {
    setShowStats(false);
    setSection(value);
    setPinned("");
    setMode("view");
    setNotice("");
  };
  const handleManualRefresh = () => {
    void refresh();
    if (showStats) setStatsRefreshKey((key) => key + 1);
    else if (tab === "history") void loadHistory(true);
  };
  return (
    <>
      {error && (
        <p className="roll-error" role="alert">
          {error} <button onClick={handleManualRefresh}>Refresh</button>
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
                aria-pressed={!showStats && tab === value}
                onClick={() => chooseTab(value)}
              >
                {label}{" "}
                <span>
                  {value === "history"
                    ? (historyTotal ?? data.historyCount ?? 0)
                    : upcomingChoices.length}
                </span>
              </button>
            ))}
            <button
              type="button"
              aria-pressed={showStats}
              onClick={() => {
                chooseTab("upcoming");
                setShowStats(true);
              }}
            >
              Member stats
            </button>
          </nav>
          {showStats ? (
            <>
              <MemberStats
                addMembers={canEdit ? apply : undefined}
                refreshKey={statsRefreshKey}
              />
              <Directory data={data} apply={apply} />
            </>
          ) : (
            <>
              <div className="roll-tools">
                {canEdit ? (
                  <button
                    className="ghost-button"
                    onClick={() => setMode("create")}
                  >
                    <Plus size={15} /> Add event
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
                  onClick={handleManualRefresh}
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
                  {tab === "history" && historyLoading && !choices.length ? (
                    <p aria-live="polite">Loading history…</p>
                  ) : choices.length ? (
                    <>
                      <ul
                        aria-label="Roll call events"
                        className={
                          tab === "upcoming" ? "session-cards" : undefined
                        }
                      >
                        {choices.map((item) => (
                          <li
                            className={
                              tab === "upcoming"
                                ? "session-card glass-panel"
                                : "session-row"
                            }
                            key={item.id}
                          >
                            <div className="session-head">
                              <strong title={item.title}>{item.title}</strong>
                              {!item.linked && (
                                <span className="session-source">
                                  Roll Call only
                                </span>
                              )}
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
                              <span>
                                {item.rows.length}/{item.capacity} participants
                              </span>
                              {tab === "upcoming" ? (
                                <EventTimer session={item} />
                              ) : (
                                <span>Ended</span>
                              )}
                              {Object.entries(statuses).map(([key, status]) => (
                                <span key={key} className={key}>
                                  {
                                    item.rows.filter(
                                      (row) => row.status === key,
                                    ).length
                                  }{" "}
                                  {status.label}
                                </span>
                              ))}
                            </div>
                          </li>
                        ))}
                      </ul>
                      {tab === "history" && historyHasMore && (
                        <div className="roll-buttons">
                          <div ref={historySentinelRef} aria-hidden="true" />
                          <button
                            type="button"
                            className="ghost-button"
                            disabled={historyLoadingMore}
                            onClick={() => void loadHistory(false)}
                          >
                            {historyLoadingMore
                              ? "Loading more…"
                              : `Load more history (${Math.max(0, (historyTotal ?? choices.length) - choices.length)} remaining)`}
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <p>No {tab === "history" ? "past" : tab} rosters yet.</p>
                  )}
                </>
              )}
            </>
          )}
          {active && showDetails && (
            <dialog
              ref={dialog}
              className="session-dialog"
              aria-labelledby="session-title"
              onClose={(event) => {
                if (event.target !== event.currentTarget) return;
                setEditingRoster(false);
                setConfirmDelete(false);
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
              {canEditActive && mode === "edit" ? (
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
                  <div className="roll-buttons">
                    {active.section === "history" ? (
                      <p>Attendance is locked in History.</p>
                    ) : canEditActive ? (
                      <button
                        className="ghost-button"
                        onClick={() => {
                          setConfirmDelete(false);
                          setEditingRoster(!editingRoster);
                        }}
                      >
                        {editingRoster ? "Done editing" : "Edit Roll Call"}
                      </button>
                    ) : (
                      <Link
                        className="ghost-button"
                        href={`/admin/login?returnTo=roll-call&edit=1&event=${active.id}`}
                      >
                        Edit Roll Call
                      </Link>
                    )}
                    {canEditActive && editingRoster && (
                      <>
                        <button
                          className="ghost-button"
                          onClick={() => setMode("edit")}
                        >
                          Edit event
                        </button>
                        <button
                          className="ghost-button"
                          onClick={() => memberDialog.current?.showModal()}
                        >
                          Add members
                        </button>
                      </>
                    )}
                  </div>
                  {canEditActive &&
                    editingRoster &&
                    !active.linked &&
                    (confirmDelete ? (
                      <div className="roll-buttons">
                        <p>Delete {active.title} and remove its roster?</p>
                        <button
                          className="ghost-button"
                          onClick={async () => {
                            if (
                              await apply(
                                { kind: "delete-event", id: active.id },
                                "Event deleted.",
                              )
                            ) {
                              setConfirmDelete(false);
                              setEditingRoster(false);
                              setPinned("");
                            }
                          }}
                        >
                          Confirm delete
                        </button>
                        <button
                          className="ghost-button"
                          onClick={() => setConfirmDelete(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        className="ghost-button"
                        onClick={() => setConfirmDelete(true)}
                      >
                        Delete event
                      </button>
                    ))}
                  <AttendanceGrid
                    session={active}
                    canEdit={canEditActive && editingRoster}
                    apply={apply}
                    onEmpty={() => memberDialog.current?.showModal()}
                  />
                  {canEditActive && editingRoster && (
                    <BulkAttendance
                      key={active.id}
                      session={active}
                      apply={apply}
                    />
                  )}
                  {active.linked && (
                    <Link href="/events" className="roll-link">
                      Open alliance Events <ChevronRight size={15} />
                    </Link>
                  )}
                  {canEditActive && editingRoster && (
                    <dialog
                      ref={memberDialog}
                      className="session-dialog member-dialog"
                      aria-label="Add members to Roll Call"
                    >
                      <button
                        className="ghost-button"
                        onClick={() => memberDialog.current?.close()}
                      >
                        Close member picker
                      </button>
                      {error && <p role="alert">{error}</p>}
                      {notice && <p role="status">{notice}</p>}
                      <Directory
                        key={active.id}
                        data={data}
                        session={active}
                        apply={async (change, message) => {
                          const saved = await apply(change, message);
                          if (saved && change.kind === "enroll")
                            memberDialog.current?.close();
                          return saved;
                        }}
                      />
                    </dialog>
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
