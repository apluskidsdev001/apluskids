import AboutUsPage from "@/components/about_us";
import PublishedContentBoundary from "@/components/admin/PublishedContentBoundary";
import { INFO_PUBLISHED_KEY } from "@/components/about_us/infoContent";

export default function AboutUsRoute() {
  return <PublishedContentBoundary keys={[INFO_PUBLISHED_KEY]}><AboutUsPage /></PublishedContentBoundary>;
}
