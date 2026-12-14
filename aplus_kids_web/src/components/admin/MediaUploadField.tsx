"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { apiFetch, resolveApiBaseUrl } from "@/utils/auth";
import { safeMediaUrl } from "@/utils/safeUrl";

export default function MediaUploadField({ label, value, onChange, kind = "video" }: { label: string; value: string; onChange: (url: string) => void; kind?: "image" | "video" }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [filename, setFilename] = useState("");
  const rawSource = value.startsWith("/api/") ? `${resolveApiBaseUrl()}${value}` : value;
  const source = safeMediaUrl(rawSource);
  const direct = /\.(mp4|webm)(?:$|[?#])/i.test(source);
  async function upload(file: File) {
    setError("");
    if (file.size > (kind === "image" ? 20 : 150) * 1024 * 1024) { setError(`Choose a file smaller than ${kind === "image" ? 20 : 150} MB.`); return; }
    setUploading(true);
    try {
      const form = new FormData(); form.append("file", file);
      const response = await apiFetch("/api/v1/admin/site-media", { method: "POST", body: form });
      const body = await response.json().catch(() => null) as { url?: string; message?: string } | null;
      if (!response.ok || !body?.url) {
        if (response.status === 413) throw new Error("The selected file exceeds the server upload size limit.");
        throw new Error(body?.message || "Upload failed. Try again.");
      }
      onChange(body.url); setFilename(file.name);
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed. Try again."); }
    finally { setUploading(false); }
  }
  return <div className="rounded-xl border border-[#D8E2EC] bg-[#F8FBFF] p-3 text-xs font-medium text-[#59687E]">
    <p>{label}</p>
    {source && kind === "image" && <img src={source} alt={`${label} preview`} className="mt-2 h-28 w-full rounded-lg bg-white object-contain" />}
    {source && kind === "video" && direct && <video key={source} src={source} controls preload="metadata" className="mt-2 max-h-40 w-full rounded-lg bg-black" />}
    <p className="mt-2 break-all text-[11px] text-slate-500">{filename || (value ? "Current file: " + value : "No file uploaded yet")}</p>
    {source && <a href={source} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-blue-600 underline">Open current media</a>}
    <label className="mt-3 block"><span className="mb-2 block font-semibold">{uploading ? "Uploading..." : value ? "Upload replacement" : "Choose file to upload"}</span><input type="file" aria-label={`Upload ${label}`} accept={kind === "image" ? "image/jpeg,image/png,image/webp,image/gif" : "video/mp4,video/webm"} disabled={uploading} onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} className="w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-blue-100 file:px-3 file:py-2 file:text-blue-700 disabled:opacity-50" /></label>
    <p className="mt-2 text-[11px]">{kind === "image" ? "JPG, PNG, WebP or GIF. Up to 20 MB." : "MP4 or WebM. Up to 150 MB."} Upload, then save and publish your changes.</p>
    {error && <p role="alert" className="mt-2 text-red-600">{error} Your current file is retained.</p>}
  </div>;
}
