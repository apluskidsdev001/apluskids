import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import AdminShell from "@/components/admin/AdminShell";
import "./admin-mobile.css";

const roboto = localFont({
  src: [
    { path: "../../../node_modules/@fontsource/roboto/files/roboto-latin-400-normal.woff2", weight: "400" },
    { path: "../../../node_modules/@fontsource/roboto/files/roboto-latin-500-normal.woff2", weight: "500" },
    { path: "../../../node_modules/@fontsource/roboto/files/roboto-latin-600-normal.woff2", weight: "600" },
    { path: "../../../node_modules/@fontsource/roboto/files/roboto-latin-700-normal.woff2", weight: "700" },
  ],
  display: "swap",
});

export const metadata: Metadata = {
  title: "A Plus Kids Admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className={roboto.className}><AdminShell>{children}</AdminShell></div>;
}
