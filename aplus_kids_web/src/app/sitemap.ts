import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = process.env.SITE_ORIGIN;
  if (!origin) return [];
  return ["/", "/watch/", "/market/", "/kids-zone/", "/kids-champ/", "/birthdays/", "/about-us/"].map((path) => ({
    url: new URL(path, origin).toString(),
  }));
}
