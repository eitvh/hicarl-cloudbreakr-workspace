"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, BookOpen, X, UserRound } from "lucide-react";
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
  const [error, setError] = useState("");
  const [next, setNext] = useState("");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const syncHeader = () => setScrolled(window.scrollY > 24);
    const params = new URLSearchParams(window.location.search);
    const problem = params.get("error");
    const frame = requestAnimationFrame(() => {
      if (params.get("next") === "/documentation/technical") setNext("?next=/documentation/technical");
      if (problem) {
        setError(problem === "denied" ? "This Google account has no active invitation. Contact your workspace administrator."
          : problem === "setup" || problem === "unavailable" ? "Sign-in is unavailable. Contact your workspace administrator."
          : "Google sign-in was interrupted. Please try again.");
        openLogin();
      }
    });
    syncHeader();
    window.addEventListener("scroll", syncHeader, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", syncHeader); };
  }, []);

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
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
        onClose={() => { setOpen(false); setError(""); }}>
        <form method="post" action={"/api/auth/login" + next}>
          <div className="login-cover">
            <PanelBrand />
            <button className="close-login" type="button" aria-label="Close sign in"
              onClick={() => dialog.current?.close()}><X size={18} /></button>
            <PanelWaves />
          </div>
          <h2 id="dialog-title">Welcome back</h2>
          <p>Sign in to your team workspace.</p>
          {error && <div id="login-error" role="alert">{error}</div>}
          <button type="submit" autoFocus>
            <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#4285F4" d="M45 24.5c0-1.6-.14-3.1-.4-4.5H24v8.5h11.8a10 10 0 0 1-4.4 6.6v5.5h7.1C42.7 36.8 45 31.3 45 24.5Z"/>
          <path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.5-5.4l-7.1-5.5A13.2 13.2 0 0 1 11.5 28H4.2v5.7A22 22 0 0 0 24 46Z"/>
          <path fill="#FBBC05" d="M11.5 28a13 13 0 0 1 0-8v-5.7H4.2a22 22 0 0 0 0 19.4Z"/>
          <path fill="#EA4335" d="M24 10.7c3.23 0 6.13 1.11 8.4 3.28l6.3-6.3A21 21 0 0 0 24 2 22 22 0 0 0 4.2 14.3l7.3 5.7A13.2 13.2 0 0 1 24 10.7Z"/>
        </svg>
            Continue with Google
          </button>
          <small>Only invited members can sign in.</small>
        </form>
      </dialog>
      <footer>
        <small>© 2026 hicarl × Cloudbreakr</small>
        <Ribbons />
      </footer>
    </main>
  );
}
