export const adminNavigation = [
  { href: "/admin", label: "Dashboard", mobileLabel: "Dashboard", icon: "/icons/admin-sidebar/dashboard.png" },
  { href: "/admin/home", label: "Home Page", mobileLabel: "Home", icon: "/icons/admin-sidebar/dashboard.png" },
  { href: "/admin/info", label: "Info Page", mobileLabel: "Info", icon: "/icons/taskBar/info.png" },
  { href: "/admin/watch", label: "Watch Page", mobileLabel: "Watch", icon: "/icons/admin-sidebar/watch.png" },
  { href: "/admin/youtube", label: "YouTube Integration", mobileLabel: "YouTube", icon: "/icons/admin-sidebar/watch.png" },
  { href: "/admin/kids-zone", label: "Kids Zone", mobileLabel: "Kids Zone", icon: "/icons/admin-sidebar/kids-zone.png" },
  { href: "/admin/kids-champ", label: "Kids Champ", mobileLabel: "Kids Champ", icon: "/icons/admin-sidebar/kids-champ.png" },
  { href: "/admin/account-management", label: "Account management", mobileLabel: "Accounts", icon: "/icons/admin-sidebar/account.png" },
  { href: "/admin/messaging", label: "Messaging Center", mobileLabel: "Messages", icon: "/icons/admin-sidebar/messaging.svg" },
  { href: "/admin/email", label: "Email / SMTP", mobileLabel: "Email", icon: "/icons/admin-sidebar/messaging.svg" },
  { href: "/admin/advertisements", label: "Advertisements", mobileLabel: "Ads", icon: "/icons/admin-sidebar/advertisements.svg" },
  { href: "/admin/header-navigation", label: "Header Navigation", mobileLabel: "Navigation", icon: "/icons/admin-sidebar/dashboard.png" },
  { href: "/admin/footer", label: "Footer", mobileLabel: "Footer", icon: "/icons/admin-sidebar/footer.png" },
] as const;

const mobileRoutes = ["/admin", "/admin/kids-champ", "/admin/account-management", "/admin/watch"];
export const mobileAdminNavigation = mobileRoutes.map(href => adminNavigation.find(item => item.href === href)!);

export function isAdminRouteActive(pathname: string, href: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === href || (href !== "/admin" && path.startsWith(`${href}/`));
}
