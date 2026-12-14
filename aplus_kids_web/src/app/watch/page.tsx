import Watch from "@/components/watch/Watch";
import CatalogWatch from "@/components/watch/CatalogWatch";
import { fetchCatalog } from "@/components/watch/catalogServer";
import { youtubeThumbnail } from "@/components/watch/watchModel";

export default async function WatchPage() {
  const [catalog, featured, shorts] = await Promise.all([
    fetchCatalog("type=Regular&size=20"),
    fetchCatalog("sort=featured&featured=true&type=Regular&size=4"),
    fetchCatalog("type=Short&sort=latest&size=10"),
  ]);
  const featuredItems = featured?.items || [];
  const shortsItems = shorts?.items || [];
  const preloadUrls = Array.from(
    new Set([
      ...shortsItems.slice(0, 6).map((item) => youtubeThumbnail(item.id, false)),
      ...(catalog?.items || []).slice(0, 4).map((item) => youtubeThumbnail(item.id, false)),
      ...(featuredItems[0] ? [youtubeThumbnail(featuredItems[0].id, true)] : []),
    ]),
  ).slice(0, 10);

  return catalog?.catalogConfigured ? (
    <>
      {preloadUrls.map((href) => (
        <link
          key={href}
          rel="preload"
          as="image"
          href={href}
          fetchPriority="high"
          referrerPolicy="no-referrer"
        />
      ))}
      <CatalogWatch
        initial={catalog}
        featuredInitial={featuredItems}
        shortsInitial={shortsItems}
        shortsTotalInitial={shorts?.total || 0}
      />
    </>
  ) : (
    <Watch />
  );
}
