"use client";

import { useState } from "react";

type Notify = (message: string) => void;
type Tab = "setup" | "templates" | "campaigns" | "delivery" | "controls";
type TemplateStatus = "APPROVED" | "PENDING" | "PAUSED";
type ConsentStatus = "OPTED_IN" | "OPTED_OUT" | "UNKNOWN";

type Template = {
  id: string;
  name: string;
  language: string;
  category: string;
  body: string;
  status: TemplateStatus;
  enabled: boolean;
};

type Recipient = {
  id: string;
  name: string;
  phone: string;
  consent: ConsentStatus;
};

type AuditEvent = {
  id: number;
  action: string;
  detail: string;
  when: string;
};

const tabs: Array<{ id: Tab; label: string; detail: string }> = [
  { id: "setup", label: "Connection setup", detail: "Account, webhooks and limits" },
  { id: "templates", label: "Templates", detail: "Approved message library" },
  { id: "campaigns", label: "Campaign composer", detail: "Audience and review" },
  { id: "delivery", label: "Delivery", detail: "Status and recovery" },
  { id: "controls", label: "Consent & audit", detail: "Preferences and history" },
];

const initialTemplates: Template[] = [
  { id: "submission", name: "kids_champ_submission_received", language: "English", category: "UTILITY", body: "Hello {{1}}, we received the Kids Champ submission for {{2}}.", status: "APPROVED", enabled: true },
  { id: "telecast", name: "kids_champ_telecast_update", language: "English", category: "UTILITY", body: "Hello {{1}}, {{2}} is scheduled for the Kids Champ telecast on {{3}}.", status: "APPROVED", enabled: true },
  { id: "review", name: "kids_champ_review_update", language: "Sinhala", category: "UTILITY", body: "Hello {{1}}, there is an update for {{2}}.", status: "PENDING", enabled: false },
];

const initialRecipients: Recipient[] = [
  { id: "guardian-1", name: "Demo guardian - Nethmi", phone: "+94770000001", consent: "OPTED_IN" },
  { id: "guardian-2", name: "Demo guardian - Kavindu", phone: "+94770000002", consent: "OPTED_IN" },
  { id: "guardian-3", name: "Demo guardian - Malsha", phone: "+94770000003", consent: "OPTED_OUT" },
  { id: "guardian-4", name: "Demo guardian - Tharindu", phone: "+94770000004", consent: "UNKNOWN" },
];

const inputClass = "mt-1 min-h-11 w-full rounded-xl border border-[#D9E4F1] bg-white px-3 text-[12px] text-[#263A58] outline-none transition focus:border-[#2188F4] focus:ring-4 focus:ring-blue-100";
const cardClass = "rounded-[22px] border border-[#DDE7F2] bg-white p-5 shadow-[0_10px_30px_rgba(31,83,139,.06)] tablet:p-6";
const primaryButton = "min-h-10 rounded-xl bg-gradient-to-r from-[#087DF3] to-[#2A98F7] px-4 text-[11px] font-bold text-white shadow-[0_8px_18px_rgba(26,128,239,.22)] transition hover:brightness-105";
const secondaryButton = "min-h-10 rounded-xl border border-[#D7E4F2] bg-white px-4 text-[11px] font-semibold text-[#405675] transition hover:border-blue-300 hover:bg-blue-50";

function StatusPill({ value }: { value: string }) {
  const styles: Record<string, string> = {
    APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
    OPTED_IN: "border-emerald-200 bg-emerald-50 text-emerald-700",
    DELIVERED: "border-emerald-200 bg-emerald-50 text-emerald-700",
    READ: "border-emerald-200 bg-emerald-50 text-emerald-700",
    FAILED: "border-red-200 bg-red-50 text-red-700",
    PENDING: "border-amber-200 bg-amber-50 text-amber-800",
    PAUSED: "border-violet-200 bg-violet-50 text-violet-700",
    QUEUED: "border-blue-200 bg-blue-50 text-blue-700",
    OPTED_OUT: "border-red-200 bg-red-50 text-red-700",
    UNKNOWN: "border-slate-200 bg-slate-50 text-slate-600",
  };
  return <span className={`inline-flex rounded-full border px-2 py-1 text-[9px] font-bold tracking-wide ${styles[value] ?? styles.UNKNOWN}`}>{value.replaceAll("_", " ")}</span>;
}

