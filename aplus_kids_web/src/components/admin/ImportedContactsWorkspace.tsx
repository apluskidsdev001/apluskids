"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { apiFetch } from "@/utils/auth";

type Summary = {
  records: number; contacts: number; sourceRows: number; duplicateRows: number;
  unknownBirthYears: number; needsReview: number; sheets: string[];
  imports: { source_filename: string; sheet_count: number }[];
};
type ImportedRecord = {
  public_id: string; full_name: string | null; birth_date: string | null;
  birth_month: number | null; birth_day: number | null; recorded_age: string | null;
  address: string | null; district: string | null; raw_phone: string | null;
  phone_e164: string | null; issues: string[]; source_count: number; sheets: string;
};
type Page = { records: ImportedRecord[]; total: number; page: number; size: number };

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const issueLabels: Record<string, string> = {
  UNKNOWN_BIRTH_YEAR: "Birth year unknown", MISSING_PHONE: "Phone missing",
  PHONE_NEEDS_REVIEW: "Check phone", BIRTHDAY_NEEDS_REVIEW: "Check birthday",
  CONFLICTING_BIRTH_DATES: "Conflicting birth dates", CONFLICTING_BIRTHDAY: "Conflicting birthdays",
  FULL_DATE_NEEDS_REVIEW: "Check original birth date", MISSING_NAME: "Name missing",
  MISSING_DISTRICT: "District missing", SOURCE_CELL_ERROR: "Spreadsheet cell error",
  BIRTH_MONTH_DIFFERS_FROM_SHEET: "Month differs from source sheet",
};
const inputClass = "min-h-11 rounded-xl border border-[#D9E4F1] bg-white px-3 text-xs text-[#263A58] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100";
const buttonClass = "min-h-10 rounded-xl border border-[#D7E4F2] bg-white px-4 text-xs font-semibold text-[#405675] hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40";
const numberLabel = (value: number) => value.toLocaleString("en-GB");

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || "Imported contacts could not be loaded. Please try again.");
  }
  return response.json() as Promise<T>;
}

function birthday(record: ImportedRecord) {
  if (record.birth_date) return record.birth_date;
  if (record.birth_month && record.birth_day) return `${record.birth_day} ${months[record.birth_month - 1]} · year unknown`;
  return "Needs review";
}

