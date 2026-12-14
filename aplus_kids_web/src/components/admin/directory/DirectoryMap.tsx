"use client";

import { useEffect, useState } from "react";
import AdminDialog from "../AdminDialog";
import { compactRegionCount, prepareMapRegion, regionPreviewViewBox, type MapRegion, type PreparedMapRegion } from "./mapGeometry";
import { button, count, Filters, months, Notice, panel, primary, useResource } from "./shared";

type Group = { code?: string; name: string; count: number; type?: string };
type Analytics = {
  summary: { records: number; unknown_age: number; unknown_location: number; outside_sri_lanka: number; mapped_province: number; mapped_district: number };
  provinces: Group[]; districts: Group[]; hometowns: Group[]; birthdays: Group[]; ages: Group[]; coverage: Group[]; sources: Group[]; activity: Group[]; asOf: string;
};
type Level = "province" | "district";
type MapData = { viewBox: string; province: MapRegion[]; district: MapRegion[] };
type PreparedMap = { viewBox: string; province: PreparedMapRegion[]; district: PreparedMapRegion[] };
type Preview = { level: Level; region: PreparedMapRegion };

function Bars({ title, items, onClick }: { title: string; items: Group[]; onClick?: (g: Group) => void }) {
  const max = Math.max(1, ...items.map(g => g.count));
  return <section className={panel}>
    <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
    <div className="mt-5 space-y-3">{items.length ? items.map((g, i) => <button type="button" key={`${g.name}-${g.code}-${g.type}-${i}`} disabled={!onClick} onClick={() => onClick?.(g)} className="group block w-full rounded-md text-left focus:outline-blue-500">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]"><span className="truncate text-slate-600">{g.name}{g.type ? ` · ${g.type.replaceAll("_", " ")}` : ""}</span><span className="font-semibold text-slate-700">{count(g.count)}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-400 transition-all group-hover:bg-blue-600" style={{ width: `${Math.max(g.count ? 1 : 0, g.count / max * 100)}%` }} /></div>
    </button>) : <p className="text-xs text-slate-400">No matching data.</p>}</div>
  </section>;
}

function RegionCount({ region, value, enlarged = false }: { region: PreparedMapRegion; value: number; enlarged?: boolean }) {
  const label = enlarged ? count(value) : compactRegionCount(value);
  const size = Math.min(enlarged ? Math.min(region.bounds.width, region.bounds.height) * 0.2 : 16, region.label.radius * 1.5 / Math.max(1, label.length * 0.62));
  return <text x={region.label.x} y={region.label.y} textAnchor="middle" dominantBaseline="central" fill="#102348" stroke="white" strokeWidth={size * 0.22} paintOrder="stroke" strokeLinejoin="round" fontSize={size} fontWeight="800" pointerEvents="none" aria-hidden="true" data-region-count={region.code}>{label}</text>;
}

