export const contentUnavailable = "Unable to load content from the server. Please check your connection and try again.";

export async function fetchPublishedContent(base: string, key: string): Promise<string> {
  const response = await fetch(`${base}/api/v1/site-content/${encodeURIComponent(key)}`, {
    cache: "no-store", signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) throw new Error("This content has not been published yet. Please publish it from the admin panel.");
  if (!response.ok) throw new Error(contentUnavailable);
  try {
    const body = await response.json();
    const value = JSON.parse(body.payload);
    if (!value || typeof value !== "object") throw new Error();
    const arrayKeys = ["home-shortcuts", "watch-videos", "watch-categories", "kids-zone-content", "footer-content"];
    const suffix = key.replace("aplus-published-", "");
    if (arrayKeys.includes(suffix) && (!Array.isArray(value) || value.some(item => !item || typeof item !== "object"))) throw new Error();
    if (!arrayKeys.includes(suffix) && Array.isArray(value)) throw new Error();
    const requiredStrings: Record<string, string[]> = {
      "home-hero": ["titleLineOne", "titleLineTwo", "titleLineThree", "description", "videoUrl", "primaryLabel", "primaryUrl", "secondaryLabel", "secondaryUrl"],
      "home-live": ["title", "badge", "nowLabel", "programName", "buttonLabel", "linkUrl", "videoUrl", "channelLabel"],
      "watch-copy": ["pageTitle", "pageDescription", "programsTitle", "trailersTitle", "categoriesTitle"],
    };
    if ((requiredStrings[suffix] ?? []).some(field => typeof value[field] !== "string")) throw new Error();
    const itemStrings: Record<string, string[]> = {
      "watch-videos": ["id", "title", "youtubeUrl", "type", "category"],
      "watch-categories": ["id", "name", "icon"], "home-shortcuts": ["id", "label", "href", "icon"],
      "kids-zone-content": ["id", "section", "title", "description", "linkLabel", "linkUrl"],
      "footer-content": ["id", "section", "title", "description", "linkLabel", "linkUrl"],
    };
    if (itemStrings[suffix] && value.some((item: Record<string, unknown>) => typeof item.active !== "boolean" || itemStrings[suffix].some(field => typeof item[field] !== "string"))) throw new Error();
    if (suffix === "watch-schedule" && Object.values(value).some(day => !Array.isArray(day) || day.some(item => !item || typeof item.time !== "string" || typeof item.title !== "string" || typeof item.id !== "string"))) throw new Error();
    return body.payload;
  } catch { throw new Error("Published content is invalid. Please review and publish it again from the admin panel."); }
}