export default function ImportedContactsWorkspace() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [data, setData] = useState<Page | null>(null);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [sheet, setSheet] = useState("");
  const [month, setMonth] = useState(0);
  const [needsReview, setNeedsReview] = useState(false);
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summaryError, setSummaryError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiFetch("/api/v1/admin/imported-contacts/summary", { signal: controller.signal })
      .then(readJson<Summary>).then(value => { setSummary(value); setSummaryError(""); })
      .catch(reason => { if (!controller.signal.aborted) setSummaryError(reason instanceof Error ? reason.message : "Import summary could not be loaded."); });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ search: deferredSearch, sheet, month: String(month), needsReview: String(needsReview), page: String(page), size: "50" });
    apiFetch(`/api/v1/admin/imported-contacts?${params}`, { signal: controller.signal })
      .then(readJson<Page>).then(value => { if (!controller.signal.aborted) setData(value); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Imported contacts could not be loaded."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [deferredSearch, sheet, month, needsReview, page, refresh]);

  function beginLoading() { setLoading(true); setError(""); }
  const pageCount = Math.max(1, Math.ceil((data?.total || 0) / 50));
  return <div className="mt-5 space-y-4">
    <div className="rounded-[22px] border border-[#DDE7F2] bg-white p-5 tablet:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="text-lg font-semibold text-[#203653]">Imported children and contacts</h3>
          <p className="mt-2 max-w-3xl text-xs leading-5 text-[#73829A]">Unregistered records from the original workbook, stored in the main website database. Every source row is retained. Exact matching rows share a record.</p>
          <p className="mt-1 text-xs leading-5 text-[#73829A]">Birth years remain unknown unless an explicit, consistent full date was supplied. Recorded ages are shown as received.</p>
        </div>
        <button type="button" className={buttonClass} onClick={() => { beginLoading(); setRefresh(value => value + 1); }}>Refresh imports</button>
      </div>
      {summaryError ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-700">{summaryError}</p> : null}
      {summary ? <>
        <div className="mt-5 grid grid-cols-2 gap-3 laptop:grid-cols-4">
          {[[summary.records, "Imported records"], [summary.sourceRows, "Original contact rows"], [summary.duplicateRows, "Repeated rows retained"], [summary.unknownBirthYears, "Unknown birth years"]].map(([value, label]) => <div key={label} className="rounded-2xl border border-blue-100 bg-[#F7FBFF] p-4"><p className="text-xl font-semibold text-[#164B88]">{numberLabel(Number(value))}</p><p className="mt-1 text-[11px] text-[#73829A]">{label}</p></div>)}
        </div>
        <p className="mt-4 text-[11px] text-[#73829A]">{summary.imports.map(item => `${item.source_filename} (${item.sheet_count} sheets)`).join(" · ") || "No workbooks have been imported."}</p>
      </> : null}
    </div>
    <div className="overflow-hidden rounded-[22px] border border-[#DDE7F2] bg-white">
      <div className="flex flex-wrap gap-3 border-b border-[#E8EEF5] p-4">
        <input aria-label="Search imported records" maxLength={150} value={search} onChange={event => { beginLoading(); setSearch(event.target.value); setPage(0); }} placeholder="Search name, phone or district" className={`${inputClass} min-w-52 flex-1`} />
        <select aria-label="Source sheet" className={inputClass} value={sheet} onChange={event => { beginLoading(); setSheet(event.target.value); setPage(0); }}><option value="">All source sheets</option>{summary?.sheets.map(value => <option key={value} value={value}>{value.trim()}</option>)}</select>
        <select aria-label="Birthday month" className={inputClass} value={month} onChange={event => { beginLoading(); setMonth(Number(event.target.value)); setPage(0); }}><option value={0}>All birthday months</option>{months.map((value, index) => <option key={value} value={index + 1}>{value}</option>)}</select>
        <label className="flex items-center gap-2 text-xs text-[#405675]"><input type="checkbox" checked={needsReview} onChange={event => { beginLoading(); setNeedsReview(event.target.checked); setPage(0); }} />Needs review</label>
      </div>
      {error ? <p role="alert" className="m-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p> : null}
      <div className="overflow-x-auto" aria-busy={loading}>
        <table data-admin-mobile-cards role="table" className="w-full min-w-[1020px] text-left text-xs">
          <thead className="bg-[#F7FAFE] text-[11px] text-[#607391]"><tr>{["Child / name", "Birthday", "Recorded age", "Contact number", "Address / district", "Source / review"].map(label => <th key={label} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead>
          <tbody className={`divide-y divide-[#EDF2F7] ${loading ? "opacity-50" : ""}`}>
            {!error && data?.records.map(record => <tr key={record.public_id} className="align-top hover:bg-[#FAFCFF]">
              <td data-label="Child / name" className="max-w-52 px-4 py-4 font-semibold text-[#263D5B]">{record.full_name || "Name missing"}<span className="mt-2 block text-[10px] font-medium text-amber-700">Unregistered</span></td>
              <td data-label="Birthday" className="max-w-44 px-4 py-4 text-[#405675]">{birthday(record)}</td>
              <td data-label="Recorded age" className="max-w-28 break-words px-4 py-4 text-[#405675]">{record.recorded_age || "Unknown"}</td>
              <td data-label="Contact number" className="max-w-48 break-words px-4 py-4 text-[#405675]">{record.phone_e164 || record.raw_phone || "Phone missing"}</td>
              <td data-label="Address / district" className="max-w-64 break-words px-4 py-4 text-[#405675]">{record.address || "Address missing"}<span className="mt-2 block text-[10px] text-[#8291A6]">{record.district || "District missing"}</span></td>
              <td data-label="Source / review" className="max-w-60 px-4 py-4"><p className="text-[10px] text-[#73829A]">{record.sheets.trim()} · {numberLabel(record.source_count)} source {record.source_count === 1 ? "row" : "rows"}</p><div className="mt-2 flex flex-wrap gap-1">{record.issues.map(issue => <span key={issue} className="rounded-md bg-amber-50 px-2 py-1 text-[9px] text-amber-800">{issueLabels[issue] || "Check original record"}</span>)}</div></td>
            </tr>)}
          </tbody>
        </table>
        {!loading && !error && data?.records.length === 0 ? <p className="p-8 text-center text-sm text-[#73829A]">No imported records match these filters.</p> : null}
        {loading && !data ? <p role="status" className="p-8 text-center text-sm text-[#73829A]">Loading imported records…</p> : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EEF5] p-4">
        <p role="status" className="text-xs text-[#73829A]">{data ? `${numberLabel(data.total)} matching records · Page ${page + 1} of ${numberLabel(pageCount)}` : "Preparing records…"}</p>
        <div className="flex gap-2"><button type="button" disabled={loading || page === 0} onClick={() => { beginLoading(); setPage(value => value - 1); }} className={buttonClass}>Previous</button><button type="button" disabled={loading || !data || page + 1 >= pageCount} onClick={() => { beginLoading(); setPage(value => value + 1); }} className={buttonClass}>Next</button></div>
      </div>
    </div>
  </div>;
}
