"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "@/utils/auth";

export const base = "/api/v1/admin/directory";
export const field = "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100";
export const buttonBase = "min-h-10 rounded-xl border px-4 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40";
export const button = `${buttonBase} border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50`;
export const dangerButton = `${buttonBase} border-red-200 bg-white text-red-700 hover:border-red-300 hover:bg-red-50`;
export const primary = "min-h-10 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40";
export const panel = "rounded-[22px] border border-[#DDE7F2] bg-white p-5 tablet:p-6";
export const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export const count = (v: number = 0) => v.toLocaleString("en-GB");
export const dateLabel = (v?: string | null) => v ? new Date(v).toLocaleString("en-GB", {timeZone:"Asia/Colombo",dateStyle:"medium",timeStyle:"short"}) : "None";
export type Filters = Record<string,string>;
export type Method = {kind:"PHONE"|"EMAIL";value:string;verified?:boolean;original?:string};
export type Area = {code:string;name:string;province_code?:string};
export type Person = {
  id:string;full_name:string;birth_date:string|null;birth_month:number|null;birth_day:number|null;recorded_age:string|null;
  current_age:number|null;address:string|null;country_code:string|null;province_code:string|null;district_code:string|null;
  province:string|null;district:string|null;place_id:string|null;hometown:string|null;original_district:string|null;
  location_status:string;state:string;version:number;methods:Method[];sources:string[];activity_count:number;last_activity:string|null;
};
export type Source = {source_type:string;source_id:string;account_type:string|null;account_id:string|null;original:Record<string,unknown>};
export type Snapshot = {profile:Person;methods:Method[];sources:Source[];proposal?:Person};
export type Detail = Person & {
  sourceDetails:Source[];history:{id:number;actor:string;action:string;reason:string;created_at:string;before_data:Snapshot;after_data:Snapshot}[];
  activities:{event_id:string;activity_type:string;occurred_at:string;status:string;reference:string}[];
  sourceRows:{total:number;page:number;rows:{sheet_name:string;row_number:number;raw_cells:unknown}[]};
  locationSuggestions:{code:string;name:string;province_code:string;reason:string}[];
};
export type Metadata = {actor:{id:string;name:string;superAdmin:boolean;canApprove:boolean};provinces:Area[];districts:Area[];countries:{code:string}[];sheets:{name:string}[];import:{source_rows:number;repeated_rows:number};savedViews:{id:string;name:string;filters:Filters}[]};
export type Approval = {id:string;action:string;requester_id:string;approver_id:string|null;requester:string;approver:string|null;status:string;reason:string;decision_reason:string|null;total:number;processed:number;result:string|null;created_at:string;expires_at:string;payload:Record<string,unknown>;targets:{person_id:string;version:number;current_version:number;current_name:string;outcome:string;snapshot:Snapshot}[];merges:{id:string;undone_at:string|null}[];page:number};

export async function api<T>(path:string,body?:unknown,method?:string,signal?:AbortSignal,readOnly=false):Promise<T> {
  const response=await apiFetch(path.startsWith("/api/")?path:base+path,{method:method||(body===undefined?"GET":"POST"),body:body===undefined?undefined:JSON.stringify(body),signal,notifyDataUpdated:false,readOnly});
  const payload=await response.json().catch(()=>null);
  if(!response.ok)throw new Error(payload?.message||"The request could not be completed. Please try again.");
  return payload as T;
}
export function useResource<T>(path:string|null,body?:unknown,refresh=0){
  const serialized=body===undefined?undefined:JSON.stringify(body);
  const [state,setState]=useState<{data:T|null;error:string;loading:boolean}>({data:null,error:"",loading:true});
  useEffect(()=>{
    if(!path)return;
    const controller=new AbortController();
    Promise.resolve().then(()=>{if(!controller.signal.aborted)setState(current=>({...current,loading:true,error:""}));});
    api<T>(path,serialized===undefined?undefined:JSON.parse(serialized),undefined,controller.signal,true)
      .then(data=>{if(!controller.signal.aborted)setState({data,error:"",loading:false});})
      .catch(reason=>{if(!controller.signal.aborted)setState({data:null,error:reason instanceof Error?reason.message:"Unable to load records.",loading:false});});
    return ()=>controller.abort();
  },[path,serialized,refresh]);
  return state;
}
export function useDebounced<T>(value:T,delay=300){const [result,setResult]=useState(value);useEffect(()=>{const timer=setTimeout(()=>setResult(value),delay);return()=>clearTimeout(timer);},[value,delay]);return result;}
export function Label({children,title}:{children:ReactNode;title:string}){return <label className="grid gap-1.5 text-[11px] font-medium text-slate-500">{title}{children}</label>;}
export function Notice({children,error=false}:{children:ReactNode;error?:boolean}){return <p role={error?"alert":"status"} className={`rounded-xl border p-3 text-xs leading-5 ${error?"border-red-100 bg-red-50 text-red-700":"border-blue-100 bg-blue-50 text-blue-800"}`}>{children}</p>;}
export function Badge({children,tone="blue"}:{children:ReactNode;tone?:"blue"|"amber"|"green"|"slate"}){return <span className={`inline-flex rounded-md px-2 py-1 text-[10px] font-semibold ${tone==="amber"?"bg-amber-50 text-amber-800":tone==="green"?"bg-emerald-50 text-emerald-700":tone==="slate"?"bg-slate-100 text-slate-600":"bg-blue-50 text-blue-700"}`}>{children}</span>;}
export function birthday(p:Person){return p.birth_date|| (p.birth_month&&p.birth_day?`${p.birth_day} ${months[p.birth_month-1]} · year unknown`:"Birthday unknown");}
export function Modal({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
  return <dialog ref={dialog} onCancel={onClose} onClick={event=>{if(event.target===event.currentTarget)onClose();}} className={`fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-0 text-slate-700 shadow-2xl backdrop:bg-slate-950/40 ${wide?"max-w-6xl":"max-w-2xl"}`}><div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-100 bg-white px-6 py-4"><h3 className="text-lg font-semibold text-slate-800">{title}</h3><button autoFocus type="button" className={button} onClick={onClose} aria-label="Close dialog">Close</button></div><div className="p-6">{children}</div></dialog>;
}
export async function freeze(ids:string[],filters?:Filters,allMatching=false){return api<{id:string;count:number}>("/selections",{ids,filters,allMatching});}
export async function submitApproval(action:string,reason:string,payload:unknown,selectionId?:string){return api<Approval>("/approvals",{action,reason,payload,selectionId});}
