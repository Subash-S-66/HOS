import { cookies } from "next/headers";
import { apiUrl } from "./api";

export async function getAdminSession(): Promise<{ username: string } | null> {
  const session = (await cookies()).get("hos_admin_session");
  if (!session) return null;
  const response = await fetch(`${apiUrl}/auth/session`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${session.value}` },
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Admin session service unavailable.");
  return response.json();
}
