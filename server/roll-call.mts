import { memberKey as identify } from "./roll-call-members.mjs";
import mongoose from "mongoose";
import { publicEventFilter } from "./event-visibility.cjs";
import type {
  Change,
  ChangeResult,
  HistoryPage,
  Member,
  MemberStat,
  MemberStatsPage,
  Register,
  Session,
  Status,
} from "../src/app/roll-call/types";

export type LoadRegisterOptions = {
  view?: "all" | "upcoming" | "history" | "member-stats";
  offset?: number;
  limit?: number;
  q?: string;
  include?: string;
};

const defaultDurationMs = 2 * 60 * 60_000;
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
  deletedAt?: Date;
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
    members: db.collection<{ _id: string; name: string; deleted?: boolean }>(
      "rollcallmembers",
    ),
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
    end: start.getTime() + (duration > 0 ? duration : defaultDurationMs),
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
  now = Date.now(),
) {
  if (event.votingEnabled === true && schedule(undefined, event).end <= now) {
    await preserveCompletedEvents(collections().sheets, [event]);
  }
}

async function readRegister(
  { events, sheets, members }: Collections,
  admin: boolean,
  options?: LoadRegisterOptions,
): Promise<Register | HistoryPage | MemberStatsPage> {
  const view = options?.view ?? "all";
  const offset = Math.max(0, options?.offset ?? 0);
  const limit = Math.min(100, Math.max(1, options?.limit ?? 20));
  const queryText = (options?.q ?? "").trim().toLowerCase();
  const includeId = options?.include ?? "";
  const now = Date.now();
  const publicQuery = publicEventFilter(new Date(now));
  const [sources, records, directory] = await Promise.all([
    events
      .find(
        {
          votingEnabled: true,
          $or: [
            publicQuery,
            {
              endsAt: { $lte: new Date(now) },
              ...(admin ? {} : { hidden: false }),
            },
          ],
        },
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
    sheets.find({ deletedAt: { $exists: false } }).toArray(),
    members
      .find(admin ? {} : { deleted: { $ne: true } }, {
        projection: { name: 1, deleted: 1 },
      })
      .toArray(),
  ]);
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
    (event) =>
      schedule(undefined, event).end > now ||
      !settings.get(String(event._id))?.completedEvent,
  );
  const liveIds = new Set(liveSources.map((event) => String(event._id)));
  const snapshots = records.flatMap((record) =>
    !liveIds.has(String(record._id)) &&
    record.completedEvent &&
    schedule(undefined, record.completedEvent).end <= now &&
    (admin || record.completedEvent.hidden === false)
      ? [{ ...record.completedEvent, _id: record._id }]
      : [],
  );
  const eventSources = [...liveSources, ...snapshots];
  const eventTitles = new Set([
    ...eventSources.map((event) => identify(event.title)),
    ...records.flatMap((sheet) => (sheet.title ? [identify(sheet.title)] : [])),
  ]);
  const removedMembers = new Set(
    directory.filter((member) => member.deleted).map((member) => member._id),
  );
  const names = new Map(
    directory
      .filter((member) => !member.deleted && !eventTitles.has(member._id))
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
      if (admin && !names.has(key) && !removedMembers.has(key)) {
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
    const { start, end } = schedule(event ? undefined : sheet, event);
    const ended = now >= end;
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
      title: event?.title ?? sheet!.title!,
      start: start.toISOString(),
      rows,
    };
  }

  type Candidate = {
    id: string;
    sheet?: Sheet;
    event?: Source;
    startIso: string;
    section: "upcoming" | "history";
  };
  const candidates: Candidate[] = [
    ...eventSources.flatMap((event): Candidate[] => {
      const id = String(event._id);
      const { start, end } = schedule(undefined, event);
      const section: "upcoming" | "history" = now >= end ? "history" : "upcoming";
      // A withdrawn occurrence must never appear as a live signup.
      if (event.archived && section === "upcoming") return [];
      return [
        {
          id,
          sheet: settings.get(id),
          event,
          startIso: start.toISOString(),
          section,
        },
      ];
    }),
    ...records
      .filter((r) => r.standalone)
      .flatMap((r): Candidate[] => {
        const { start, end } = schedule(r);
        const section: "upcoming" | "history" = now >= end ? "history" : "upcoming";
        if (!admin && section !== "history") return [];
        return [
          {
            id: String(r._id),
            sheet: r,
            startIso: start.toISOString(),
            section,
          },
        ];
      }),
  ];

  if (view === "history") {
    const historyCandidates = candidates
      .filter((item) => item.section === "history")
      .sort((a, b) => b.startIso.localeCompare(a.startIso));
    const pageCandidates = historyCandidates.slice(offset, offset + limit);
    const pageSessions = pageCandidates.map((item) =>
      assemble(item.id, item.sheet, item.event),
    );
    if (discovered.size)
      await saveMembers(
        { members },
        Array.from(discovered, ([key, name]) => ({ key, name })),
      );
    return {
      canEdit: admin,
      sessions: pageSessions,
      total: historyCandidates.length,
      hasMore: offset + pageSessions.length < historyCandidates.length,
    };
  }

  if (view === "upcoming") {
    const upcomingCandidates = candidates
      .filter(
        (item) =>
          item.section === "upcoming" ||
          (includeId !== "" && item.id === includeId),
      )
      .sort((a, b) => a.startIso.localeCompare(b.startIso));
    const historyCount = candidates.filter(
      (item) => item.section === "history",
    ).length;
    const selectedSessions = upcomingCandidates.map((item) =>
      assemble(item.id, item.sheet, item.event),
    );
    if (discovered.size)
      await saveMembers(
        { members },
        Array.from(discovered, ([key, name]) => ({ key, name })),
      );
    return {
      canEdit: admin,
      sessions: selectedSessions,
      historyCount,
      members: Array.from(names, ([key, name]) => ({ key, name })).sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    };
  }

  const sessions = candidates
    .sort((a, b) => a.startIso.localeCompare(b.startIso))
    .map((item) => assemble(item.id, item.sheet, item.event));

  if (discovered.size)
    await saveMembers(
      { members },
      Array.from(discovered, ([key, name]) => ({ key, name })),
    );

  if (view === "member-stats") {
    const totals = new Map<string, MemberStat>();
    for (const session of sessions) {
      for (const row of session.rows) {
        const total = totals.get(row.key) ?? {
          key: row.key,
          name: row.name,
          joined: 0,
          signed: 0,
          played: 0,
          absent: 0,
          afk: 0,
        };
        total.name = row.name;
        total.joined++;
        total[row.status]++;
        totals.set(row.key, total);
      }
    }
    for (const [key, name] of names) {
      const total = totals.get(key);
      if (total) total.name = name;
      else
        totals.set(key, {
          key,
          name,
          joined: 0,
          signed: 0,
          played: 0,
          absent: 0,
          afk: 0,
        });
    }
    const matches = [...totals.values()]
      .filter((member) =>
        queryText ? member.name.toLowerCase().includes(queryText) : true,
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    const pageItems = matches.slice(offset, offset + limit);
    return {
      canEdit: admin,
      items: pageItems,
      total: matches.length,
      hasMore: offset + pageItems.length < matches.length,
    };
  }

  return {
    canEdit: admin,
    sessions,
    members: Array.from(names, ([key, name]) => ({ key, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  };
}

export async function loadRegister(
  admin: boolean,
  options?: LoadRegisterOptions,
) {
  return readRegister(collections(), admin, options);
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

export async function changeRegister(change: Change): Promise<ChangeResult> {
  const db = collections();
  if (!change || typeof change !== "object")
    return { error: "Invalid Roll Call request." };
  if (change.kind === "rename-member" || change.kind === "delete-member") {
    if (!validKey(change.key)) return { error: "Choose a saved member." };
    const filter = { _id: change.key, deleted: { $ne: true } };
    if (change.kind === "delete-member") {
      const result = await db.members.updateOne(filter, {
        $set: { deleted: true },
      });
      return result.matchedCount
        ? {}
        : { error: "This member is no longer in the directory." };
    }
    const name = typeof change.name === "string" ? change.name.trim() : "";
    if (!name || name.length > 40)
      return { error: "Enter a game name of 1–40 characters." };
    const directory = await db.members
      .find({ deleted: { $ne: true }, _id: { $ne: change.key } })
      .toArray();
    if (directory.some((member) => identify(member.name) === identify(name)))
      return { error: "A member with that name is already saved." };
    const result = await db.members.updateOne(filter, { $set: { name } });
    return result.matchedCount
      ? {}
      : { error: "This member is no longer in the directory." };
  }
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
    const saved = await db.members.find({}).toArray();
    const byName = new Map(
      saved.map((member) => [identify(member.name), member]),
    );
    await db.members.bulkWrite(
      Array.from(list, ([key, name]) => ({
        updateOne: {
          filter: { _id: byName.get(key)?._id ?? key },
          update: { $setOnInsert: { name }, $unset: { deleted: "" } },
          upsert: true,
        },
      })),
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
  if (sheet?.deletedAt) {
    return change.kind === "delete-event"
      ? {}
      : { error: "This event was deleted." };
  }
  const source =
    event?.votingEnabled && schedule(undefined, event).end > Date.now()
      ? event
      : (sheet?.completedEvent ?? event);
  if (change.kind !== "create" && !source?.votingEnabled && !sheet?.standalone)
    return { error: "This session could not be found." };
  const timing =
    change.kind === "create"
      ? null
      : schedule(
          source ? undefined : (sheet ?? undefined),
          source ?? undefined,
        );
  if (timing && Date.now() >= timing.end)
    return { error: "This event is in History. Its attendance is locked." };
  if (change.kind === "delete-event") {
    if (event || sheet?.completedEvent || !sheet?.standalone)
      return { error: "Only events created in Roll Call can be deleted here." };
    const result = await db.sheets.updateOne(
      {
        _id,
        standalone: true,
        deletedAt: { $exists: false },
        completedEvent: { $exists: false },
        $expr: { $gt: [{ $add: ["$start", defaultDurationMs] }, "$$NOW"] },
      },
      [{ $set: { deletedAt: "$$NOW" } }],
    );
    return result.matchedCount
      ? {}
      : {
          error:
            "This event is no longer available to delete. Refresh Roll Call.",
        };
  }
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
    deletedAt: { $exists: false },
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
    if (timing && Date.now() >= timing.end)
      return { error: "This event is in History. Its attendance is locked." };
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
      return updateSheet({ $set: { capacity: fields.capacity } });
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
    const selected = new Set(change.keys);
    const picks = (
      await db.members
        .find({ _id: { $in: [...selected] }, deleted: { $ne: true } })
        .toArray()
    ).map((member) => ({ key: member._id, name: member.name }));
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
    const result = await updateSheet({
      $set: Object.fromEntries(picks.map((m) => ["manual." + m.key, m.name])),
      $unset: Object.fromEntries(picks.map((m) => ["excluded." + m.key, ""])),
    });
    return result.error ? result : { enrolled: picks };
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
  if (timing && Date.now() < timing.start.getTime())
    return { error: "Attendance can be marked once the event starts." };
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
