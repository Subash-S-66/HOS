import { api } from "@/lib/api";
import type {
  Change,
  ChangeResult,
  HistoryPage,
  MemberStatsPage,
  Register,
} from "./types";

export function loadRegister(options?: {
  view?: "upcoming";
  include?: string;
}): Promise<Register> {
  if (!options?.view) return api<Register>("/roll-call");
  const params = new URLSearchParams({ view: options.view });
  if (options.include) params.set("include", options.include);
  return api<Register>(`/roll-call?${params}`);
}

export function loadHistoryPage(
  offset: number,
  limit = 15,
): Promise<HistoryPage> {
  const params = new URLSearchParams({
    view: "history",
    offset: String(offset),
    limit: String(limit),
  });
  return api<HistoryPage>(`/roll-call?${params}`);
}

export function loadMemberStatsPage(
  offset: number,
  limit = 25,
  q = "",
): Promise<MemberStatsPage> {
  const params = new URLSearchParams({
    view: "member-stats",
    offset: String(offset),
    limit: String(limit),
  });
  if (q.trim()) params.set("q", q.trim());
  return api<MemberStatsPage>(`/roll-call?${params}`);
}

export async function changeRegister(change: Change): Promise<ChangeResult> {
  const response = await fetch("/api/roll-call", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(change),
  });
  if (response.status >= 500) throw new Error("Roll Call service unavailable.");
  return response.json();
}
