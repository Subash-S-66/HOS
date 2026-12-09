import { api } from "@/lib/api";
import type { Change, ChangeResult, Register } from "./types";

export function loadRegister() {
  return api<Register>("/roll-call");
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
