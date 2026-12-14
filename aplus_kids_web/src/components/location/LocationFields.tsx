"use client";

import { useEffect, useId, useState } from "react";
import { resolveApiBaseUrl } from "@/utils/auth";

type Area = { code: string; name: string; province_code?: string };
type Place = { id: string; name: string; district: string; province: string; kind: string };
type Props = {
  countryCode?: string;
  defaultProvince?: string;
  defaultHometown?: string;
  value?: { province: string; hometown: string };
  onChange?: (field: "province" | "hometown", value: string) => void;
  className: string;
  includeCountry?: boolean;
};

/** The same public, non-personal catalogue is used by registration, profiles and programme entries. */
export default function LocationFields({
  countryCode = "LK",
  defaultProvince = "",
  defaultHometown = "",
  value,
  onChange,
  className,
  includeCountry = false,
}: Props) {
  const uid = useId();
  const [country, setCountry] = useState(countryCode);
  const [province, setProvince] = useState(defaultProvince);
  const [town, setTown] = useState(defaultHometown);
  const [catalogue, setCatalogue] = useState<{ provinces: Area[]; districts: Area[] } | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [focused, setFocused] = useState(false);

  const actualCountry = includeCountry ? country : countryCode;
  const actualProvince = value?.province ?? province;
  const actualTown = value?.hometown ?? town;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${resolveApiBaseUrl()}/api/v1/locations`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(setCatalogue)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!focused || actualCountry !== "LK" || actualTown.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const p = catalogue?.provinces.find((item) => item.name === actualProvince);
      fetch(
        `${resolveApiBaseUrl()}/api/v1/locations/places?${new URLSearchParams({ search: actualTown, province: p?.code || "" })}`,
        { signal: controller.signal },
      )
        .then((r) => (r.ok ? r.json() : []))
        .then(setPlaces)
        .catch(() => {});
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [actualTown, actualProvince, actualCountry, focused, catalogue]);

  function change(key: "province" | "hometown", text: string) {
    if (onChange) onChange(key, text);
    else if (key === "province") setProvince(text);
    else setTown(text);
  }

  return (
    <>
      {includeCountry ? (
        <label className="grid gap-1.5 text-xs font-medium text-slate-600">
          Country code
          <input
            name="countryCode"
            required
            maxLength={2}
            value={country}
            onChange={(e) => setCountry(e.target.value.toUpperCase())}
            className={className}
          />
        </label>
      ) : null}
      <label className="grid gap-1.5 text-xs font-medium text-slate-600">
        Province
        <input
          required
          name="province"
          maxLength={120}
          value={actualProvince}
          onChange={(e) => change("province", e.target.value)}
          list={actualCountry === "LK" ? `${uid}-provinces` : undefined}
          className={className}
          autoComplete="address-level1"
          placeholder="Choose province / state"
        />
        {actualCountry === "LK" ? (
          <datalist id={`${uid}-provinces`}>
            {catalogue?.provinces.map((p) => <option key={p.code} value={p.name} />)}
          </datalist>
        ) : null}
      </label>
      <div
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setFocused(false);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setFocused(false);
        }}
      >
        <label className="grid gap-1.5 text-xs font-medium text-slate-600">
          Hometown
          <input
            required
            name="hometown"
            maxLength={120}
            value={actualTown}
            onFocus={() => setFocused(true)}
            onChange={(e) => {
              change("hometown", e.target.value);
              setFocused(true);
            }}
            className={className}
            autoComplete="address-level2"
            placeholder="Type town or city"
          />
        </label>
        {focused && actualCountry === "LK" && actualTown.length >= 2 ? (
          <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
            {places.map((p) => (
              <button
                type="button"
                key={p.id}
                className="block w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-blue-50"
                onClick={() => {
                  change("province", p.province);
                  change("hometown", p.name);
                  setFocused(false);
                }}
              >
                <strong>{p.name}</strong>
                <span className="mt-0.5 block text-[10px] text-slate-400">
                  {p.district} · {p.province} · {p.kind} area
                </span>
              </button>
            ))}
            <button
              type="button"
              className="w-full border-t border-slate-100 px-3 py-3 text-left text-xs text-blue-600"
              onClick={() => setFocused(false)}
            >
              Not listed? Keep my typed hometown
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
