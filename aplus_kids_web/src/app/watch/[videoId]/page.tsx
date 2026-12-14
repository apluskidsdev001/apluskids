import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PlaybackPage from "@/components/watch/PlaybackPage";
import { fetchCatalogVideo } from "@/components/watch/catalogServer";
import { publicMetadata } from "@/utils/pageMetadata";
type Props = { params: Promise<{ videoId: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { videoId } = await params, video = await fetchCatalogVideo(videoId);
  if (!video) return { title: "Video unavailable", robots: { index: false } };
  const meta = publicMetadata(video.title, video.description.slice(0, 160) || `Watch ${video.title} on A Plus TV.`, `/watch/${videoId}/`);
  return { ...meta, openGraph: { ...meta.openGraph, images: [{ url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, width: 480, height: 360 }] }, twitter: { ...meta.twitter, card: "summary_large_image" } };
}
export default async function VideoPage({ params }: Props) {
  const { videoId } = await params, video = await fetchCatalogVideo(videoId);
  if (!video) notFound();
  return <PlaybackPage video={video}/>;
}
