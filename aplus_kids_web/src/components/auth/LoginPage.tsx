"use client";

import Image from "next/image";
import { type FormEvent, useEffect, useState } from "react";
import { sitePath } from "@/utils/sitePath";
import { safeReturnPath } from "@/utils/safeUrl";
import { backendFetch } from "@/utils/backendActivity";
import { resolveApiBaseUrl } from "@/utils/auth";

type LoginView = "login" | "forgot" | "otp" | "new-password" | "reset-success";

const fieldClass =
  "h-14 w-full rounded-xl border border-slate-200 bg-white px-12 pr-4 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-[#3182f6] focus:ring-4 focus:ring-[#3182f6]/10";
const plainFieldClass =
  "h-14 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-[#3182f6] focus:ring-4 focus:ring-[#3182f6]/10";

function FieldIcon({ type }: { type: "mail" | "lock" }) {
  return type === "mail" ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
      <path d="M3.75 6.75A2.25 2.25 0 0 1 6 4.5h12a2.25 2.25 0 0 1 2.25 2.25v10.5A2.25 2.25 0 0 1 18 19.5H6a2.25 2.25 0 0 1-2.25-2.25V6.75Z" />
      <path d="m4.5 7.5 6.15 4.61a2.25 2.25 0 0 0 2.7 0L19.5 7.5" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
      <rect x="4.5" y="10" width="15" height="10" rx="2.25" />
      <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
    </svg>
  );
}

function PasswordToggle({ visible, onClick }: { visible: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={visible ? "Hide password" : "Show password"} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-300">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
        {visible ? (
          <><path d="M3 3l18 18" /><path d="M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 4.3A10.6 10.6 0 0 1 12 4c5.5 0 9 5.5 9 8a10.7 10.7 0 0 1-2.1 3.3M6.2 6.2C4.2 7.6 3 10 3 12c0 2.5 3.5 8 9 8 1 0 1.9-.2 2.7-.5" /></>
        ) : (
          <><path d="M3 12c0-2.5 3.5-8 9-8s9 5.5 9 8-3.5 8-9 8-9-5.5-9-8Z" /><circle cx="12" cy="12" r="2.5" /></>
        )}
      </svg>
    </button>
  );
}

