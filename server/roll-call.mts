import { memberKey as identify } from "./roll-call-members.mjs";
import mongoose from "mongoose";
import type {
  Change,
  Member,
  Register,
  Session,
  Status,
} from "../src/app/roll-call/types";

const statuses = new Set(["signed", "played", "absent", "afk"]);

type Source = {
  title: string;
  startsAt?: Date;
  endsAt?: Date;
  durationMinutes?: number;
  date: Date;
  archived?: boolean;
  hidden?: boolean;
  createdAt?: Date;
  votingEnabled?: boolean;
  votingStartsBeforeDays?: number;
  maxParticipants?: number;
  participants?: { gameName: string }[];
};
type Sheet = {
  completedEvent?: Source;
  excluded?: Record<string, true>;
  title?: string;
  start?: Date;
  capacity?: 20 | 25;
  standalone?: boolean;
  manual?: Record<string, string>;
  outcomes?: Record<string, Status>;
};
const validKey = (key: unknown): key is string =>
  typeof key === "string" && /^[a-f0-9]{64}$/.test(key);
function collections() {
  const db = mongoose.connection.db!;
  return {
    events: db.collection<Source>("events"),
    sheets: db.collection<Sheet>("rollcalls"),
    members: db.collection<{ _id: string; name: string }>("rollcallmembers"),
  };
}
type Collections = Awaited<ReturnType<typeof collections>>;

function schedule(sheet?: Sheet, event?: Source) {
  const eventStart = event?.startsAt ?? event?.date;
  const start = sheet?.start ?? eventStart!;
  const duration =
    event?.endsAt && eventStart
      ? event.endsAt.getTime() - eventStart.getTime()
      : (event?.durationMinutes ?? 0) * 60_000;
  return {
    start,
    end: start.getTime() + (duration > 0 ? duration : 2 * 60 * 60_000),
  };
}

async function preserveCompletedEvents(
  sheets: Collections["sheets"],
  events: (Source & { _id: mongoose.Types.ObjectId })[],
) {
  if (!events.length) return;
  await sheets.bulkWrite(
    events.map((event) => {
      const snapshot: Source = {
        title: event.title,
        date: event.startsAt ?? event.date,
        endsAt: event.endsAt,
        durationMinutes: event.durationMinutes,
        hidden: event.hidden !== false,
        archived: true,
        votingEnabled: true,
        maxParticipants: event.maxParticipants,
        participants: (event.participants ?? []).map(({ gameName }) => ({
          gameName,
        })),
      };
      return {
        updateOne: {
          filter: { _id: event._id },
          update: [
            {
              $set: {
                completedEvent: {
                  $ifNull: ["$completedEvent", { $literal: snapshot }],
                },
              },
            },
          ],
          upsert: true,
        },
      };
    }),
    { ordered: false },
  );
}

export async function preserveCompletedEvent(
  event: Source & { _id: mongoose.Types.ObjectId },
) {
  if (
    event.votingEnabled === true &&
    schedule(undefined, event).end <= Date.now()
  ) {
    await preserveCompletedEvents(collections().sheets, [event]);
  }
}

