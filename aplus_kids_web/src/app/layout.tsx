import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import AppFooter from "@/components/layout/AppFooter";
import TaskBar from "@/components/taskBar/TaskBar";
import BackendLoadingOverlay from "@/components/layout/BackendLoadingOverlay";
import "@fontsource/roboto/400.css";
import "@fontsource/roboto/500.css";
import "@fontsource/roboto/700.css";
import "./globals.css";
import "./public-mobile.css";
import "./dark-mode.css";
import PublicPresentation from "@/components/layout/PublicPresentation";

const themeBootstrapScript = `(function(){try{var p=window.location.pathname||"";if(p==="/admin"||p.indexOf("/admin/")===0){document.documentElement.setAttribute("data-admin-route","true");return;}var t=window.localStorage.getItem("aplus-theme")||window.localStorage.getItem("aplus-watch-theme");if(t==="dark"){document.documentElement.setAttribute("data-theme","dark");document.documentElement.setAttribute("data-watch-theme","dark");}}catch(e){}})();`;

const fredoka = localFont({
  src: [
    {
      path: "../../public/fonts/Fredoka-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/Fredoka-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../public/fonts/Fredoka-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
});

export const metadata: Metadata = {
  title: { default: "A+ Kids TV", template: "%s | A+ Kids TV" },
  description: "Explore A+ Kids TV programs, activities and events.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://i.ytimg.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://i.ytimg.com" />
        <link rel="dns-prefetch" href="https://img.youtube.com" />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
      </head>
      <body className={`${fredoka.className} min-h-full flex flex-col pb-24 laptop:pb-0`}>

          <BackendLoadingOverlay />
          <PublicPresentation>
          <TaskBar />
          {children}
          <AppFooter />
          </PublicPresentation>

      </body>
    </html>
  );
}