export default function LoginPage({ embedded = false, onCreateAccount, onLoginSuccess }: { embedded?: boolean; onCreateAccount?: () => void; onLoginSuccess?: () => void }) {
  const [view, setView] = useState<LoginView>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [resetAddress, setResetAddress] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetCodeWait, setResetCodeWait] = useState(0);
  const [resetConfirmationWait, setResetConfirmationWait] = useState(0);
  const [message, setMessage] = useState("");
  const [resetError, setResetError] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);

  useEffect(() => {
    if (resetCodeWait <= 0) return;
    const timer = window.setInterval(() => setResetCodeWait((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [resetCodeWait]);

  useEffect(() => {
    if (resetConfirmationWait <= 0) return;
    const timer = window.setInterval(() => setResetConfirmationWait((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [resetConfirmationWait]);

  function showLogin() {
    setView("login");
    setMessage("");
    setResetError(false);
    setResetCode("");
    setNewPassword("");
    setConfirmPassword("");
    setResetConfirmationWait(0);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const rememberMe = form.get("rememberMe") === "on";
    setLoginError("");
    setMessage("");
    setIsLoggingIn(true);

    try {
      const apiBaseUrl = resolveApiBaseUrl();
      const response = await backendFetch(`${apiBaseUrl}/api/v1/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login: form.get("login"),
          password: form.get("password"),
          rememberMe,
        }),
      });
      const result = (await response.json().catch(() => null)) as
        | {
            accessToken?: string;
            message?: string;
            user?: { accountHolderName?: string; roles?: string[] };
          }
        | null;

      if (!response.ok || !result?.accessToken) {
        throw new Error(result?.message || "Login failed. Please check your details and try again.");
      }

      const storage = rememberMe ? window.localStorage : window.sessionStorage;
      window.localStorage.removeItem("aplus-access-token");
      window.sessionStorage.removeItem("aplus-access-token");
      window.localStorage.removeItem("aplus-current-user");
      window.sessionStorage.removeItem("aplus-current-user");
      storage.setItem("aplus-access-token", result.accessToken);
      if (result.user) storage.setItem("aplus-current-user", JSON.stringify(result.user));
      window.dispatchEvent(new Event("aplus:user-updated"));
      window.dispatchEvent(new Event("aplus-auth-changed"));
      const isAdministrator = result.user?.roles?.some(
        (role) => role === "ROLE_ADMIN" || role === "ROLE_SUPER_ADMIN",
      );
      if (isAdministrator) {
        const requestedPath = new URLSearchParams(window.location.search).get("returnTo");
        const destination = safeReturnPath(requestedPath, sitePath("/admin/"));
        window.location.assign(destination);
      } else if (embedded && onLoginSuccess) {
        onLoginSuccess();
      } else {
        const requestedPath = new URLSearchParams(window.location.search).get("returnTo");
        const destination = safeReturnPath(requestedPath, sitePath("/profile/"));
        window.location.assign(destination);
      }
    } catch (error) {
      const fallback = "Unable to connect to the login server. Please try again.";
      const errorMessage = error instanceof Error ? error.message : fallback;
      setLoginError(errorMessage === "Failed to fetch" ? fallback : errorMessage);
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function requestPasswordResetCode() {
    setIsSendingReset(true);
    setMessage("");
    setResetError(false);
    try {
      const apiBaseUrl = resolveApiBaseUrl();
      const response = await backendFetch(`${apiBaseUrl}/api/v1/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetAddress }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.message || "Could not request a verification code.");
      setResetCode("");
      setResetConfirmationWait(0);
      setResetCodeWait(60);
      setView("otp");
      setMessage(body?.message || "If that email is registered, a password reset code has been sent.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not request a verification code.");
      setResetError(true);
    } finally {
      setIsSendingReset(false);
    }
  }

  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await requestPasswordResetCode();
  }

  async function handleVerifyResetCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(resetCode)) {
      setMessage("Enter the complete six-digit code from your email.");
      setResetError(true);
      return;
    }
    setIsSendingReset(true);
    setMessage("");
    setResetError(false);
    try {
      const apiBaseUrl = resolveApiBaseUrl();
      const response = await backendFetch(`${apiBaseUrl}/api/v1/auth/password-reset/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetAddress, code: resetCode }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.message || "The verification code could not be confirmed.");
      setResetConfirmationWait(300);
      setView("new-password");
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The verification code could not be confirmed.");
      setResetError(true);
    } finally {
      setIsSendingReset(false);
    }
  }

  async function handleCompletePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resetConfirmationWait <= 0) {
      setView("otp");
      setMessage("Your OTP confirmation expired. Confirm the code again or request a new one.");
      setResetError(true);
      return;
    }
    if (newPassword.length < 8) {
      setMessage("Use at least eight characters for your new password.");
      setResetError(true);
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage("The new passwords do not match.");
      setResetError(true);
      return;
    }
    setIsSendingReset(true);
    setMessage("");
    setResetError(false);
    try {
      const apiBaseUrl = resolveApiBaseUrl();
      const response = await backendFetch(`${apiBaseUrl}/api/v1/auth/password-reset/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetAddress, code: resetCode, password: newPassword, confirmPassword }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.message || "The password could not be changed.");
      setResetConfirmationWait(0);
      setNewPassword("");
      setConfirmPassword("");
      setView("reset-success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The password could not be changed.");
      setResetError(true);
    } finally {
      setIsSendingReset(false);
    }
  }

  return (
    <main data-public-auth data-embedded={embedded || undefined} className={embedded ? "relative grid min-h-full place-items-center bg-white px-3 py-5 tablet:px-6" : "relative -mb-24 grid min-h-screen place-items-center overflow-hidden bg-[#6bc6f7] px-3 pb-28 pt-28 tablet:px-6 laptop:mb-0 laptop:pb-12 laptop:pt-32"}>
      {!embedded && <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(37,150,238,0.16),rgba(255,255,255,0.12))]" />}

      <section className="relative w-full max-w-[500px] rounded-[28px] bg-white/96 p-5 [font-family:Arial,Helvetica,sans-serif] shadow-[0_28px_80px_rgba(14,72,135,0.24)] backdrop-blur-sm tablet:rounded-[40px] tablet:p-9 desktop:max-w-[540px] desktop:p-11">
        {view === "login" && (
          <>
            <a href={sitePath("/")} aria-label="Go to A Plus Kids home" className="mx-auto block w-fit">
              <Image src={sitePath("/icons/taskBar/a-plus-tv.png")} alt="A Plus Kids" width={600} height={256} priority className="h-28 w-64 object-contain object-center tablet:h-32 tablet:w-72" />
            </a>
            <div className="text-center">
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-slate-950 tablet:text-3xl">Welcome back!</h1>
              <p className="mt-2 text-sm text-slate-500">Log in to continue your A Plus Kids journey.</p>
            </div>

            <form className="mt-7 space-y-4" onSubmit={handleLogin}>
              <label className="relative block">
                <span className="sr-only">Email or phone number</span>
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"><FieldIcon type="mail" /></span>
                <input required name="login" autoComplete="username" inputMode="email" placeholder="Email or phone number" className={fieldClass} />
              </label>
              <label className="relative block">
                <span className="sr-only">Password</span>
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"><FieldIcon type="lock" /></span>
                <input required minLength={8} type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" placeholder="Password" className={`${fieldClass} pr-12`} />
                <PasswordToggle visible={showPassword} onClick={() => setShowPassword((visible) => !visible)} />
              </label>
              <div className="flex items-center justify-between gap-3 text-xs tablet:text-sm">
                <label className="flex cursor-pointer items-center gap-2 text-slate-600"><input name="rememberMe" type="checkbox" className="size-4 accent-[#1976ed]" />Remember me</label>
                <button type="button" onClick={() => { setMessage(""); setResetError(false); setView("forgot"); }} className="font-medium text-[#1670ef] hover:underline">Forgot password?</button>
              </div>
              <button disabled={isLoggingIn} type="submit" className="min-h-13 w-full rounded-xl bg-[linear-gradient(180deg,#4394ff,#1266ed)] text-base font-bold text-white shadow-lg shadow-blue-200 transition hover:brightness-105 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:cursor-wait disabled:opacity-65">{isLoggingIn ? "Logging in..." : "Log in"}</button>
            </form>

            {loginError && <p role="alert" aria-live="assertive" className="mt-4 rounded-xl bg-red-50 p-3 text-center text-xs leading-5 text-red-700">{loginError}</p>}
            {message && <p role="status" aria-live="polite" className="mt-4 rounded-xl bg-blue-50 p-3 text-center text-xs leading-5 text-blue-700">{message}</p>}

            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="text-center text-sm text-slate-600">New to A Plus Kids TV?</p>
              {embedded ? <button type="button" onClick={onCreateAccount} className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-[#3182f6] bg-white px-5 text-sm font-medium text-[#1670ef] transition hover:bg-blue-50 focus:outline-none focus:ring-4 focus:ring-blue-100">Create Account</button> : <a href={sitePath("/register/")} className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-[#3182f6] bg-white px-5 text-sm font-medium text-[#1670ef] transition hover:bg-blue-50 focus:outline-none focus:ring-4 focus:ring-blue-100">Create Account</a>}
            </div>
          </>
        )}

        {view === "forgot" && (
          <>
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-blue-50 text-[#3182f6]"><FieldIcon type="lock" /></div>
            <div className="mt-5 text-center">
              <h1 className="text-2xl font-bold text-slate-950 tablet:text-3xl">Forgot password?</h1>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">Enter your account email and we&apos;ll send a six-digit verification code.</p>
            </div>
            <form className="mt-7" onSubmit={handleForgotPassword}>
              <label className="grid gap-2 text-sm font-medium text-slate-700">
                Email address
                <span className="relative block">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"><FieldIcon type="mail" /></span>
                  <input required type="email" value={resetAddress} onChange={(event) => setResetAddress(event.target.value)} autoFocus placeholder="Enter your email address" className={fieldClass} />
                </span>
              </label>
              <button disabled={isSendingReset} type="submit" className="mt-5 min-h-13 w-full rounded-xl bg-[linear-gradient(180deg,#4394ff,#1266ed)] text-base font-medium text-white shadow-lg shadow-blue-200 hover:brightness-105 disabled:opacity-60">{isSendingReset ? "Sending..." : "Send OTP to email"}</button>
            </form>
            {message && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-center text-xs text-red-700">{message}</p>}
            <button type="button" onClick={showLogin} className="mx-auto mt-6 flex items-center gap-2 text-sm font-medium text-[#1670ef] hover:underline">← Back to login</button>
          </>
        )}

        {view === "otp" && (
          <div className="py-2 text-center tablet:py-4">
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-blue-50 text-[#3182f6]"><FieldIcon type="mail" /></div>
            <h1 className="mt-5 text-2xl font-bold text-slate-950 tablet:text-3xl">Confirm your email</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">Enter the OTP sent to<br /><strong className="break-all text-slate-700">{resetAddress}</strong></p>
            <div className="mt-5 grid grid-cols-3 gap-2 text-[11px] font-semibold"><span className="rounded-lg bg-blue-100 px-2 py-2 text-blue-700">1. Email</span><span className="rounded-lg bg-blue-100 px-2 py-2 text-blue-700">2. Confirm OTP</span><span className="rounded-lg bg-slate-100 px-2 py-2 text-slate-400">3. Password</span></div>
            <form className="mt-5" onSubmit={handleVerifyResetCode}>
              <label className="grid gap-2 text-left text-sm font-medium text-slate-700">Six-digit OTP<input required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={resetCode} onChange={(event) => { setResetCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setMessage(""); setResetError(false); }} placeholder="000000" className={`${plainFieldClass} text-center text-xl font-bold tracking-[0.35em]`} /></label>
              <button disabled={isSendingReset || resetCode.length !== 6} type="submit" className="mt-5 min-h-13 w-full rounded-xl bg-[linear-gradient(180deg,#4394ff,#1266ed)] text-base font-bold text-white shadow-lg shadow-blue-200 disabled:opacity-50">{isSendingReset ? "Confirming..." : "Confirm OTP"}</button>
            </form>
            {message && <p role={resetError ? "alert" : "status"} className={`mt-3 rounded-xl p-3 text-xs leading-5 ${resetError ? "bg-red-50 text-red-700" : "bg-blue-50 text-blue-700"}`}>{message}</p>}
            <div className="mt-4 grid gap-3 tablet:grid-cols-2">
              <button type="button" disabled={isSendingReset || resetCodeWait > 0} onClick={requestPasswordResetCode} className="min-h-12 rounded-xl border border-[#3182f6] bg-white text-sm font-medium text-[#1670ef] disabled:opacity-50">{resetCodeWait > 0 ? `Resend in ${resetCodeWait}s` : "Resend OTP"}</button>
              <button type="button" onClick={() => { setResetCode(""); setMessage(""); setResetError(false); setView("forgot"); }} className="min-h-12 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-600">Change email</button>
            </div>
            <button type="button" onClick={showLogin} className="mx-auto mt-5 flex items-center gap-2 text-sm font-medium text-[#1670ef] hover:underline">← Back to login</button>
          </div>
        )}

        {view === "new-password" && (
          <div className="py-2 tablet:py-4">
            <div className="text-center"><div className="mx-auto grid size-20 place-items-center rounded-full bg-emerald-50 text-3xl text-emerald-600">✓</div><h1 className="mt-5 text-2xl font-bold text-slate-950 tablet:text-3xl">Create a new password</h1><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">Your email is confirmed. Complete this step within {Math.floor(resetConfirmationWait / 60)}:{String(resetConfirmationWait % 60).padStart(2, "0")}.</p></div>
            <div className="mt-5 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold"><span className="rounded-lg bg-blue-100 px-2 py-2 text-blue-700">1. Email</span><span className="rounded-lg bg-blue-100 px-2 py-2 text-blue-700">2. Confirm OTP</span><span className="rounded-lg bg-blue-100 px-2 py-2 text-blue-700">3. Password</span></div>
            <form className="mt-5 space-y-4" onSubmit={handleCompletePasswordReset}>
              <label className="grid gap-2 text-sm font-medium text-slate-700">New password<span className="relative"><input required minLength={8} autoComplete="new-password" type={showNewPassword ? "text" : "password"} value={newPassword} onChange={(event) => { setNewPassword(event.target.value); setMessage(""); setResetError(false); }} className={`${plainFieldClass} pr-12`} /><PasswordToggle visible={showNewPassword} onClick={() => setShowNewPassword((value) => !value)} /></span></label>
              <label className="grid gap-2 text-sm font-medium text-slate-700">Confirm new password<span className="relative"><input required minLength={8} autoComplete="new-password" type={showConfirmPassword ? "text" : "password"} value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setMessage(""); setResetError(false); }} className={`${plainFieldClass} pr-12`} /><PasswordToggle visible={showConfirmPassword} onClick={() => setShowConfirmPassword((value) => !value)} /></span></label>
              <button disabled={isSendingReset || resetConfirmationWait <= 0} type="submit" className="min-h-13 w-full rounded-xl bg-[linear-gradient(180deg,#4394ff,#1266ed)] text-base font-bold text-white shadow-lg shadow-blue-200 disabled:opacity-50">{isSendingReset ? "Changing password..." : "Change password"}</button>
            </form>
            {message && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-center text-xs leading-5 text-red-700">{message}</p>}
            {resetConfirmationWait <= 0 && <button type="button" onClick={() => { setMessage(""); setResetError(false); setView("otp"); }} className="mt-3 min-h-12 w-full rounded-xl border border-[#3182f6] bg-white text-sm font-medium text-[#1670ef]">Confirm OTP again</button>}
            <button type="button" onClick={() => { setMessage(""); setResetError(false); setView("otp"); }} className="mx-auto mt-5 flex text-sm font-medium text-[#1670ef] hover:underline">← Back to OTP</button>
          </div>
        )}

        {view === "reset-success" && (
          <div className="py-3 text-center tablet:py-6">
            <div className="mx-auto grid size-20 place-items-center rounded-full bg-emerald-100 text-4xl text-emerald-700">✓</div>
            <h1 className="mt-5 text-2xl font-bold text-slate-950 tablet:text-3xl">Password changed!</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">Your password has been updated. You can now log in with the new password.</p>
            <button type="button" onClick={showLogin} className="mt-7 min-h-13 w-full rounded-xl bg-[linear-gradient(180deg,#4394ff,#1266ed)] text-base font-bold text-white shadow-lg shadow-blue-200 hover:brightness-105">Back to login</button>
          </div>
        )}
      </section>
    </main>
  );
}
