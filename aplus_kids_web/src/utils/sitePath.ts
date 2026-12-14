const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");

export function sitePath(path: string) {
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) {
    return path;
  }
  if (basePath && (path === basePath || path.startsWith(`${basePath}/`))) {
    return path;
  }

  return `${basePath}${path}`;
}
