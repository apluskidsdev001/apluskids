const displayNames = new Intl.DisplayNames(["en"], { type: "region" });

// Official 249 ISO 3166-1 alpha-2 country and territory codes (excludes UN/CLDR macro-regions and reserved aliases).
const ISO_3166_ALPHA_2 = [
  "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT", "AU", "AW", "AX", "AZ",
  "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS",
  "BT", "BV", "BW", "BY", "BZ", "CA", "CC", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN",
  "CO", "CR", "CU", "CV", "CW", "CX", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE",
  "EG", "EH", "ER", "ES", "ET", "FI", "FJ", "FK", "FM", "FO", "FR", "GA", "GB", "GD", "GE", "GF",
  "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY", "HK", "HM",
  "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IR", "IS", "IT", "JE", "JM",
  "JO", "JP", "KE", "KG", "KH", "KI", "KM", "KN", "KP", "KR", "KW", "KY", "KZ", "LA", "LB", "LC",
  "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MH", "MK",
  "ML", "MM", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ", "NA",
  "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ", "OM", "PA", "PE", "PF", "PG",
  "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PW", "PY", "QA", "RE", "RO", "RS", "RU", "RW",
  "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS",
  "ST", "SV", "SX", "SY", "SZ", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO",
  "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "UM", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VI",
  "VN", "VU", "WF", "WS", "YE", "YT", "ZA", "ZM", "ZW",
] as const;

const countryCodeAliases: Record<string, string> = {
  "Ivory Coast": "CI",
  "Laos": "LA",
  "North Korea": "KP",
  "Palestine": "PS",
  "Russia": "RU",
  "South Korea": "KR",
  "Syria": "SY",
  "Taiwan": "TW",
  "Tanzania": "TZ",
  "United Kingdom": "GB",
  "United States": "US",
  "Vatican City": "VA",
  "Vietnam": "VN",
};

const regionEntries = ISO_3166_ALPHA_2.map((code) => ({
  code,
  name: displayNames.of(code) || code,
})).filter(({ code, name }) => name !== code && name !== "Unknown Region");

export const countryOptions = [...regionEntries].sort((left, right) =>
  left.name.localeCompare(right.name),
);

export const countries = Array.from(
  new Set([...regionEntries.map(({ name }) => name), ...Object.keys(countryCodeAliases)]),
).sort((left, right) => left.localeCompare(right));

const countryCodes = new Map<string, string>();
for (const { name, code } of regionEntries) {
  countryCodes.set(name, code);
  countryCodes.set(name.toLowerCase(), code);
}
for (const [alias, code] of Object.entries(countryCodeAliases)) {
  countryCodes.set(alias, code);
  countryCodes.set(alias.toLowerCase(), code);
}

export function getCountryCode(countryName: string) {
  const trimmed = countryName.trim();
  if (!trimmed) return "";
  return countryCodes.get(trimmed) || countryCodes.get(trimmed.toLowerCase()) || "";
}
