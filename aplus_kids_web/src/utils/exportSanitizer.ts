/**
 * Neutralizes spreadsheet formula injection (CSV/Excel/Calc) including
 * multiline cells whose subsequent lines begin with =, +, -, @, tab, or CR.
 */
export function sanitizeSpreadsheetText(value: unknown): string {
  const raw = String(value ?? "");
  return raw
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .split("\n")
    .map((line) => (/^[\t\v\f ]*[=+\-@|]/.test(line) || line.startsWith("\t") ? `'${line}` : line))
    .join("\n");
}

export function sanitizeCsvCell(value: unknown): string {
  return `"${sanitizeSpreadsheetText(value).replaceAll('"', '""')}"`;
}

export function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function sanitizeSpreadsheetXml(value: unknown): string {
  return escapeXml(sanitizeSpreadsheetText(value));
}
