"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { api } from "@/lib/api";
import { loadRegister } from "../roll-call/actions";
import {
  activeLegend,
  downloadMap,
  hiveLayout,
  maxHiveSpots,
  ink,
  type HiveMap,
  type Member,
  type PublishedMap,
} from "./map";

type Draft = HiveMap & { id: string };
type Listing = Pick<PublishedMap, "_id" | "title" | "hidden">;
const storageKey = "hos-hive-maps";
const memberStorageKey = "hos-hive-local-members";
function readDrafts(): Draft[] {
  const stored = localStorage.getItem(storageKey);
  try {
    const saved: unknown = JSON.parse(stored ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

const normalizeName = (name: string) =>
  name.normalize("NFKC").trim().toLowerCase();
const blankMap = (): HiveMap => ({
  title: "",
  slots: Array(25).fill(null),
  legend: [],
});

export default function HiveWorkspace({ admin }: { admin: boolean }) {
  const [map, setMap] = useState<HiveMap>(blankMap);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [rollCallNames, setRollCallNames] = useState<string[]>([]);
  const [localNames, setLocalNames] = useState<string[]>([]);
  const [searchNames, setSearchNames] = useState("");
  const [draftId, setDraftId] = useState("");
  const [published, setPublished] = useState<Listing[]>([]);
  const [publicId, setPublicId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [showMap, setShowMap] = useState(false);
  const [slot, setSlot] = useState(0);
  const [member, setMember] = useState<Member>({ name: "", color: "#ffffff" });
  const dialog = useRef<HTMLDialogElement>(null);
  const readOnly = Boolean(publicId) && !admin;
  const selectedMap = published.find((entry) => entry._id === publicId);
  const selectedDraft = drafts.find((entry) => entry.id === draftId);
  const legend = activeLegend(map);
  const { columns, cells } = hiveLayout(map.slots.length);

  const suggestions = new Map<string, string>();
  for (const name of [
    ...rollCallNames,
    ...localNames,
    ...drafts.flatMap((draft) =>
      draft.slots.flatMap((entry) => (entry ? [entry.name] : [])),
    ),
  ]) {
    suggestions.set(normalizeName(name), name);
  }
  const assigned = new Set(
    map.slots.flatMap((entry, index) =>
      entry && index !== slot ? [normalizeName(entry.name)] : [],
    ),
  );
  const matches = [...suggestions].filter(
    ([key]) => !assigned.has(key) && key.includes(normalizeName(searchNames)),
  );

  useEffect(() => {
    let mounted = true;
    const timer = window.setTimeout(() => {
      try {
        setDrafts(readDrafts());
        const names: unknown = JSON.parse(
          localStorage.getItem(memberStorageKey) ?? "[]",
        );
        if (Array.isArray(names))
          setLocalNames(
            names.filter((name): name is string => typeof name === "string"),
          );
      } catch {
        // The editor remains usable when browser storage is unavailable.
      }
    }, 0);
    void loadRegister()
      .then((register) => {
        if (!mounted) return;
        const names = admin
          ? register.members
          : register.sessions.flatMap((session) => session.rows);
        setRollCallNames(names.map((member) => member.name));
      })
      .catch(() => {
        // Local names and manual entry remain available when Roll Call is offline.
      });
    api<Listing[]>("/hive-maps")
      .then(async (list) => {
        if (!mounted) return;
        setPublished(list);
        const first = list.find((entry) => !entry.hidden) ?? list[0];
        if (!first) return;
        const latest = await api<PublishedMap>("/hive-maps/" + first._id);
        if (mounted) openMap(latest, "", latest._id);
      })
      .catch(() => {
        if (mounted) setError("Could not load the published hive map.");
      })
      .finally(() => {
        if (mounted) setBusy(false);
      });
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [admin]);

  function openMap(next: HiveMap, local = "", shared = "") {
    setShowMap(true);
    setMap({ title: next.title, slots: next.slots, legend: next.legend });
    setDraftId(local);
    setPublicId(shared);
    setConfirmDelete(false);
    setError("");
    setNotice("");
  }

  async function openPublished(id: string) {
    setBusy(true);
    setError("");
    try {
      openMap(await api<PublishedMap>("/hive-maps/" + id), "", id);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not open map.",
      );
    } finally {
      setBusy(false);
    }
  }

  function namedMap() {
    if (!map.title.trim()) {
      setError("Enter a name for this hive map.");
      document.getElementById("hive-title")?.focus();
      return;
    }
    setError("");
    setNotice("");
    return { ...map, title: map.title.trim(), legend: activeLegend(map) };
  }

  function saveDraft() {
    if (map.slots.length > maxHiveSpots) {
      setError("Resize this map to 36 spots or fewer before saving.");
      return;
    }
    const named = namedMap();
    if (!named) return;
    const id = draftId || crypto.randomUUID();
    try {
      const next = [
        { ...named, id },
        ...readDrafts().filter((draft) => draft.id !== id),
      ];
      localStorage.setItem(storageKey, JSON.stringify(next));
      setDrafts(next);
      setDraftId(id);
      setNotice("Saved on this device.");
    } catch {
      setError(
        "This browser could not save the map. You can still download it.",
      );
    }
  }

  function deleteDraft() {
    if (
      !selectedDraft ||
      !window.confirm(`Delete “${selectedDraft.title}” from this device?`)
    ) {
      return;
    }

    setError("");
    setNotice("");
    try {
      const next = readDrafts().filter((draft) => draft.id !== selectedDraft.id);
      localStorage.setItem(storageKey, JSON.stringify(next));
      setDrafts(next);
      setDraftId("");
      setNotice("Saved copy deleted from this device.");
    } catch {
      setError("This browser could not delete the saved copy.");
    }
  }

  async function publish() {
    if (map.slots.length > maxHiveSpots) {
      setError("Resize this map to 36 spots or fewer before publishing.");
      return;
    }
    const named = namedMap();
    if (!named) return;
    setBusy(true);
    try {
      const saved = await api<PublishedMap>(
        publicId ? "/hive-maps/" + publicId : "/hive-maps",
        {
          method: publicId ? "PUT" : "POST",
          body: JSON.stringify(named),
        },
      );
      setPublished((current) => [
        { _id: saved._id, title: saved.title, hidden: saved.hidden },
        ...current.filter((entry) => entry._id !== saved._id),
      ]);
      setPublicId(saved._id);
      setNotice(
        saved.hidden
          ? "Saved. This map is hidden from visitors."
          : "Published for everyone.",
      );
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not publish map.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleVisibility() {
    if (!selectedMap) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await api<Listing>("/hive-maps/" + selectedMap._id, {
        method: "PATCH",
        body: JSON.stringify({ hidden: !selectedMap.hidden }),
      });
      setPublished((current) =>
        current.map((entry) => (entry._id === saved._id ? saved : entry)),
      );
      setNotice(
        saved.hidden
          ? "Map hidden from visitors."
          : "Map is visible to visitors.",
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not change map visibility.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deletePublished() {
    if (!selectedMap) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/hive-maps/" + selectedMap._id, { method: "DELETE" });
      setPublished((current) =>
        current.filter((entry) => entry._id !== selectedMap._id),
      );
      setPublicId("");
      setDraftId("");
      setMap(blankMap());
      setShowMap(false);
      setConfirmDelete(false);
      setNotice("Published map deleted.");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Could not delete map.",
      );
    } finally {
      setBusy(false);
    }
  }

  function resize(count: number) {
    if (!Number.isInteger(count) || count < 1 || count > maxHiveSpots) return;
    if (map.slots.slice(count).some(Boolean)) {
      setError(
        "Remove members from the last spots before making the grid smaller.",
      );
      return;
    }
    setError("");
    setMap((current) => ({
      ...current,
      slots: Array.from(
        { length: count },
        (_, index) => current.slots[index] ?? null,
      ),
    }));
  }

  function editSlot(index: number) {
    setSlot(index);
    setSearchNames("");
    setMember(map.slots[index] ?? { name: "", color: "#ffffff" });
    dialog.current?.showModal();
  }

  function saveMember(value: Member | null) {
    if (value && !suggestions.has(normalizeName(value.name))) {
      const names = [value.name, ...localNames].slice(0, 200);
      setLocalNames(names);
      try {
        localStorage.setItem(memberStorageKey, JSON.stringify(names));
      } catch {
        // The name remains available until the page is closed.
      }
    }
    setMap((current) => ({
      ...current,
      slots: current.slots.map((entry, index) =>
        index === slot ? value : entry,
      ),
    }));
    dialog.current?.close();
  }

  return (
    <>
      <p>
        Assign members to spots, color-code their roles, and download the
        finished map.
      </p>
      <fieldset disabled={busy} className="hive-workspace">
        <nav className="hive-controls" aria-label="Hive maps">
          <button className="ghost-button" onClick={() => openMap(blankMap())}>
            {admin ? "New map" : "Create your own hive"}
          </button>
          {published.length > 0 && (
            <label>
              Published maps
              <select
                value={publicId}
                onChange={(event) =>
                  event.target.value && void openPublished(event.target.value)
                }
              >
                <option value="">Choose a published map</option>
                {published.map((entry) => (
                  <option value={entry._id} key={entry._id}>
                    {entry.title}
                    {admin && entry.hidden ? " (hidden)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {drafts.length > 0 && (
            <label>
              Saved on this device
              <select
                value={draftId}
                onChange={(event) => {
                  const draft = drafts.find(
                    (entry) => entry.id === event.target.value,
                  );
                  if (draft) openMap(draft, draft.id);
                }}
              >
                <option value="">Choose a saved map</option>
                {drafts.map((entry) => (
                  <option value={entry.id} key={entry.id}>
                    {entry.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selectedDraft && (
            <button className="ghost-button hive-error" onClick={deleteDraft}>
              Delete saved copy
            </button>
          )}
          {!admin && (
            <Link
              href="/admin/login?returnTo=hive-map"
              className="ghost-button"
            >
              Admin sign in
            </Link>
          )}
        </nav>
        {admin && selectedMap && (
          <section
            className="hive-management"
            aria-label="Manage published map"
          >
            <p>
              {selectedMap.hidden
                ? "Hidden from visitors"
                : "Visible to visitors"}
            </p>
            {confirmDelete && (
              <p id="hive-delete-warning">
                Permanently delete “{selectedMap.title}”?
              </p>
            )}
            <div className="hive-controls">
              {confirmDelete ? (
                <>
                  <button
                    className="ghost-button"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </button>
                  <button
                    className="ghost-button hive-error"
                    aria-describedby="hive-delete-warning"
                    onClick={deletePublished}
                  >
                    Delete permanently
                  </button>
                </>
              ) : (
                <>
                  <button className="ghost-button" onClick={toggleVisibility}>
                    {selectedMap.hidden
                      ? "Show to visitors"
                      : "Hide from visitors"}
                  </button>
                  <button
                    className="ghost-button hive-error"
                    onClick={() => setConfirmDelete(true)}
                  >
                    Delete map
                  </button>
                </>
              )}
            </div>
          </section>
        )}
        {error && (
          <p role="alert" className="hive-error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {busy && !showMap && <p role="status">Loading published maps…</p>}
        {!busy && !showMap && !error && (
          <p>
            {published.length
              ? "Choose a published map to open it."
              : "No published hive maps are available."}
          </p>
        )}
        {showMap && (
          <>
            <div className="hive-controls">
              {readOnly ? (
                <h2>{map.title}</h2>
              ) : (
                <>
                  <label>
                    Map name
                    <input
                      id="hive-title"
                      value={map.title}
                      maxLength={80}
                      placeholder="e.g. Alliance Hive"
                      onChange={(event) =>
                        setMap({ ...map, title: event.target.value })
                      }
                    />
                  </label>
                  <form
                    className="hive-controls"
                    key={map.slots.length}
                    onSubmit={(event: FormEvent<HTMLFormElement>) => {
                      event.preventDefault();
                      resize(
                        Number(new FormData(event.currentTarget).get("spots")),
                      );
                    }}
                  >
                    <label>
                      Number of spots
                      <input
                        type="number"
                        name="spots"
                        min={1}
                        max={maxHiveSpots}
                        required
                        defaultValue={map.slots.length}
                      />
                    </label>
                    <button className="ghost-button">Resize grid</button>
                  </form>
                </>
              )}
            </div>
            <ul
              className={
                columns === 6 && map.slots.length <= maxHiveSpots
                  ? "hive-grid hive-grid-six"
                  : "hive-grid"
              }
              aria-label="Hive spots"
              style={
                {
                  "--hive-columns": columns,
                } as CSSProperties
              }
            >
              {map.slots.map((entry, index) => {
                const color = entry?.color ?? "#ffffff";
                const text = entry?.name ?? (readOnly ? "—" : "+");
                return (
                  <li
                    key={index}
                    style={{
                      backgroundColor: color,
                      color: ink(color),
                      gridColumn: cells[index].column + 1,
                      gridRow: cells[index].row + 1,
                    }}
                  >
                    {readOnly ? (
                      <span>{text}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => editSlot(index)}
                        aria-label={
                          entry
                            ? `Edit ${entry.name}, spot ${index + 1}`
                            : `Add member to spot ${index + 1}`
                        }
                      >
                        {text}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {legend.length > 0 && (
              <section className="hive-legend" aria-label="Color role/description">
                <h2>Color role/description</h2>
                {legend.map((role) => (
                  <div key={role.color} className="hive-role">
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: role.color }}
                    />
                    {readOnly ? (
                      <p>{role.description || role.color}</p>
                    ) : (
                      <label>
                        Role or strategy for {role.color}
                        <textarea
                          rows={2}
                          maxLength={160}
                          value={role.description}
                          placeholder="e.g. Reinforce the north side"
                          onChange={(event) =>
                            setMap({
                              ...map,
                              legend: [
                                ...map.legend.filter(
                                  (item) => item.color !== role.color,
                                ),
                                {
                                  color: role.color,
                                  description: event.target.value,
                                },
                              ],
                            })
                          }
                        />
                      </label>
                    )}
                  </div>
                ))}
              </section>
            )}
            <div className="hive-controls">
              {!readOnly && (
                <button className="ghost-button" onClick={saveDraft}>
                  Save on this device
                </button>
              )}
              {admin && (
                <button className="ghost-button" onClick={publish}>
                  {publicId ? "Update published map" : "Publish map"}
                </button>
              )}
              <button
                className="gold-button"
                onClick={() => {
                  const named = namedMap();
                  if (named) downloadMap(named);
                }}
              >
                Download PNG
              </button>
            </div>
          </>
        )}
      </fieldset>
      <dialog
        ref={dialog}
        className="hive-dialog glass-panel"
        aria-labelledby="hive-spot-title"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (member.name.trim())
              saveMember({ ...member, name: member.name.trim() });
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="hive-spot-title">Spot {slot + 1}</h2>
            <button
              type="button"
              className="ghost-button min-h-11"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
          </div>
          <label>
            Member name
            <input
              value={member.name}
              maxLength={40}
              required
              autoComplete="off"
              onChange={(event) => {
                setMember({ ...member, name: event.target.value });
                setSearchNames(event.target.value);
              }}
            />
          </label>
          {matches.length > 0 && (
            <ul
              className="hive-member-list"
              aria-label="Matching saved members"
            >
              {matches.map(([key, name]) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => {
                      setMember((current) => ({ ...current, name }));
                      setSearchNames(name);
                    }}
                  >
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label>
            Member color
            <input
              type="color"
              value={member.color}
              onChange={(event) =>
                setMember({ ...member, color: event.target.value })
              }
            />
          </label>
          {legend.length > 0 && (
            <div className="hive-palette" aria-label="Reuse an existing color">
              {legend.map((role) => (
                <button
                  type="button"
                  key={role.color}
                  style={{ backgroundColor: role.color }}
                  aria-label={role.description || role.color}
                  title={role.description || role.color}
                  aria-pressed={member.color === role.color}
                  onClick={() => setMember({ ...member, color: role.color })}
                />
              ))}
            </div>
          )}
          <div className="hive-controls">
            <button className="gold-button">Save member</button>
            {map.slots[slot] && (
              <button
                type="button"
                className="ghost-button"
                onClick={() => saveMember(null)}
              >
                Remove member
              </button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
