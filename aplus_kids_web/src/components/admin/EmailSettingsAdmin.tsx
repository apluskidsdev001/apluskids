"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiFetch } from "@/utils/auth";
import AdminDialog from "./AdminDialog";

type MailSettingsView = {
  source: "DATABASE" | "ENVIRONMENT";
  encryptionConfigured: boolean;
  enabled: boolean;
  host: string;
  port: number;
  username: string;
  fromAddress: string;
  starttlsEnabled: boolean;
  sslEnabled: boolean;
  hasSavedPassword: boolean;
  hasEnvironmentPassword: boolean;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  lastTestedAt: string | null;
  updatedAt: string | null;
};

type MailFormState = {
  enabled: boolean;
  host: string;
  port: number;
  username: string;
  password: string;
  clearSavedPassword: boolean;
  fromAddress: string;
  starttlsEnabled: boolean;
  sslEnabled: boolean;
};

const panelClass = "rounded-2xl border border-slate-200 bg-white p-5 tablet:p-6";
const fieldClass = "min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const buttonBase = "inline-flex min-h-10 items-center justify-center rounded-lg border px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-45";
const secondaryBtn = `${buttonBase} border-slate-200 bg-white text-slate-700 hover:bg-blue-50`;
const primaryBtn = `${buttonBase} border-blue-600 bg-blue-600 text-white hover:bg-blue-700`;
const dangerBtn = `${buttonBase} border-red-200 bg-red-50 text-red-700 hover:bg-red-100`;

const presets = [
  { id: "gmail", label: "Gmail SMTP", host: "smtp.gmail.com", port: 587, starttls: true, ssl: false },
  { id: "zoho", label: "Zoho Mail", host: "smtp.zoho.com", port: 587, starttls: true, ssl: false },
  { id: "brevo", label: "Brevo SMTP", host: "smtp-relay.brevo.com", port: 587, starttls: true, ssl: false },
  { id: "ssl465", label: "Custom SSL (465)", host: "", port: 465, starttls: false, ssl: true },
] as const;

function formatDate(value: string | null) {
  if (!value) return "Not yet";
  return new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Colombo" });
}

async function mailApi<T = unknown>(path: string, body?: unknown, method?: string): Promise<T> {
  const response = await apiFetch(`/api/v1/admin/mail-settings${path}`, {
    method: method || (body === undefined ? "GET" : "POST"),
    body: body === undefined ? undefined : JSON.stringify(body),
    notifyDataUpdated: false,
    cache: "no-store",
  });
  const parsed = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(parsed?.message || "Unable to complete this Email / SMTP action.");
  }
  return parsed as T;
}

function toFormState(view: MailSettingsView): MailFormState {
  return {
    enabled: view.enabled,
    host: view.host || "",
    port: view.port || 587,
    username: view.username || "",
    password: "",
    clearSavedPassword: false,
    fromAddress: view.fromAddress || "",
    starttlsEnabled: view.starttlsEnabled,
    sslEnabled: view.sslEnabled,
  };
}

