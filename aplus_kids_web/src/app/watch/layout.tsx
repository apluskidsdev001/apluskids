import { publicMetadata } from "@/utils/pageMetadata";
import PublishedContentBoundary from "@/components/admin/PublishedContentBoundary";
export const metadata=publicMetadata("Watch","Explore A+ Kids TV programs, trailers and schedules.","/watch/");
export default function Layout({children}:{children:React.ReactNode}) { return <PublishedContentBoundary keys={["aplus-published-watch-categories","aplus-published-watch-videos","aplus-published-watch-copy","aplus-published-watch-schedule"]}>{children}</PublishedContentBoundary>; }