export default function DirectoryMap({ filters, refresh, onFilter }: { filters: Filters; refresh: number; onFilter: (update: Filters) => void }) {
  const { data, error, loading } = useResource<Analytics>("/analytics", filters, refresh);
  const [map, setMap] = useState<PreparedMap | null>(null);
  const [mapError, setMapError] = useState("");
  const [level, setLevel] = useState<Level>("province");
  const [hover, setHover] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/maps/sri-lanka.json", { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error("Map geometry could not be loaded."); return response.json() as Promise<MapData>; })
      .then(geometry => {
        if (!controller.signal.aborted) setMap({ viewBox: geometry.viewBox, province: geometry.province.map(prepareMapRegion), district: geometry.district.map(prepareMapRegion) });
      })
      .catch(reason => { if (!controller.signal.aborted) setMapError(reason instanceof Error ? reason.message : "Map unavailable."); });
    return () => controller.abort();
  }, []);

  if (error) return <Notice error>{error}</Notice>;
  if (!data) return <Notice>Loading audience totals…</Notice>;

  const groups = level === "province" ? data.provinces : data.districts;
  const values = new Map(groups.map(group => [group.code, group.count]));
  const max = Math.max(1, ...groups.map(group => group.count));
  const selected = map?.[level].find(region => region.code === hover);
  const mapped = level === "province" ? data.summary.mapped_province : data.summary.mapped_district;
  const unresolved = data.summary.records - mapped - data.summary.outside_sri_lanka;
  const previewCount = preview ? (preview.level === "province" ? data.provinces : data.districts).find(group => group.code === preview.region.code)?.count || 0 : 0;

  function choose(code: string, chosenLevel = level) {
    setPreview(null);
    onFilter(chosenLevel === "province" ? { country: "LK", province: code, district: "" } : { country: "LK", district: code, province: "" });
  }
  function inspect(code: string) {
    const region = map?.[level].find(item => item.code === code);
    if (region) setPreview({ level, region });
    else choose(code);
  }
  function changeLevel(next: Level) {
    setLevel(next);
    setHover(null);
    setPreview(null);
  }

  return <div className={`space-y-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
    <div className="grid gap-3 tablet:grid-cols-4">{[[data.summary.records, "Matching records"], [mapped, `Located by ${level}`], [unresolved, `Unknown ${level}`], [data.summary.outside_sri_lanka, "Outside Sri Lanka"]].map(([n, label]) => <div key={label} className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4"><p className="text-2xl font-semibold text-blue-900">{count(Number(n))}</p><p className="mt-1 text-[11px] text-slate-500">{label}</p></div>)}</div>
    <section className={`${panel} grid gap-6 laptop:grid-cols-[1.1fr_1fr]`}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-[10px] font-bold uppercase tracking-widest text-blue-500">Audience locations</p><h3 className="mt-1 text-xl font-semibold text-slate-800">Where A Plus Kids comes from</h3></div>
          <div className="flex gap-2"><button type="button" onClick={() => changeLevel("province")} aria-pressed={level === "province"} className={level === "province" ? primary : button}>Provinces</button><button type="button" onClick={() => changeLevel("district")} aria-pressed={level === "district"} className={level === "district" ? primary : button}>Districts</button></div>
        </div>
        <div className="mt-4 rounded-2xl bg-gradient-to-b from-sky-50 to-white p-2 tablet:p-4">
          <p aria-live="polite" className="mb-2 rounded-lg border border-white bg-white/90 px-3 py-2 text-xs text-blue-900">{selected ? `${selected.name} · ${count(values.get(selected.code) || 0)} records` : "Tap an area to preview it, then tap again to view its records."}</p>
          {map ? <svg viewBox={map.viewBox} className="mx-auto block h-auto w-full max-w-[400px]" aria-label={`Sri Lanka audience by ${level}`} role="group" data-directory-map>
            {map[level].map(region => {
              const n = values.get(region.code) || 0;
              const light = 96 - 52 * Math.sqrt(n / max);
              return <g key={region.code} role="button" tabIndex={0} aria-haspopup="dialog" aria-label={`${region.name}: ${count(n)} records. Preview area.`} data-region-code={region.code}
                onMouseEnter={() => setHover(region.code)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(region.code)} onBlur={() => setHover(null)} onClick={() => inspect(region.code)}
                onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); inspect(region.code); } }} className="group cursor-pointer outline-none">
                <title>{region.name}: {count(n)} records</title>
                <path d={region.path} fill={n ? `hsl(213 86% ${light}%)` : "#e2e8f0"} fillRule="evenodd" stroke={hover === region.code ? "#0f172a" : "white"} strokeWidth={hover === region.code ? 1.8 : 0.9} className="group-focus:stroke-slate-900" />
                <RegionCount region={region} value={n} />
              </g>;
            })}
          </svg> : <Notice error={Boolean(mapError)}>{mapError || "Loading Sri Lanka map…"}</Notice>}
          <div className="mx-auto mt-3 flex max-w-xs items-center gap-3 text-[10px] text-slate-400"><span>0</span><span className="h-2 flex-1 rounded-full bg-gradient-to-r from-blue-50 to-blue-700" /><span>{count(max)}</span></div>
        </div>
        <p className="mt-3 text-[10px] leading-4 text-slate-400">Stored audience locations, counted as directory records. Multiple sources may describe one child until an approved merge. Boundaries represent 2017; records use the current catalogue. © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap contributors</a>, Wambacher / geoBoundaries, ODbL 1.0. <a href="/maps/sri-lanka.json" className="underline" download>Download map data</a>.</p>
      </div>
      <div>
        <h4 className="text-sm font-semibold text-slate-800">{level === "province" ? "Province" : "District"} ranking</h4><p className="mt-1 text-[11px] text-slate-400">Share of all {count(data.summary.records)} matching records</p>
        <div className="mt-4 max-h-[570px] overflow-auto"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-white text-[10px] text-slate-400"><tr><th className="pb-3 font-medium">Region</th><th className="pb-3 text-right font-medium">Records</th><th className="pb-3 text-right font-medium">Share</th></tr></thead><tbody>{groups.map(group => <tr key={group.code} className="border-t border-slate-100"><td className="py-3"><button type="button" className="font-medium text-blue-700 hover:underline" aria-haspopup={map?.[level].some(region => region.code === group.code) ? "dialog" : undefined} onClick={() => inspect(group.code!)}>{group.name}</button><div className="mt-2 h-1 rounded-full bg-blue-100" style={{ width: `${Math.max(2, group.count / max * 100)}%` }} /></td><td className="text-right font-semibold">{count(group.count)}</td><td className="text-right text-slate-400">{data.summary.records ? (group.count / data.summary.records * 100).toFixed(1) : 0}%</td></tr>)}</tbody></table></div>
        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">{count(unresolved)} records have no resolved {level}. {count(data.summary.outside_sri_lanka)} are outside Sri Lanka. These stay visible in the total.</p>
      </div>
    </section>
    <div className="grid gap-4 tablet:grid-cols-2 laptop:grid-cols-3">
      <Bars title="Current age · unknown years stay unknown" items={data.ages} onClick={group => onFilter(group.name === "Unknown" ? { unknownAge: "true", minAge: "", maxAge: "" } : group.name === "18+" ? { unknownAge: "", minAge: "18", maxAge: "" } : { unknownAge: "", minAge: group.name.split("–")[0], maxAge: group.name.split("–")[1] })} />
      <Bars title="Birthday months" items={data.birthdays.map(group => ({ ...group, name: Number(group.name) ? months[Number(group.name) - 1] : "Unknown", code: group.name }))} onClick={group => onFilter({ month: group.code === "0" ? "" : group.code || "", missingBirthday: group.code === "0" ? "true" : "", birthday: "", day: "" })} />
      <Bars title="Location coverage" items={data.coverage} onClick={group => onFilter({ locationStatus: group.name })} />
      <Bars title="Source membership · sources can overlap" items={data.sources} onClick={group => onFilter({ source: group.name })} />
      <Bars title="Top hometowns" items={data.hometowns} onClick={group => onFilter({ hometown: group.name, district: group.code || "" })} />
      <Bars title="Persisted activity over time" items={data.activity} onClick={group => { const [year, month] = group.name.split("-").map(Number); const last = new Date(year, month, 0).getDate(); onFilter({ activity: group.type || "ANY", activityFrom: `${group.name}-01`, activityTo: `${group.name}-${last}` }); }} />
    </div>
    <AdminDialog open={Boolean(preview)} onClose={() => setPreview(null)} titleId="directory-map-preview-title" className="directory-map-preview">
      {preview ? <>
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-500">Area preview</p><h3 id="directory-map-preview-title" className="mt-1 text-xl font-semibold text-slate-800">{preview.region.name} {preview.level === "province" ? "Province" : "District"}</h3></div><button type="button" className="admin-icon-button" aria-label="Close area preview" onClick={() => setPreview(null)}>×</button></div>
        <p className="mt-3 text-sm text-slate-600"><strong className="text-xl text-blue-700">{count(previewCount)}</strong> matching records</p>
        <button type="button" onClick={() => choose(preview.region.code, preview.level)} aria-label={`View ${count(previewCount)} records in ${preview.region.name}`} className="mt-4 block w-full rounded-2xl border border-blue-100 bg-sky-50 p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <svg viewBox={regionPreviewViewBox(preview.region)} className="mx-auto block w-full" style={{ height: "min(40dvh, 320px)" }} aria-hidden="true" data-directory-map-preview>
            <path d={preview.region.path} fill="#60a5fa" fillRule="evenodd" stroke="white" strokeWidth="1" />
            <RegionCount region={preview.region} value={previewCount} enlarged />
          </svg>
        </button>
        <p className="my-4 text-sm leading-6 text-slate-600">Tap this area again to view the children and contacts recorded here.</p>
        <button type="button" className={`${primary} w-full text-sm`} onClick={() => choose(preview.region.code, preview.level)}>View children &amp; contacts</button>
      </> : null}
    </AdminDialog>
  </div>;
}
