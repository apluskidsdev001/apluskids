import { publicMetadata } from "@/utils/pageMetadata";

export const metadata = publicMetadata(
  "Play LUMORA: The Forgotten Light",
  "Play LUMORA: The Forgotten Light — an original 3D adventure game in the A+ Kids TV Play Zone.",
  "/kids-zone/play/lumora/",
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
