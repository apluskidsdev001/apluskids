import type { Metadata } from "next";

export function publicMetadata(title: string, description: string, path: string): Metadata {
  const origin = process.env.SITE_ORIGIN;
  const url = origin ? new URL(path, origin).toString() : undefined;
  return { title, description, ...(url ? { alternates: { canonical: url } } : {}),
    openGraph: { title, description, ...(url ? { url } : {}), siteName: "A+ Kids TV", type: "website" },
    twitter: { card: "summary", title, description } };
}
