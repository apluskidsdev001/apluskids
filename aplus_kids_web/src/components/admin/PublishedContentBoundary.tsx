import { PublishedContentProvider } from "./PublishedContentProvider";
import { contentUnavailable, fetchPublishedContent } from "./publishedContent";

export default async function PublishedContentBoundary({keys, children}: {keys: string[]; children: React.ReactNode}) {
  const base = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081").replace(/\/$/, "");
  let content: Record<string, string> = {};
  let initialError: string | undefined;
  try {
    const entries = await Promise.all(keys.map(async key => [key, await fetchPublishedContent(base, key)] as const));
    content = Object.fromEntries(entries);
  } catch (error) {
    initialError = error instanceof Error && !(error instanceof TypeError) && error.name !== "TimeoutError" ? error.message : contentUnavailable;
  }
  return <PublishedContentProvider content={content} keys={keys} initialError={initialError}>{children}</PublishedContentProvider>;
}
