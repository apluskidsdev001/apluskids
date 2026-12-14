"use client";

import { useState } from "react";
import { apiFetch } from "@/utils/auth";
import { button, dateLabel, Notice, useResource } from "./shared";

type Request = {requested_for:string;hometown:string;recorded_age:string;message:string;phone_one:string;phone_two:string;consent_accepted_at:string;media:{id:string;kind:string;original_name:string}[]};

export default function BirthdayRequestDetails({id}:{id:string}){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const request=useResource<Request>(open?`/api/v1/admin/birthday/requests/${id}`:null);
  async function download(media:Request["media"][number]){
    setBusy(true);setError("");
    try{
      const response=await apiFetch(`/api/v1/admin/birthday/media/${media.id}`,{cache:"no-store"});
      if(!response.ok)throw new Error("The image could not be loaded. Check your administrator session.");
      const url=URL.createObjectURL(await response.blob()),link=document.createElement("a");
      link.href=url;link.download=media.original_name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch(e){setError(e instanceof Error?e.message:"Download failed.");}finally{setBusy(false);}
  }
  return <div className="mt-3"><button className={button} onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{open?"Hide birthday request":"View birthday request and images"}</button>{open?<div className="mt-3 space-y-3">{request.error||error?<Notice error>{request.error||error}</Notice>:null}{request.loading?<Notice>Loading birthday request…</Notice>:request.data?<><dl className="grid gap-2 tablet:grid-cols-2">{[["Requested date",request.data.requested_for],["Hometown",request.data.hometown],["Recorded age",request.data.recorded_age||"Unknown"],["Contact numbers",[request.data.phone_one,request.data.phone_two].filter(Boolean).join(", ")],["Consent received",dateLabel(request.data.consent_accepted_at)]].map(([label,value])=><div key={label}><dt className="text-slate-400">{label}</dt><dd className="mt-1">{value}</dd></div>)}</dl><p className="whitespace-pre-wrap">{request.data.message}</p><div className="flex flex-wrap gap-2">{request.data.media.map((media,i)=><button key={media.id} className={button} disabled={busy} onClick={()=>void download(media)}>Download {media.kind==="SLIP"?"payment slip":`photo ${i+1}`}</button>)}</div></>:null}</div>:null}</div>;
}
