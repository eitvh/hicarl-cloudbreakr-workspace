"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { LogIn, ChevronDown, BookOpen, X, Eye, EyeOff, LockKeyhole, UserRound, LoaderCircle } from "lucide-react";
import { AppearanceControl } from "@/components/layout/appearance-control";
import { Ribbons } from "@/components/layout/ribbons";
import { PanelBrand, PanelWaves, WorkspaceBrand } from "@/components/layout/workspace-brand";

export function LoginPortal({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const openLogin = () => {
    dialog.current?.showModal();
    setOpen(true);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const syncHeader = () => setScrolled(window.scrollY > 24);
    syncHeader();
    window.addEventListener("scroll", syncHeader, { passive: true });
    return () => window.removeEventListener("scroll", syncHeader);
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Unable to sign in. Please try again.");
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.replace(next === "/documentation/technical" ? next : "/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
      setBusy(false);
    }
  }

  return (
    <main className="portal">
      <header className={scrolled ? "scrolled" : undefined}>
        <WorkspaceBrand />
        <a href="/documentation" aria-label="Read the documentation">
          <BookOpen size={17} /><span>Docs</span>
        </a>
        <AppearanceControl compact />
        <button className="open-login" onClick={openLogin} aria-haspopup="dialog"
          aria-label="Sign in" aria-expanded={open} aria-controls="login-panel">
          <span className="login-avatar"><UserRound size={19} /></span>
          <span className="login-label">Sign in</span>
          <ChevronDown size={15} />
        </button>
      </header>
      <section className="portal-content">
        {children}
      </section>
      <dialog id="login-panel" ref={dialog} aria-labelledby="dialog-title"
        onCancel={event => { if (busy) event.preventDefault(); }}
        onClick={event => { if (!busy && event.target === event.currentTarget) dialog.current?.close(); }}
        onClose={() => {
          setOpen(false);
          dialog.current?.querySelector("form")?.reset();
          setVisible(false);
          setError("");
        }}>
        <form aria-busy={busy} onSubmit={signIn}>
          <div className="login-cover">
            <PanelBrand />
            <button className="close-login" type="button" aria-label="Close sign in" disabled={busy}
              onClick={() => dialog.current?.close()}><X size={18} /></button>
            <PanelWaves />
          </div>
          <h2 id="dialog-title">Welcome back</h2>
          <p>Sign in to your team workspace.</p>
          <div className="credential">
            <UserRound size={18} />
            <div>
              <label htmlFor="username">Username</label>
              <input autoFocus id="username" name="username" autoComplete="username" placeholder="Enter your username"
                required disabled={busy} aria-invalid={!!error} aria-describedby={error ? "login-error" : undefined} />
            </div>
          </div>
          <div className="credential">
            <LockKeyhole size={18} />
            <div>
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type={visible ? "text" : "password"} autoComplete="current-password"
                placeholder="Enter your password" required disabled={busy} aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined} />
            </div>
            <button type="button" aria-label={visible ? "Hide password" : "Show password"}
              aria-pressed={visible} disabled={busy} onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {error && <div id="login-error" role="alert">{error}</div>}
          <button type="submit" disabled={busy}>
            {busy ? <><LoaderCircle className="motion-safe:animate-spin" size={18} />Signing in…</>
              : <><LogIn size={21} />Sign in</>}
          </button>
        </form>
      </dialog>
      <footer>
        <small>© 2026 hicarl × Cloudbreakr</small>
        <Ribbons />
      </footer>
    </main>
  );
}
