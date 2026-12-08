import { pageMetadata } from "@/lib/search-pages";

export const metadata = pageMetadata("/tools");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
