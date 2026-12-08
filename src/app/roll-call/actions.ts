"use server";

import { memberKey as identify } from "../../../server/roll-call-members.mjs";
import { participationOpensAt } from "../../../server/event-signup-window.cjs";
import mongoose from "mongoose";
import { getAdminSession } from "@/lib/auth";
import connectToDatabase from "@/lib/db";
import {
  statuses,
  type Change,
  type Member,
  type Register,
  type Session,
  type Status,
} from "./types";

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
  historySince?: Date;
  title?: string;
  start?: Date;
  capacity?: 20 | 25;
  standalone?: boolean;
  manual?: Record<string, string>;
  outcomes?: Record<string, Status>;
};
const validKey = (key: unknown): key is string =>
  typeof key === "string" && /^[a-f0-9]{64}$/.test(key);
async function collections() {
  await connectToDatabase();
  const db = mongoose.connection.db!;
  return {
    events: db.collection<Source>("events"),
    sheets: db.collection<Sheet>("rollcalls"),
    members: db.collection<{ _id: string; name: string }>("rollcallmembers"),
  };
}
type Collections = Awaited<ReturnType<typeof collections>>;

async function readRegister(
  { events, sheets, members }: Collections,
  admin: boolean,
): Promise<Register> {
  const [sources, records, directory] = await Promise.all([
    events
      .find(admin ? {} : { hidden: false }, {
        projection: {
          title: 1,
          startsAt: 1,
          endsAt: 1,
          durationMinutes: 1,
          date: 1,
          archived: 1,
          hidden: 1,
          createdAt: 1,
          votingEnabled: 1,
          votingStartsBeforeDays: 1,
          "participants.gameName": 1,
          maxParticipants: 1,
        },
      })
      .toArray(),
    sheets.find().toArray(),
    admin ? members.find().toArray() : [],
  ]);
  const names = new Map(directory.map((m) => [m._id, m.name]));
  const settings = new Map(records.map((r) => [String(r._id), r]));
  const now = Date.now();
  function assemble(id: string, sheet?: Sheet, event?: Source): Session {
    const signup = new Map<string, string>();
    for (const p of event?.participants || []) {
      if (p.gameName?.trim())
        signup.set(identify(p.gameName), p.gameName.trim());
    }
    const roster = new Map([...Object.entries(sheet?.manual || {}), ...signup]);
    const rows = Array.from(roster, ([key, name]) => {
      if (admin && !names.has(key)) names.set(key, name);
      return {
        key,
        name,
        source: signup.has(key),
        status: sheet?.outcomes?.[key] || ("signed" as Status),
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
    const start = sheet?.start ?? event?.startsAt ?? event!.date;
    const duration = event?.endsAt
      ? event.endsAt.getTime() - (event.startsAt ?? event.date).getTime()
      : (event?.durationMinutes ?? 0) * 60_000;
    const opensAt = event
      ? participationOpensAt({
          ...event,
          createdAt:
            event.createdAt ?? new mongoose.Types.ObjectId(id).getTimestamp(),
        }).getTime()
      : start.getTime();
    return {
      id,
      capacity: sheet?.capacity ?? (event?.maxParticipants === 20 ? 20 : 25),
      opensAt,
      phase: start.getTime() > now ? "Yet to start"
        : event?.archived || (duration > 0 && now >= start.getTime() + duration) ? "Ended"
        : duration > 0 ? "In progress" : "Started",
      section: sheet?.historySince
        ? "history"
        : event?.hidden
          ? event.archived
            ? "history"
            : "officer"
          : "upcoming",
      linked: !!event,
      archived: !!event?.archived,
      title: sheet?.title ?? event!.title,
      start: start.toISOString(),
      rows,
    };
  }
  const sessions = [
    ...sources.map((e) =>
      assemble(String(e._id), settings.get(String(e._id)), e),
    ),
    ...records
      .filter((r) => r.standalone)
      .map((r) => assemble(String(r._id), r)),
  ].sort((a, b) => a.start.localeCompare(b.start));
  // An ended occurrence stays on the board until a newer signup window opens.
  const opened = sessions
    .filter((s) => s.section === "upcoming" && s.opensAt <= now)
    .sort(
      (a, b) =>
        b.opensAt - a.opensAt ||
        b.start.localeCompare(a.start) ||
        b.id.localeCompare(a.id),
    );
  const latest = opened[0]?.opensAt;
  for (const s of opened)
    s.section = s.opensAt === latest ? "current" : "history";
  for (const session of sessions) {
    if (session.phase === "Started" && session.section === "history") session.phase = "Ended";
  }
  const superseded = opened.filter((s) => s.section === "history");
  if (superseded.length) {
    // Keep History stable if the newer event is subsequently removed or rescheduled.
    await sheets.bulkWrite(
      superseded.map((s) => ({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(s.id) },
          update: { $min: { historySince: new Date(latest) } },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }
  return {
    sessions,
    members: Array.from(names, ([key, name]) => ({ key, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  };
}

export async function loadRegister() {
  const admin = Boolean(await getAdminSession());
  return readRegister(await collections(), admin);
}

async function saveMembers(db: Collections, list: Member[]) {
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
  if (!(await getAdminSession()))
    return { error: "Administrator sign-in is required to change attendance." };
  const db = await collections();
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
    await saveMembers(
      db,
      Array.from(list, ([key, name]) => ({ key, name })),
    );
    return {};
  }
  if (typeof change.id !== "string" || !/^[a-f0-9]{24}$/.test(change.id))
    return { error: "Choose a valid session." };
  const _id = new mongoose.Types.ObjectId(change.id);
  const [source, sheet] = await Promise.all([
    db.events.findOne(
      { _id },
      {
        projection: {
          title: 1,
          startsAt: 1,
          date: 1,
          "participants.gameName": 1,
          maxParticipants: 1,
        },
      },
    ),
    db.sheets.findOne({ _id }),
  ]);
  if (change.kind !== "create" && !source && !sheet?.standalone)
    return { error: "This session could not be found." };
  const rosterKeys = new Set(Object.keys(sheet?.manual ?? {}));
  for (const participant of source?.participants ?? []) {
    if (participant.gameName?.trim())
      rosterKeys.add(identify(participant.gameName));
  }
  // A competing admin must refresh before applying a stale roster or capacity.
  const snapshot = {
    _id,
    manual: sheet?.manual ?? { $exists: false },
    capacity: sheet?.capacity ?? { $exists: false },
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
    });
  }
  if (change.kind !== "status" && change.kind !== "remove")
    return { error: "Unknown attendance change." };
  if (!validKey(change.key)) return { error: "Choose a roster member." };
  const signed = source?.participants?.some(
    (p) => p.gameName && identify(p.gameName) === change.key,
  );
  if (!signed && !sheet?.manual?.[change.key])
    return { error: "This member has left the roster." };
  if (change.kind === "remove") {
    if (signed) return { error: "This signup is managed on the Events page." };
    await db.sheets.updateOne(
      { _id },
      {
        $unset: {
          ["manual." + change.key]: "",
          ["outcomes." + change.key]: "",
        },
      },
    );
  } else {
    if (
      typeof change.status !== "string" ||
      !Object.hasOwn(statuses, change.status)
    )
      return { error: "Choose a valid attendance status." };
    const result = await db.sheets.updateOne(
      signed ? { _id } : { _id, ["manual." + change.key]: { $exists: true } },
      { $set: { ["outcomes." + change.key]: change.status } },
      { upsert: Boolean(signed) },
    );
    if (!result.matchedCount && !result.upsertedCount)
      return { error: "This member has left the roster." };
  }
  return {};
}