export default function EmailSettingsAdmin() {
  const [canManage, setCanManage] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<MailSettingsView | null>(null);
  const [form, setForm] = useState<MailFormState>({
    enabled: true,
    host: "",
    port: 587,
    username: "",
    password: "",
    clearSavedPassword: false,
    fromAddress: "",
    starttlsEnabled: true,
    sslEnabled: false,
  });
  const [testRecipient, setTestRecipient] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  const load = useCallback(async () => {
    const perms = await mailApi<{ canManageMailSettings: boolean }>("/permissions");
    setError("");
    setCanManage(perms.canManageMailSettings);
    if (!perms.canManageMailSettings) {
      return;
    }
    const view = await mailApi<MailSettingsView>("");
    setSettings(view);
    setForm(toFormState(view));
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void load().catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load Email / SMTP settings.");
      });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [load]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await mailApi<MailSettingsView>(
        "",
        {
          enabled: form.enabled,
          host: form.host.trim(),
          port: Number(form.port),
          username: form.username.trim(),
          password: form.password ? form.password : null,
          clearSavedPassword: form.clearSavedPassword,
          fromAddress: form.fromAddress.trim(),
          starttlsEnabled: form.starttlsEnabled,
          sslEnabled: form.sslEnabled,
        },
        "PUT",
      );
      setSettings(updated);
      setForm(toFormState(updated));
      setNotice("Email / SMTP settings saved. New verification and security emails now use this configuration immediately.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save Email / SMTP settings.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await mailApi<{ ok: boolean; status: string; message: string; testedAt: string }>(
        "/test",
        {
          recipient: testRecipient.trim(),
          host: form.host.trim(),
          port: Number(form.port),
          username: form.username.trim(),
          password: form.password ? form.password : null,
          fromAddress: form.fromAddress.trim(),
          starttlsEnabled: form.starttlsEnabled,
          sslEnabled: form.sslEnabled,
        },
        "POST",
      );
      setNotice(result.message);
      const refreshed = await mailApi<MailSettingsView>("");
      setSettings(refreshed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "SMTP test email failed.");
      await mailApi<MailSettingsView>("").then(setSettings).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const reverted = await mailApi<MailSettingsView>("", undefined, "DELETE");
      setSettings(reverted);
      setForm(toFormState(reverted));
      setResetDialogOpen(false);
      setNotice("Reverted to server environment SMTP defaults.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revert SMTP settings.");
    } finally {
      setBusy(false);
    }
  }

  function applyPreset(preset: (typeof presets)[number]) {
    setForm((current) => ({
      ...current,
      host: preset.host || current.host,
      port: preset.port,
      starttlsEnabled: preset.starttls,
      sslEnabled: preset.ssl,
    }));
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-blue-600">System communication</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Email &amp; SMTP Settings</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
            Configure the outgoing SMTP server used for registration verification codes, password reset OTPs, administrator invitations, profile security codes, and Kids Champ notifications. Changes take effect immediately without restarting the backend.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            className={secondaryBtn}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await load();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to refresh Email / SMTP settings.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Refresh
          </button>
        )}
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      {canManage === null && !error && (
        <p role="status" className="text-sm text-slate-500">Checking Email / SMTP permissions...</p>
      )}

      {canManage === false && (
        <section className={panelClass}>
          <h2 className="text-lg font-semibold text-slate-900">Super Admin access required</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Only Super Admins can view, test, or update outgoing Email / SMTP credentials. Contact a Super Admin if verification emails need to be reconfigured.
          </p>
        </section>
      )}

      {canManage && settings && (
        <>
          {!settings.encryptionConfigured && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
              <strong>Encryption key not configured (`MAIL_ENCRYPTION_KEY`):</strong> You can still update host, port, username, and From address using the server environment password, but storing a new SMTP password from this panel requires setting <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">MAIL_ENCRYPTION_KEY</code> (Base64 of 32 random bytes) on the backend and restarting it.
            </div>
          )}

          <div className="grid gap-4 tablet:grid-cols-2 laptop:grid-cols-4">
            <div className={panelClass}>
              <p className="text-xs font-medium text-slate-500">Active configuration source</p>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                {settings.source === "DATABASE" ? "Admin Panel (Saved)" : "Server Environment"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {settings.updatedAt ? `Updated ${formatDate(settings.updatedAt)}` : "Using startup env defaults"}
              </p>
            </div>
            <div className={panelClass}>
              <p className="text-xs font-medium text-slate-500">Outgoing email delivery</p>
              <p className={`mt-2 text-lg font-semibold ${settings.enabled ? "text-emerald-700" : "text-amber-700"}`}>
                {settings.enabled ? "Enabled" : "Paused / Incomplete"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {settings.host ? `${settings.host}:${settings.port}` : "No SMTP host set"}
              </p>
            </div>
            <div className={panelClass}>
              <p className="text-xs font-medium text-slate-500">SMTP credential status</p>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                {settings.hasSavedPassword
                  ? "Encrypted in DB"
                  : settings.hasEnvironmentPassword
                    ? "Server Env Password"
                    : "No Password Set"}
              </p>
              <p className="mt-1 text-xs text-slate-500">Passwords are never returned to the browser</p>
            </div>
            <div className={panelClass}>
              <p className="text-xs font-medium text-slate-500">Last SMTP test</p>
              <p className={`mt-2 text-lg font-semibold ${settings.lastTestStatus === "SUCCEEDED" ? "text-emerald-700" : settings.lastTestStatus === "FAILED" ? "text-red-700" : "text-slate-700"}`}>
                {settings.lastTestStatus || "Not tested"}
              </p>
              <p className="mt-1 text-xs text-slate-500">{formatDate(settings.lastTestedAt)}</p>
            </div>
          </div>

          {settings.lastTestMessage && (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600">
              <strong>Last test note:</strong> {settings.lastTestMessage}
            </p>
          )}

          <section className={panelClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">SMTP server configuration</h2>
                <p className="mt-1 text-sm text-slate-500">
                  For Gmail, enable 2-Step Verification and generate a 16-character Google App Password.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={secondaryBtn}
                    disabled={busy}
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <form className="mt-6 space-y-5" onSubmit={handleSave}>
              <label className="flex min-h-10 items-center gap-3 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  className="size-4 accent-blue-600"
                />
                Enable outgoing verification, password reset, and notification emails
              </label>

              <div className="grid gap-4 tablet:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-medium text-slate-600">
                  SMTP Host
                  <input
                    className={fieldClass}
                    required
                    maxLength={255}
                    placeholder="smtp.gmail.com"
                    value={form.host}
                    onChange={(e) => setForm({ ...form, host: e.target.value })}
                  />
                </label>

                <label className="grid gap-1.5 text-xs font-medium text-slate-600">
                  SMTP Port
                  <input
                    className={fieldClass}
                    type="number"
                    required
                    min={1}
                    max={65535}
                    value={form.port}
                    onChange={(e) => setForm({ ...form, port: Number(e.target.value) })}
                  />
                </label>

                <label className="grid gap-1.5 text-xs font-medium text-slate-600">
                  From Email Address
                  <input
                    className={fieldClass}
                    type="email"
                    required
                    maxLength={255}
                    placeholder="noreply@aplustv.lk"
                    value={form.fromAddress}
                    onChange={(e) => setForm({ ...form, fromAddress: e.target.value })}
                  />
                </label>

                <label className="grid gap-1.5 text-xs font-medium text-slate-600">
                  SMTP Username
                  <input
                    className={fieldClass}
                    maxLength={255}
                    autoComplete="off"
                    placeholder="your-sender@gmail.com"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                  />
                </label>

                <label className="grid gap-1.5 text-xs font-medium text-slate-600 tablet:col-span-2">
                  SMTP Password / App Password
                  <div className="relative">
                    <input
                      className={`${fieldClass} pr-11`}
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      spellCheck={false}
                      maxLength={300}
                      disabled={!settings.encryptionConfigured}
                      placeholder={
                        !settings.encryptionConfigured
                          ? "Configure MAIL_ENCRYPTION_KEY on the backend to store a password here"
                          : settings.hasSavedPassword
                            ? "Leave blank to keep the currently saved encrypted password"
                            : settings.hasEnvironmentPassword
                              ? "Leave blank to keep using the server environment password, or enter a new password"
                              : "Enter SMTP password or Gmail App Password"
                      }
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value, clearSavedPassword: false })}
                    />
                    <button
                      type="button"
                      disabled={!settings.encryptionConfigured}
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Hide SMTP password" : "Show SMTP password"}
                      title={showPassword ? "Hide SMTP password" : "Show SMTP password"}
                      className="absolute right-2 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                    >
                      {showPassword ? (
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
                          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>
                </label>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <label className="flex min-h-10 items-center gap-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.starttlsEnabled}
                    onChange={(e) => setForm({
                      ...form,
                      starttlsEnabled: e.target.checked,
                      sslEnabled: e.target.checked ? false : form.sslEnabled,
                    })}
                    className="size-4 accent-blue-600"
                  />
                  Use STARTTLS (recommended for port 587)
                </label>

                <label className="flex min-h-10 items-center gap-3 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.sslEnabled}
                    onChange={(e) => setForm({
                      ...form,
                      sslEnabled: e.target.checked,
                      starttlsEnabled: e.target.checked ? false : form.starttlsEnabled,
                    })}
                    className="size-4 accent-blue-600"
                  />
                  Use direct SSL/TLS (port 465)
                </label>

                {settings.hasSavedPassword && settings.hasEnvironmentPassword && (
                  <label className="flex min-h-10 items-center gap-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.clearSavedPassword}
                      onChange={(e) => setForm({
                        ...form,
                        clearSavedPassword: e.target.checked,
                        password: e.target.checked ? "" : form.password,
                      })}
                      className="size-4 accent-blue-600"
                    />
                    Clear saved DB password and fall back to server environment password
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button type="submit" className={primaryBtn} disabled={busy}>
                  {busy ? "Saving..." : "Save SMTP settings"}
                </button>
                {settings.source === "DATABASE" && (
                  <button
                    type="button"
                    className={dangerBtn}
                    disabled={busy}
                    onClick={() => setResetDialogOpen(true)}
                  >
                    Revert to server defaults
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className={panelClass}>
            <h2 className="text-lg font-semibold text-slate-900">Send a test email</h2>
            <p className="mt-1 text-sm text-slate-500">
              Tests the values currently entered in the form above (including an unsaved password if typed) without restarting the backend.
            </p>
            <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={handleSendTest}>
              <label className="grid min-w-[260px] flex-1 gap-1.5 text-xs font-medium text-slate-600">
                Recipient email address
                <input
                  className={fieldClass}
                  type="email"
                  required
                  maxLength={255}
                  placeholder="your-inbox@example.com"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                />
              </label>
              <button type="submit" className={primaryBtn} disabled={busy || !testRecipient.trim() || !form.host.trim() || !form.fromAddress.trim()}>
                {busy ? "Sending..." : "Send test email"}
              </button>
            </form>
          </section>

          <AdminDialog
            open={resetDialogOpen}
            onClose={() => setResetDialogOpen(false)}
            titleId="reset-mail-settings-title"
            className="w-[92vw] max-w-md rounded-2xl bg-white p-6 text-slate-800 shadow-xl"
          >
            <h2 id="reset-mail-settings-title" className="text-lg font-semibold text-slate-900">
              Revert to server environment defaults?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This removes the saved Admin Panel SMTP override and encrypted password from the database. Outgoing emails will immediately use the backend server&apos;s environment variables (`MAIL_HOST`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM`).
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className={secondaryBtn} disabled={busy} onClick={() => setResetDialogOpen(false)}>
                Cancel
              </button>
              <button type="button" className={dangerBtn} disabled={busy} onClick={() => void handleReset()}>
                {busy ? "Reverting..." : "Revert settings"}
              </button>
            </div>
          </AdminDialog>
        </>
      )}
    </div>
  );
}
