"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  apiFetch,
  login,
  quickMobileRegister,
  updateStoredCurrentUser,
  type AuthenticatedUser,
} from "@/utils/auth";
import { CloseIcon } from "./WatchIcons";
import styles from "./Watch.module.css";

const COUNTRY_CODES = [
  { code: "+94", label: "Sri Lanka (+94)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+1", label: "USA / Canada (+1)" },
  { code: "+61", label: "Australia (+61)" },
  { code: "+971", label: "UAE (+971)" },
  { code: "+91", label: "India (+91)" },
  { code: "+65", label: "Singapore (+65)" },
  { code: "+39", label: "Italy (+39)" },
];

export function WatchAuthModal({
  open,
  reason,
  initialMode = "quick",
  onClose,
  onAuthenticated,
}: {
  open: boolean;
  reason?: string;
  initialMode?: "quick" | "login";
  onClose: () => void;
  onAuthenticated: (user: AuthenticatedUser) => void;
}) {
  const [mode, setMode] = useState<"quick" | "login">(initialMode);
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("+94");
  const [phoneInput, setPhoneInput] = useState("");
  const [hometown, setHometown] = useState("");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setMode(initialMode);
      setError("");
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, initialMode]);

  if (!open) return null;

  function formatPhoneWithCountry(raw: string): string {
    const trimmed = raw.trim().replace(/[\s()-]/g, "");
    if (!trimmed) return "";
    if (trimmed.startsWith("+") || trimmed.startsWith("00")) return trimmed;
    if (countryCode === "+94" && trimmed.startsWith("0")) {
      return `+94${trimmed.slice(1)}`;
    }
    return `${countryCode}${trimmed.replace(/^0+/, "")}`;
  }

  async function handleQuickSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const trimmedName = fullName.trim();
    const formattedPhone = formatPhoneWithCountry(phoneInput);
    if (trimmedName.length < 2) {
      setError("Please enter your name (at least 2 characters).");
      return;
    }
    if (!formattedPhone || formattedPhone.replace(/\D/g, "").length < 8) {
      setError("Please enter a valid mobile number.");
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError("Create a password of at least 8 characters with a letter and a number.");
      return;
    }
    setSubmitting(true);
    try {
      const user = await quickMobileRegister({
        fullName: trimmedName,
        phone: formattedPhone,
        password,
        hometown: hometown.trim() || undefined,
        rememberMe,
      });
      setPassword("");
      onAuthenticated(user);
      onClose();
    } catch (err) {
      const typed = err as Error & { code?: string };
      if (typed.code === "PHONE_ALREADY_REGISTERED") {
        setLoginId(formattedPhone);
        setMode("login");
        setError("This mobile number already has an account. Sign in with your password below.");
      } else {
        setError(typed.message || "Could not create your account.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const identifier = loginId.trim();
    if (!identifier || !password) {
      setError("Enter your mobile number or email and password.");
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(identifier, password, rememberMe);
      setPassword("");
      onAuthenticated(user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={styles.authOverlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="watch-auth-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.authModal}>
        <div className={styles.authHeader}>
          <div>
            <p className={styles.authEyebrow}>A+ KIDS TV ACCOUNT</p>
            <h2 id="watch-auth-title">
              {mode === "quick" ? "Quick Join with Mobile" : "Sign in to A+ Kids TV"}
            </h2>
          </div>
          <button
            type="button"
            className={styles.authClose}
            onClick={onClose}
            aria-label="Close sign-in window"
          >
            <CloseIcon size={17} />
          </button>
        </div>

        {reason && <p className={styles.authReason}>{reason}</p>}

        <div className={styles.authTabRow} role="tablist" aria-label="Account access mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "quick"}
            className={mode === "quick" ? styles.authTabActive : styles.authTab}
            onClick={() => {
              setMode("quick");
              setError("");
            }}
          >
            Quick Mobile Join
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={mode === "login" ? styles.authTabActive : styles.authTab}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Already have an account
          </button>
        </div>

        {error && (
          <p role="alert" className={styles.authError}>
            {error}
          </p>
        )}

        {mode === "quick" ? (
          <form className={styles.authForm} onSubmit={(e) => void handleQuickSubmit(e)}>
            <label className={styles.authField}>
              <span>Your name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
                placeholder="e.g. Nimal Perera"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </label>

            <div className={styles.authField}>
              <span>Mobile number</span>
              <div className={styles.authPhoneRow}>
                <select
                  aria-label="Country dial code"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  required
                  autoComplete="tel-national"
                  placeholder="077 123 4567"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                />
              </div>
            </div>

            <label className={styles.authField}>
              <span>Create password</span>
              <div className={styles.authPasswordWrap}>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  placeholder="Min 8 chars (letters + numbers)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className={styles.authEyeBtn}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            <label className={styles.authField}>
              <span>Hometown (optional)</span>
              <input
                type="text"
                maxLength={120}
                autoComplete="address-level2"
                placeholder="e.g. Colombo, Kandy, Galle"
                value={hometown}
                onChange={(e) => setHometown(e.target.value)}
              />
            </label>

            <label className={styles.authCheckbox}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Keep me signed in on this device</span>
            </label>

            <p className={styles.authHint}>
              No email needed right now — start commenting immediately and add &amp; verify your email anytime later.
            </p>

            <button type="submit" disabled={submitting} className={styles.authSubmit}>
              {submitting ? "Creating account..." : "Join & Continue"}
            </button>
          </form>
        ) : (
          <form className={styles.authForm} onSubmit={(e) => void handleLoginSubmit(e)}>
            <label className={styles.authField}>
              <span>Mobile number or email</span>
              <input
                type="text"
                required
                autoComplete="username"
                placeholder="077 123 4567 or you@example.com"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
              />
            </label>

            <label className={styles.authField}>
              <span>Password</span>
              <div className={styles.authPasswordWrap}>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className={styles.authEyeBtn}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            <label className={styles.authCheckbox}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Remember me</span>
            </label>

            <button type="submit" disabled={submitting} className={styles.authSubmit}>
              {submitting ? "Signing in..." : "Sign in"}
            </button>

            <div className={styles.authFooterLinks}>
              <Link href="/reset-password" onClick={onClose}>
                Forgot password?
              </Link>
              <Link href="/register" onClick={onClose}>
                Full family registration →
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function WatchEmailVerifyModal({
  open,
  onClose,
  onVerified,
}: {
  open: boolean;
  onClose: () => void;
  onVerified: (email: string) => void;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setError("");
      setNotice("");
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  if (!open) return null;

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    try {
      const response = await apiFetch("/api/v1/profile/email/request-verification", {
        method: "POST",
        body: JSON.stringify({ email: cleaned }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(body?.message || "Could not send verification code.");
      }
      setStep("code");
      setNotice(`We sent a 6-digit verification code to ${cleaned}. Check your inbox.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (code.trim().length < 4) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setBusy(true);
    try {
      const response = await apiFetch("/api/v1/profile/email/verify", {
        method: "POST",
        body: JSON.stringify({ code: code.trim() }),
      });
      const body = (await response.json().catch(() => null)) as { email?: string; message?: string } | null;
      if (!response.ok) {
        throw new Error(body?.message || "Invalid or expired verification code.");
      }
      const verifiedEmail = body?.email || email.trim().toLowerCase();
      updateStoredCurrentUser({ email: verifiedEmail });
      onVerified(verifiedEmail);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={styles.authOverlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="watch-email-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.authModal}>
        <div className={styles.authHeader}>
          <div>
            <p className={styles.authEyebrow}>SECURE YOUR ACCOUNT</p>
            <h2 id="watch-email-title">Add &amp; Verify Your Email</h2>
          </div>
          <button
            type="button"
            className={styles.authClose}
            onClick={onClose}
            aria-label="Close email verification window"
          >
            <CloseIcon size={17} />
          </button>
        </div>

        <p className={styles.authReason}>
          Adding an email lets you recover your password and receive family updates from A+ Kids TV.
        </p>

        {error && (
          <p role="alert" className={styles.authError}>
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className={styles.authNotice}>
            {notice}
          </p>
        )}

        {step === "email" ? (
          <form className={styles.authForm} onSubmit={(e) => void sendCode(e)}>
            <label className={styles.authField}>
              <span>Email address</span>
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button type="submit" disabled={busy} className={styles.authSubmit}>
              {busy ? "Sending code..." : "Send verification code"}
            </button>
          </form>
        ) : (
          <form className={styles.authForm} onSubmit={(e) => void confirmCode(e)}>
            <label className={styles.authField}>
              <span>6-digit verification code</span>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={12}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <button type="submit" disabled={busy} className={styles.authSubmit}>
              {busy ? "Verifying..." : "Verify email"}
            </button>
            <button
              type="button"
              className={styles.authSecondaryBtn}
              onClick={() => {
                setStep("email");
                setError("");
              }}
            >
              Change email address
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