async function readRegister(
  { events, sheets, members }: Collections,
  admin: boolean,
): Promise<Register> {
  const [sources, records, directory] = await Promise.all([
    events
      .find(
        { votingEnabled: true, ...(admin ? {} : { hidden: false }) },
        {
          projection: {
            title: 1,
            startsAt: 1,
            endsAt: 1,
            durationMinutes: 1,
            date: 1,
            archived: 1,
            hidden: 1,
            "participants.gameName": 1,
            maxParticipants: 1,
          },
        },
      )
      .toArray(),
    sheets.find().toArray(),
    admin ? members.find().toArray() : [],
  ]);
  const now = Date.now();
  const settings = new Map(
    records.map((record) => [String(record._id), record]),
  );
  const completed = sources.filter(
    (event) =>
      !settings.get(String(event._id))?.completedEvent &&
      schedule(undefined, event).end <= now,
  );
  await preserveCompletedEvents(sheets, completed);
  const liveSources = sources.filter(
    (event) => !settings.get(String(event._id))?.completedEvent,
  );
  const snapshots = records.flatMap((record) =>
    record.completedEvent && (admin || record.completedEvent.hidden === false)
      ? [{ ...record.completedEvent, _id: record._id }]
      : [],
  );
  const eventSources = [...liveSources, ...snapshots];
  const eventTitles = new Set([
    ...eventSources.map((event) => identify(event.title)),
    ...records.flatMap((sheet) => (sheet.title ? [identify(sheet.title)] : [])),
  ]);
  const names = new Map(
    directory
      .filter((member) => !eventTitles.has(member._id))
      .map((member) => [member._id, member.name]),
  );
  const discovered = new Map<string, string>();
  function assemble(id: string, sheet?: Sheet, event?: Source): Session {
    const signup = new Map<string, string>();
    for (const p of event?.participants || []) {
      if (
        typeof p.gameName === "string" &&
        p.gameName.trim() &&
        !eventTitles.has(identify(p.gameName))
      )
        signup.set(identify(p.gameName), p.gameName.trim());
    }
    const roster = new Map([...Object.entries(sheet?.manual || {}), ...signup]);
    const rows = Array.from(roster, ([key, name]) => {
      if (eventTitles.has(key)) return null;
      if (admin && !names.has(key)) {
        names.set(key, name);
        discovered.set(key, name);
      }
      return {
        key,
        name,
        source: signup.has(key),
        status: sheet?.outcomes?.[key] || ("signed" as Status),
      };
    })
      .filter((row) => row !== null)
      .filter((row) => !sheet?.excluded?.[row.key])
      .sort((a, b) => a.name.localeCompare(b.name));
    const { start, end } = schedule(sheet, event);
    const ended = !!sheet?.completedEvent || now >= (event ? schedule(undefined, event).end : end);
    return {
      id,
      capacity: sheet?.capacity ?? (event?.maxParticipants === 20 ? 20 : 25),
      end: new Date(end).toISOString(),
      phase: ended
        ? "Ended"
        : now < start.getTime()
          ? "Yet to start"
          : "In progress",
      section: ended ? "history" : "upcoming",
      linked: !!event,
      archived: !!event?.archived,
      title: sheet?.title ?? event!.title,
      start: start.toISOString(),
      rows,
    };
  }
  const sessions = [
    ...eventSources.flatMap((event) => {
      const id = String(event._id);
      const session = assemble(id, settings.get(id), event);
      // A withdrawn occurrence must never appear as a live signup.
      if (event.archived && session.section === "upcoming") return [];
      return [session];
    }),
    ...records
      .filter((r) => r.standalone)
      .map((r) => assemble(String(r._id), r)),
  ].sort((a, b) => a.start.localeCompare(b.start));
  if (discovered.size)
    await saveMembers(
      { members },
      Array.from(discovered, ([key, name]) => ({ key, name })),
    );
  return {
    sessions,
    members: Array.from(names, ([key, name]) => ({ key, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  };
}

export async function loadRegister(admin: boolean) {
  return readRegister(collections(), admin);
}

async function saveMembers(db: Pick<Collections, "members">, list: Member[]) {
  // Upsert by normalized game name so retries and overlapping imports converge.
  await db.members.bulkWrite(
    list.map(({ key, name }) => ({
      updateOne: {
        filter: { _id: key },
        update: { $setOnInsert: { name } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

export async function changeRegister(
  change: Change,
): Promise<{ error?: string }> {
  const db = collections();
  if (!change || typeof change !== "object")
    return { error: "Invalid Roll Call request." };
  if (change.kind === "members") {
    if (
      !Array.isArray(change.names) ||
      !change.names.length ||
      change.names.length > 200
    )
      return { error: "Add between 1 and 200 names at once." };
    const list = new Map<string, string>();
    for (const raw of change.names) {
      if (typeof raw !== "string" || !raw.trim() || raw.trim().length > 40)
        return { error: "Each game name must be between 1 and 40 characters." };
      const key = identify(raw);
      if (!list.has(key)) list.set(key, raw.trim());
    }
    const [events, sheets] = await Promise.all([
      db.events.find({}, { projection: { title: 1 } }).toArray(),
      db.sheets
        .find({ title: { $exists: true } }, { projection: { title: 1 } })
        .toArray(),
    ]);
    if (
      [...events, ...sheets].some(
        (event) => event.title && list.has(identify(event.title)),
      )
    )
      return {
        error: "Enter members’ in-game names instead of an event title.",
      };
    await saveMembers(
      db,
      Array.from(list, ([key, name]) => ({ key, name })),
    );
    return {};
  }
  if (typeof change.id !== "string" || !/^[a-f0-9]{24}$/.test(change.id))
    return { error: "Choose a valid session." };
  const _id = new mongoose.Types.ObjectId(change.id);
  const [event, sheet] = await Promise.all([
    db.events.findOne(
      { _id },
      {
        projection: {
          title: 1,
          startsAt: 1,
          endsAt: 1,
          durationMinutes: 1,
          votingEnabled: 1,
          date: 1,
          "participants.gameName": 1,
          maxParticipants: 1,
        },
      },
    ),
    db.sheets.findOne({ _id }),
  ]);
  const source = sheet?.completedEvent ?? event;
  if (change.kind !== "create" && !source?.votingEnabled && !sheet?.standalone)
    return { error: "This session could not be found." };
  const rosterKeys = new Set(Object.keys(sheet?.manual ?? {}));
  for (const participant of source?.participants ?? []) {
    if (
      participant.gameName?.trim() &&
      identify(participant.gameName) !== identify(source!.title)
    )
      rosterKeys.add(identify(participant.gameName));
  }
  for (const key of Object.keys(sheet?.excluded ?? {})) rosterKeys.delete(key);
  // A competing admin must refresh before applying a stale roster or capacity.
  const snapshot = {
    _id,
    manual: sheet?.manual ?? { $exists: false },
    capacity: sheet?.capacity ?? { $exists: false },
    excluded: sheet?.excluded ?? { $exists: false },
    outcomes: sheet?.outcomes ?? { $exists: false },
  };
  async function updateSheet(update: import("mongodb").UpdateFilter<Sheet>) {
    await db.sheets.updateOne(
      { _id },
      { $setOnInsert: { _id } },
      { upsert: true },
    );
    const result = await db.sheets.updateOne(snapshot, update);
    return result.matchedCount
      ? {}
      : { error: "The roster changed. Refresh and try again." };
  }
  if (change.kind === "create" || change.kind === "edit") {
    if (
      typeof change.title !== "string" ||
      !change.title.trim() ||
      change.title.trim().length > 120 ||
      typeof change.start !== "string" ||
      !Number.isFinite(Date.parse(change.start))
    )
      return { error: "Enter a title and a valid local date and time." };
    if (change.capacity !== 20 && change.capacity !== 25)
      return { error: "Choose 20 or 25 participants." };
    if (
      change.kind === "edit" &&
      change.capacity < rosterKeys.size &&
      change.capacity <
        (sheet?.capacity ?? (source?.maxParticipants === 20 ? 20 : 25))
    )
      return { error: "Remove participants before reducing the board size." };
    const fields = {
      capacity: change.capacity,
      title: change.title.trim(),
      start: new Date(change.start),
    };
    if (change.kind === "create") {
      if (source) return { error: "This ID belongs to an alliance event." };
      await db.sheets.updateOne(
        { _id },
        { $setOnInsert: { ...fields, standalone: true } },
        { upsert: true },
      );
    } else if (source) {
      // Fields matching the source keep following future edits on the Events page.
      const update: {
        $set?: Partial<Sheet>;
        $unset?: { title?: ""; start?: "" };
      } = { $set: { capacity: fields.capacity } };
      const originalStart = source.startsAt ?? source.date;
      if (fields.title === source.title) update.$unset = { title: "" };
      else update.$set = { ...update.$set, title: fields.title };
      if (
        Math.floor(fields.start.getTime() / 60000) ===
        Math.floor(originalStart.getTime() / 60000)
      )
        update.$unset = { ...update.$unset, start: "" };
      else update.$set = { ...update.$set, start: fields.start };
      return updateSheet(update);
    } else {
      return updateSheet({ $set: fields });
    }
    return {};
  }
  if (change.kind === "enroll") {
    if (
      !Array.isArray(change.keys) ||
      !change.keys.length ||
      change.keys.length > 200 ||
      !change.keys.every(validKey)
    )
      return { error: "Select between 1 and 200 saved members." };
    const { members } = await readRegister(db, true);
    const selected = new Set(change.keys);
    const picks = members.filter((m) => selected.has(m.key));
    if (picks.length !== selected.size)
      return {
        error: "A selected member is unavailable. Refresh the directory.",
      };
    for (const pick of picks) rosterKeys.add(pick.key);
    if (
      rosterKeys.size >
      (sheet?.capacity ?? (source?.maxParticipants === 20 ? 20 : 25))
    )
      return { error: "The selected members exceed the available places." };
    await saveMembers(db, picks);
    return updateSheet({
      $set: Object.fromEntries(picks.map((m) => ["manual." + m.key, m.name])),
      $unset: Object.fromEntries(picks.map((m) => ["excluded." + m.key, ""])),
    });
  }
  if (change.kind === "remove") {
    if (!validKey(change.key) || !rosterKeys.has(change.key))
      return { error: "This member has left the roster." };
    return updateSheet({
      $set: { ["excluded." + change.key]: true },
      $unset: { ["manual." + change.key]: "", ["outcomes." + change.key]: "" },
    });
  }
  if (change.kind !== "status" && change.kind !== "bulk-status")
    return { error: "Unknown attendance change." };
  if (
    !sheet?.completedEvent &&
    Date.now() < schedule(sheet ?? undefined, source ?? undefined).end
  )
    return { error: "Attendance can be marked after the event ends." };
  const updates = change.kind === "status" ? [change] : change.updates;
  if (
    !Array.isArray(updates) ||
    !updates.length ||
    updates.length > 200 ||
    !updates.every(
      (row) =>
        row &&
        validKey(row.key) &&
        rosterKeys.has(row.key) &&
        statuses.has(row.status),
    )
  ) {
    return { error: "Choose valid statuses for members still on the roster." };
  }
  return updateSheet({
    $set: Object.fromEntries(
      updates.map(({ key, status }) => ["outcomes." + key, status]),
    ),
  });
}
