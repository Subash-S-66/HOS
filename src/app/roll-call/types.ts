export const statuses = {
  signed: {
    label: "Signed up",
    meaning: "On the roster, awaiting attendance.",
  },
  played: {
    label: "Played",
    meaning: "Took the field for this event.",
  },
  absent: { label: "No-show", meaning: "Signed up and did not play." },
  afk: { label: "AFK", meaning: "Joined play, then went inactive." },
} as const;
export type Status = keyof typeof statuses;
export type Member = { key: string; name: string };
export type Section = "upcoming" | "history";
export type Session = {
  section: Section;
  capacity: 20 | 25;
  end: string;
  phase: "Yet to start" | "In progress" | "Ended";
  id: string;
  title: string;
  start: string;
  linked: boolean;
  archived: boolean;
  rows: (Member & { status: Status; source: boolean })[];
};
export type MemberStat = {
  key: string;
  name: string;
  joined: number;
  signed: number;
  played: number;
  absent: number;
  afk: number;
};
export type Register = {
  sessions: Session[];
  members: Member[];
  canEdit: boolean;
  historyCount?: number;
};
export type HistoryPage = {
  sessions: Session[];
  total: number;
  hasMore: boolean;
  canEdit: boolean;
};
export type MemberStatsPage = {
  items: MemberStat[];
  total: number;
  hasMore: boolean;
  canEdit: boolean;
};
export type Change =
  | {
      kind: "create" | "edit";
      id: string;
      title: string;
      start: string;
      capacity: 20 | 25;
    }
  | { kind: "delete-event"; id: string }
  | { kind: "rename-member"; key: string; name: string }
  | { kind: "delete-member"; key: string }
  | { kind: "members"; names: string[] }
  | { kind: "enroll"; id: string; keys: string[] }
  | {
      kind: "bulk-status";
      id: string;
      updates: { key: string; status: Status }[];
    }
  | { kind: "status"; id: string; key: string; status: Status }
  | { kind: "remove"; id: string; key: string };

export type ChangeResult = { error?: string; enrolled?: Member[] };
