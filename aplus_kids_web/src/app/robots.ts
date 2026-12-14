import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  const origin=process.env.SITE_ORIGIN;
  return {rules:{userAgent:"*",allow:"/",disallow:["/admin", "/profile", "/login", "/register", "/reset-password", "/verify-email", "/search"]},...(origin?{sitemap:new URL("/sitemap.xml",origin).toString()}:{})};
}