function SectionTitle({ eyebrow, title, detail }: { eyebrow: string; title: string; detail: string }) {
  return <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#1883F3]">{eyebrow}</p><h2 className="mt-1 text-xl font-semibold tracking-[-.02em] text-[#203653]">{title}</h2><p className="mt-2 max-w-2xl text-[12px] leading-5 text-[#75849A]">{detail}</p></div>;
}

export default function MessagingCenterWorkspace({ notify }: { notify: Notify }) {
  const [tab, setTab] = useState<Tab>("setup");
  const [templates, setTemplates] = useState<Template[]>(initialTemplates);
  const [recipients, setRecipients] = useState<Recipient[]>(initialRecipients);
  const [selectedTemplateId, setSelectedTemplateId] = useState("submission");
  const [selectedRecipients, setSelectedRecipients] = useState<Set<string>>(new Set());
  const [connectionChecked, setConnectionChecked] = useState(false);
  const [campaignReviewed, setCampaignReviewed] = useState(false);
  const [sendingPaused, setSendingPaused] = useState(true);
  const [audit, setAudit] = useState<AuditEvent[]>([
    { id: 1, action: "Preview workspace created", detail: "No WhatsApp account or message data has been changed.", when: "Just now" },
    { id: 2, action: "Production gate active", detail: "Sending remains paused until the backend integration is complete.", when: "Just now" },
  ]);
  const [settings, setSettings] = useState({
    graphApiVersion: "v25.0",
    phoneNumberId: "",
    businessAccountId: "",
    apiDomain: "api.apluskids.lk",
    messagesPerMinute: "10",
    campaignLimit: "250",
  });
  const [newTemplate, setNewTemplate] = useState({ name: "", language: "English", category: "UTILITY", body: "" });

  const selectedTemplate = templates.find((template) => template.id === selectedTemplateId) ?? null;
  const selectedCount = selectedRecipients.size;
  const preview = selectedTemplate?.body
    .replaceAll("{{1}}", "Guardian name")
    .replaceAll("{{2}}", "Child name")
    .replaceAll("{{3}}", "Telecast date") ?? "Choose an approved template to preview it.";

  function record(action: string, detail: string) {
    setAudit((current) => [{ id: Date.now(), action, detail, when: "Preview session" }, ...current].slice(0, 8));
  }

  function saveDraft() {
    record("Connection draft saved", "The values are stored only in this browser preview and were not sent to Meta or the backend.");
    notify("Preview saved. Production activation will be available after backend integration.");
  }

  function checkConnection() {
    setConnectionChecked(true);
    record("Connection check simulated", "The real Meta connection test requires the protected backend endpoint.");
    notify("Preview check complete. No request was sent to Meta.");
  }

  function toggleTemplate(id: string) {
    const template = templates.find((item) => item.id === id);
    setTemplates((current) => current.map((item) => item.id === id ? { ...item, enabled: !item.enabled } : item));
    record("Template availability changed", `${template?.name ?? "Template"} was changed only in preview mode.`);
  }

  function addTemplateDraft() {
    if (!newTemplate.name.trim() || !newTemplate.body.trim()) {
      notify("Add a template name and message body first.");
      return;
    }
    const id = `draft-${Date.now()}`;
    setTemplates((current) => [...current, { id, name: newTemplate.name.trim(), language: newTemplate.language, category: newTemplate.category, body: newTemplate.body.trim(), status: "PENDING", enabled: false }]);
    setSelectedTemplateId(id);
    setNewTemplate({ name: "", language: "English", category: "UTILITY", body: "" });
    record("Template draft added", "A pending preview template was created. Meta submission will be added with the backend.");
    notify("Preview template added. It has not been submitted to Meta.");
  }

  function toggleRecipient(id: string) {
    setSelectedRecipients((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function reviewCampaign() {
    if (!selectedTemplate || selectedTemplate.status !== "APPROVED" || !selectedTemplate.enabled) {
      notify("Choose an enabled, approved template before reviewing a campaign.");
      return;
    }
    if (!selectedCount) {
      notify("Select at least one consented demo recipient.");
      return;
    }
    setCampaignReviewed(true);
    record("Campaign reviewed", `${selectedCount} consented preview recipient${selectedCount === 1 ? "" : "s"} selected with ${selectedTemplate.name}.`);
    notify("Preview campaign is ready for backend queue integration.");
  }

  function updateConsent(id: string, consent: ConsentStatus) {
    setRecipients((current) => current.map((recipient) => recipient.id === id ? { ...recipient, consent } : recipient));
    setSelectedRecipients((current) => {
      const next = new Set(current);
      if (consent !== "OPTED_IN") next.delete(id);
      return next;
    });
    record("Consent preference changed", "The preference update is visible only in this frontend preview.");
    notify("Preview preference updated. Backend audit logging will be connected next.");
  }

  return <section className="mt-6">
    <div className="mb-5 flex flex-col gap-3 rounded-[18px] border border-blue-200 bg-blue-50/70 px-4 py-3 text-[11px] text-blue-900 tablet:flex-row tablet:items-center tablet:justify-between">
      <div><strong className="font-bold">Frontend preview mode</strong><span className="ml-1 text-blue-800">Settings, templates, preferences and campaigns are local previews only. Nothing is sent to Meta or saved by the backend.</span></div>
      <span className="w-fit rounded-full border border-blue-200 bg-white px-3 py-1 font-bold text-blue-700">Safe to review</span>
    </div>

    <nav data-admin-tabs className="overflow-x-auto rounded-[24px] border border-[#E2EAF4] bg-white p-2 shadow-[0_12px_30px_rgba(30,72,123,.12)] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Messaging Center sections">
      <div className="flex min-w-max gap-1" role="tablist">
        {tabs.map((item) => {
          const active = tab === item.id;
          return <button key={item.id} type="button" role="tab" aria-selected={active} onClick={() => setTab(item.id)} className={`min-w-[190px] rounded-[16px] px-4 py-3 text-left transition tablet:min-w-[215px] ${active ? "bg-gradient-to-br from-[#299CFF] to-[#0869ED] text-white shadow-[0_8px_18px_rgba(13,118,239,.24)]" : "text-[#5D6E8C] hover:bg-[#F4F9FF] hover:text-[#0877EF]"}`}><span className="block text-[12px] font-bold">{item.label}</span><span className={`mt-1 block text-[9px] ${active ? "text-white/75" : "text-[#8795A8]"}`}>{item.detail}</span></button>;
        })}
      </div>
    </nav>

    {tab === "setup" ? <div className="mt-5 grid gap-5 desktop:grid-cols-[minmax(0,1.15fr)_minmax(330px,.85fr)]">
      <section className={cardClass}>
        <SectionTitle eyebrow="Super Admin configuration" title="WhatsApp connection" detail="These are the future production controls. Secret values are deliberately not stored by this preview." />
        <div className="mt-6 grid gap-4 tablet:grid-cols-2">
          <label className="text-[11px] font-bold text-[#536781]">Graph API version<select value={settings.graphApiVersion} onChange={(event) => setSettings({ ...settings, graphApiVersion: event.target.value })} className={inputClass}><option>v25.0</option><option>v24.0</option></select></label>
          <label className="text-[11px] font-bold text-[#536781]">Phone Number ID<input value={settings.phoneNumberId} onChange={(event) => setSettings({ ...settings, phoneNumberId: event.target.value })} placeholder="Enter when production is ready" className={inputClass} /></label>
          <label className="text-[11px] font-bold text-[#536781]">WhatsApp Business Account ID<input value={settings.businessAccountId} onChange={(event) => setSettings({ ...settings, businessAccountId: event.target.value })} placeholder="Enter when production is ready" className={inputClass} /></label>
          <label className="text-[11px] font-bold text-[#536781]">Permanent system-user token<input type="password" placeholder="Stored only by the protected backend" className={inputClass} /></label>
        </div>
        <div className="mt-5 rounded-xl border border-[#E4EBF4] bg-[#F8FBFF] p-4"><p className="text-[10px] font-bold uppercase tracking-wide text-[#536781]">Credential protection</p><p className="mt-1 text-[11px] leading-5 text-[#718096]">Only Super Admins will be able to replace tokens or secrets. The final system will encrypt them server-side, mask them in the UI, and record every activation without exposing the secret.</p></div>
        <div className="mt-5 flex flex-wrap gap-2"><button type="button" onClick={saveDraft} className={primaryButton}>Save preview draft</button><button type="button" onClick={checkConnection} className={secondaryButton}>Run preview connection check</button></div>
      </section>
      <div className="grid gap-5">
        <section className={cardClass}><SectionTitle eyebrow="Webhook health" title="Delivery callbacks" detail="Meta will call this address for status updates and inbound messages." /><label className="mt-5 block text-[11px] font-bold text-[#536781]">API domain<input value={settings.apiDomain} onChange={(event) => setSettings({ ...settings, apiDomain: event.target.value })} className={inputClass} /></label><div className="mt-3 rounded-xl bg-[#F5F8FB] p-3 font-mono text-[10px] leading-5 text-[#40516B]">https://{settings.apiDomain || "api.apluskids.lk"}/api/v1/webhooks/whatsapp</div><div className={`mt-4 rounded-xl border p-3 text-[11px] ${connectionChecked ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-200 bg-slate-50 text-slate-600"}`}><strong>{connectionChecked ? "Awaiting backend verification" : "Not checked yet"}</strong><p className="mt-1">Production verification, signature validation and WABA subscription will appear here.</p></div></section>
        <section className={cardClass}><SectionTitle eyebrow="Delivery safeguards" title="Safe sending limits" detail="These controls will be enforced by the delivery worker, not only the UI." /><div className="mt-5 grid grid-cols-2 gap-3"><label className="text-[10px] font-bold text-[#536781]">Messages/min<input inputMode="numeric" value={settings.messagesPerMinute} onChange={(event) => setSettings({ ...settings, messagesPerMinute: event.target.value })} className={inputClass} /></label><label className="text-[10px] font-bold text-[#536781]">Campaign limit<input inputMode="numeric" value={settings.campaignLimit} onChange={(event) => setSettings({ ...settings, campaignLimit: event.target.value })} className={inputClass} /></label></div></section>
      </div>
    </div> : null}

    {tab === "templates" ? <div className="mt-5 grid gap-5 desktop:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]">
      <section className={cardClass}><SectionTitle eyebrow="Meta template library" title="Templates ready for campaigns" detail="The final Sync from Meta action will populate this list and keep approval statuses current." /><div className="mt-5 space-y-3">{templates.map((template) => <article key={template.id} className={`rounded-[15px] border p-4 ${selectedTemplateId === template.id ? "border-blue-300 bg-blue-50/60" : "border-[#E2EAF4]"}`}><div className="flex flex-wrap items-start justify-between gap-3"><button type="button" onClick={() => setSelectedTemplateId(template.id)} className="text-left"><strong className="text-[12px] text-[#263852]">{template.name}</strong><p className="mt-1 text-[10px] text-[#718096]">{template.language} · {template.category}</p></button><div className="flex items-center gap-2"><StatusPill value={template.status} /><button type="button" onClick={() => toggleTemplate(template.id)} disabled={template.status !== "APPROVED"} className={`rounded-full px-3 py-1 text-[9px] font-bold ${template.enabled ? "bg-emerald-600 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>{template.enabled ? "Enabled" : "Disabled"}</button></div></div></article>)}</div></section>
      <div className="grid gap-5"><section className={cardClass}>{selectedTemplate ? <><SectionTitle eyebrow="Template preview" title={selectedTemplate.name} detail={`${selectedTemplate.language} · ${selectedTemplate.category}`} /><div className="mt-5 rounded-xl bg-[#F5F8FB] p-4 text-[12px] leading-6 text-[#40516B]">{selectedTemplate.body}</div><p className="mt-3 text-[10px] text-[#718096]">Variables are completed per recipient by the future backend campaign service.</p></> : <p className="text-sm text-[#718096]">Select a template to preview it.</p>}</section><section className={cardClass}><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#1883F3]">New template</p><h3 className="mt-1 text-lg font-semibold text-[#203653]">Create a preview draft</h3><div className="mt-4 grid gap-3"><input value={newTemplate.name} onChange={(event) => setNewTemplate({ ...newTemplate, name: event.target.value })} placeholder="template_name" className={inputClass} /><div className="grid grid-cols-2 gap-3"><select value={newTemplate.language} onChange={(event) => setNewTemplate({ ...newTemplate, language: event.target.value })} className={inputClass}><option>English</option><option>Sinhala</option><option>Tamil</option></select><select value={newTemplate.category} onChange={(event) => setNewTemplate({ ...newTemplate, category: event.target.value })} className={inputClass}><option>UTILITY</option><option>MARKETING</option><option>AUTHENTICATION</option></select></div><textarea value={newTemplate.body} onChange={(event) => setNewTemplate({ ...newTemplate, body: event.target.value })} placeholder="Message body, for example: Hello {{1}}" className="min-h-24 rounded-xl border border-[#D9E4F1] p-3 text-[12px] outline-none focus:border-[#2188F4] focus:ring-4 focus:ring-blue-100" /></div><button type="button" onClick={addTemplateDraft} className={`${primaryButton} mt-4 w-full`}>Add preview template</button></section></div>
    </div> : null}

    {tab === "campaigns" ? <div className="mt-5 grid gap-5 desktop:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]">
      <section className={cardClass}><SectionTitle eyebrow="Consented audience" title="Choose recipients" detail="Only opted-in recipients will become selectable when live data is connected." /><div className="mt-5 overflow-x-auto rounded-xl border border-[#E2E8F0]"><table className="w-full min-w-[590px] text-left text-[11px]"><thead className="bg-[#F7FAFD] text-[9px] uppercase tracking-wide text-[#718096]"><tr><th className="p-3"></th><th className="p-3">Recipient</th><th className="p-3">Phone</th><th className="p-3">Consent</th></tr></thead><tbody>{recipients.map((recipient) => { const selectable = recipient.consent === "OPTED_IN"; return <tr key={recipient.id} className="border-t border-[#EDF1F5]"><td className="p-3"><input type="checkbox" checked={selectedRecipients.has(recipient.id)} disabled={!selectable} onChange={() => toggleRecipient(recipient.id)} className="size-4 accent-blue-600 disabled:opacity-30" aria-label={`Select ${recipient.name}`} /></td><td className="p-3 font-semibold text-[#263852]">{recipient.name}</td><td className="p-3 text-[#526178]">{recipient.phone}</td><td className="p-3"><StatusPill value={recipient.consent} /></td></tr>; })}</tbody></table></div><p className="mt-3 text-[10px] text-[#8190A4]">Demo contacts are shown only to demonstrate the experience. No actual guardian data is loaded on this frontend-first page.</p></section>
      <aside className={cardClass}><SectionTitle eyebrow="Campaign review" title="Prepare an approved message" detail="Review is safe here; queueing is intentionally unavailable until the backend contract is implemented." /><label className="mt-5 block text-[11px] font-bold text-[#536781]">Approved template<select value={selectedTemplateId} onChange={(event) => { setSelectedTemplateId(event.target.value); setCampaignReviewed(false); }} className={inputClass}>{templates.filter((template) => template.status === "APPROVED" && template.enabled).map((template) => <option key={template.id} value={template.id}>{template.name} · {template.language}</option>)}</select></label><div className="mt-4 rounded-xl bg-[#F5F8FB] p-4"><p className="text-[9px] font-bold uppercase tracking-wide text-blue-600">Personalized preview</p><p className="mt-2 whitespace-pre-wrap text-[11px] leading-5 text-[#40516B]">{preview}</p></div><div className="mt-4 flex items-center justify-between rounded-xl border border-[#E2EAF4] p-3 text-[11px]"><span className="font-semibold text-[#405675]">Selected consented recipients</span><strong className="text-blue-700">{selectedCount}</strong></div><button type="button" onClick={reviewCampaign} className={`${primaryButton} mt-4 w-full`}>Review preview campaign</button>{campaignReviewed ? <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[10px] leading-4 text-emerald-800"><strong>Ready for backend queue integration.</strong><p className="mt-1">A production confirmation will show the exact template, recipient count, and sending limit before any message is queued.</p></div> : null}</aside>
    </div> : null}

    {tab === "delivery" ? <div className="mt-5 grid gap-5 desktop:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]"><section className={cardClass}><SectionTitle eyebrow="Campaign operations" title="Delivery monitoring" detail="These cards preview the live campaign health and recipient timeline interface." /><div className="mt-5 grid grid-cols-2 gap-3 tablet:grid-cols-4">{[["Queued", "12", "QUEUED"], ["Delivered", "48", "DELIVERED"], ["Failed", "2", "FAILED"], ["Read", "31", "READ"]].map(([label, value, status]) => <div key={label} className="rounded-xl border border-[#E3EAF2] bg-[#FBFDFF] p-4"><strong className="text-2xl text-[#203653]">{value}</strong><span className="mt-1 block text-[9px] font-bold uppercase tracking-wide text-[#718096]">{label}</span><div className="mt-2"><StatusPill value={status} /></div></div>)}</div><div className="mt-5 overflow-x-auto rounded-xl border border-[#E2E8F0]"><table className="w-full min-w-[620px] text-left text-[11px]"><thead className="bg-[#F7FAFD] text-[9px] uppercase tracking-wide text-[#718096]"><tr><th className="p-3">Campaign</th><th className="p-3">Template</th><th className="p-3">Progress</th><th className="p-3">Status</th></tr></thead><tbody><tr className="border-t border-[#EDF1F5]"><td className="p-3 font-semibold text-[#263852]">Telecast update - preview</td><td className="p-3">kids_champ_telecast_update</td><td className="p-3">48 / 62 processed</td><td className="p-3"><StatusPill value="QUEUED" /></td></tr><tr className="border-t border-[#EDF1F5]"><td className="p-3 font-semibold text-[#263852]">Submission confirmation - preview</td><td className="p-3">kids_champ_submission_received</td><td className="p-3">48 / 48 processed</td><td className="p-3"><StatusPill value="DELIVERED" /></td></tr></tbody></table></div></section><aside className={cardClass}><SectionTitle eyebrow="Emergency control" title="Outbound sending" detail="The backend will enforce this switch before any delivery worker sends a message." /><div className={`mt-5 rounded-xl border p-4 ${sendingPaused ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}><p className={`text-sm font-bold ${sendingPaused ? "text-amber-900" : "text-emerald-900"}`}>{sendingPaused ? "Sending paused" : "Sending enabled in preview"}</p><p className={`mt-1 text-[11px] leading-5 ${sendingPaused ? "text-amber-800" : "text-emerald-800"}`}>{sendingPaused ? "Production remains safely paused until all Meta and backend checks pass." : "This preview reflects the proposed active state only."}</p></div><button type="button" onClick={() => { setSendingPaused((value) => !value); record("Sending control changed", "Preview-only emergency sending state changed."); notify("Preview delivery control updated."); }} className={`${sendingPaused ? primaryButton : secondaryButton} mt-4 w-full`}>{sendingPaused ? "Preview enabling sending" : "Preview pausing sending"}</button><p className="mt-4 text-[10px] leading-4 text-[#718096]">Retry, ignore, and recovery controls will become active only after the backend can classify permanent versus temporary failures.</p></aside></div> : null}

    {tab === "controls" ? <div className="mt-5 grid gap-5 desktop:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]"><section className={cardClass}><SectionTitle eyebrow="Recipient protection" title="Consent management" detail="Opt-outs always override older submission consent. Inbound STOP and unsubscribe keywords will use the same preference record." /><div className="mt-5 space-y-3">{recipients.map((recipient) => <article key={recipient.id} className="flex flex-col gap-3 rounded-xl border border-[#E2EAF4] p-4 tablet:flex-row tablet:items-center tablet:justify-between"><div><strong className="text-[12px] text-[#263852]">{recipient.name}</strong><p className="mt-1 text-[10px] text-[#718096]">{recipient.phone}</p></div><div className="flex items-center gap-3"><StatusPill value={recipient.consent} /><select value={recipient.consent} onChange={(event) => updateConsent(recipient.id, event.target.value as ConsentStatus)} className="h-9 rounded-lg border border-[#D8E2EC] bg-white px-2 text-[10px] font-semibold text-[#405675]"><option value="OPTED_IN">Opted in</option><option value="OPTED_OUT">Opted out</option><option value="UNKNOWN">Not provided</option></select></div></article>)}</div></section><aside className={cardClass}><SectionTitle eyebrow="Administrator history" title="Audit trail" detail="The production service will retain a server-side history for credentials, templates, campaigns and consent changes." /><div className="mt-5 space-y-3">{audit.map((event) => <article key={event.id} className="border-l-2 border-blue-300 pl-3"><p className="text-[11px] font-bold text-[#263852]">{event.action}</p><p className="mt-1 text-[10px] leading-4 text-[#718096]">{event.detail}</p><p className="mt-1 text-[9px] font-semibold text-[#9AA8B9]">{event.when}</p></article>)}</div></aside></div> : null}
  </section>;
}
