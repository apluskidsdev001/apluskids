import Home from "@/components/home/Home";
import PublishedContentBoundary from "@/components/admin/PublishedContentBoundary";

export default function HomePage() {
  return (
    <PublishedContentBoundary keys={["aplus-published-home-hero","aplus-published-home-shortcuts","aplus-published-home-live","aplus-published-watch-videos","aplus-published-watch-schedule"]}>
      <Home/>
    </PublishedContentBoundary>
  );
}
