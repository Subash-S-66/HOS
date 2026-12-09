import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import AdminLoginForm from "./login-form";

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    returnTo?: string;
    event?: string;
    edit?: string;
    tab?: string;
  }>;
}) {
  const [params, session] = await Promise.all([
    searchParams,
    getAdminSession(),
  ]);
  let destination = "/admin";
  let backHref = "/";
  if (params.returnTo === "hive-map") {
    destination = "/hive-map";
    backHref = destination;
  }
  if (params.returnTo === "roll-call") {
    const query = new URLSearchParams();
    if (
      typeof params.event === "string" &&
      /^[a-f0-9]{24}$/.test(params.event)
    ) {
      query.set("event", params.event);
    }
    if (params.tab === "members") query.set("tab", "members");
    backHref = "/roll-call" + (query.size ? "?" + query : "");
    if (params.edit === "1") query.set("edit", "1");
    destination = "/roll-call" + (query.size ? "?" + query : "");
  }
  if (session) redirect(destination);
  return <AdminLoginForm destination={destination} backHref={backHref} />;
}
