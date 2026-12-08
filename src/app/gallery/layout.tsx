import { pageMetadata } from "@/lib/search-pages";

export const metadata = pageMetadata("/gallery");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
