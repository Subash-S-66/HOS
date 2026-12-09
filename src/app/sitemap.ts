import type { MetadataRoute } from "next";
import { indexablePaths, siteUrl } from "@/lib/search-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  return indexablePaths.map(path => ({ url: new URL(path, siteUrl).href }));
}
