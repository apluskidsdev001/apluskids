import { permanentRedirect } from "next/navigation";

export default function LegacyAboutUsRedirect() {
  permanentRedirect("/about-us");
}
