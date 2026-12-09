import { getAdminSession } from "@/lib/auth";
import HiveWorkspace from "./workspace";
import "./hive-map.css";

export const metadata = { title: "Hive Map" };

export default async function HiveMapPage() {
  const admin = Boolean(await getAdminSession());
  return (
    <div className="hq-width hive-page">
      <h1>Hive Map</h1>
      <HiveWorkspace admin={admin} />
    </div>
  );
}
