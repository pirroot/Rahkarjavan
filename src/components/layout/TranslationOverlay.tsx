"use client";

/**
 * TranslationOverlay — a full-screen loading screen shown after the visitor
 * clicks the language toggle, so they get immediate feedback while Google
 * Translate runs (1–4s on a normal connection), and a graceful fallback if
 * the widget fails to load (CSP block, network error, geo-block on Google).
 *
 * How it works:
 *   1. LangSwitch sets `sessionStorage.rj_translating` to 'en' or 'fa', sets
 *      the googtrans cookie, then reloads the page.
 *   2. On mount, this overlay reads that flag. If present, it shows a
 *      spinner + progress bar.
 *   3. For 'en' (translating to English): we watch the DOM for Google
 *      Translate's signatures — the `translated-ltr` class on <html>, or
 *      the first `<font class="...">` wrapper it injects around text — and
 *      dismiss the overlay once they appear. If 12s pass with no sign of
 *      translation, we show an ERROR state with a "retry" button instead
 *      of silently disappearing (which is what confused users on the
 *      production server, where the widget was being CSP-blocked).
 *   4. For 'fa' (switching back to Persian): the reload already returns the
 *      page in Persian, so we just show a short overlay (~1.2s) and
 *      dismiss it.
 *   5. The flag is always cleared on dismiss, so a refresh on a translated
 *      page does not re-trigger the overlay.
 */

import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";

type Mode = "en" | "fa" | null;
type Phase = "loading" | "error";

const SAFETY_MS = 12000; // show error state if translation hasn't started by now

export function TranslationOverlay() {
  const [visible, setVisible] = useState(false);
  const [phase, setPhase] = useState<Phase>("loading");
  const [progress, setProgress] = useState(0);
  const [mode, setMode] = useState<Mode>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const flag = window.sessionStorage.getItem("rj_translating") as Mode;
    if (!flag) return;

    setMode(flag);
    setPhase("loading");
    setVisible(true);

    // Fake-but-smooth progress bar — eases toward 90% while we wait for the
    // real completion signal, then jumps to 100% on finish.
    const progressTimer = window.setInterval(() => {
      setProgress((p) => {
        if (p >= 92) return p;
        const remaining = 92 - p;
        return p + Math.max(0.5, remaining * 0.08);
      });
    }, 180);

    let observer: MutationObserver | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let safetyTimeout: ReturnType<typeof setTimeout> | null = null;
    let done = false;

    const finish = () => {
      if (done) return;
      done = true;
      setProgress(100);
      window.sessionStorage.removeItem("rj_translating");
      window.setTimeout(() => setVisible(false), 280);
      if (observer) observer.disconnect();
      if (pollTimer) clearInterval(pollTimer);
      if (safetyTimeout) clearTimeout(safetyTimeout);
    };

    const fail = () => {
      if (done) return;
      done = true;
      window.sessionStorage.removeItem("rj_translating");
      setPhase("error");
      if (observer) observer.disconnect();
      if (pollTimer) clearInterval(pollTimer);
      if (safetyTimeout) clearTimeout(safetyTimeout);
    };

    const isTranslated = () => {
      const htmlClass = document.documentElement.className || "";
      if (
        htmlClass.includes("translated-ltr") ||
        htmlClass.includes("translated-rtl")
      ) {
        return true;
      }
      if (document.querySelectorAll("font").length > 0) return true;
      return false;
    };

    if (flag === "en") {
      // Wait for Google Translate to actually produce output.
      pollTimer = setInterval(() => {
        if (isTranslated()) finish();
      }, 250);

      observer = new MutationObserver(() => {
        if (isTranslated()) finish();
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
      observer.observe(document.body, { childList: true, subtree: true });

      // If nothing happens in SAFETY_MS, show the error state — this is the
      // key fix for the production server: previously the overlay just
      // vanished after 10s and the page stayed Persian with no feedback.
      safetyTimeout = setTimeout(fail, SAFETY_MS);
    } else {
      // Switching back to Persian: the reload already returns Persian HTML.
      safetyTimeout = setTimeout(finish, 1200);
    }

    cleanupRef.current = () => {
      if (observer) observer.disconnect();
      if (pollTimer) clearInterval(pollTimer);
      if (safetyTimeout) clearTimeout(safetyTimeout);
      clearInterval(progressTimer);
      window.sessionStorage.removeItem("rj_translating");
    };
    return cleanupRef.current;
  }, []);

  if (!visible) return null;

  // ---------- Error phase: widget failed to load ----------
  if (phase === "error") {
    return (
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/95 backdrop-blur-sm px-6"
        role="alert"
        aria-live="assertive"
      >
        <div className="text-center max-w-sm w-full">
          <div className="mx-auto mb-4 h-12 w-12 rounded-full flex items-center justify-center bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <p className="text-lg font-bold text-foreground mb-1.5">
            ترجمه بارگذاری نشد
          </p>
          <p className="text-sm text-muted-foreground mb-5 leading-6">
            سرویس ترجمه‌ی گوگل در دسترس نیست. این مشکل می‌تواند ناشی از فیلتر
            بودن سرویس گوگل یا قطعی موقت اینترنت باشد. می‌توانید دوباره تلاش
            کنید یا به‌صورت فارسی ادامه دهید.
          </p>
          <div className="flex flex-col gap-2">
            <Button
              size="sm"
              onClick={() => {
                try {
                  window.sessionStorage.setItem("rj_translating", "en");
                } catch {}
                window.location.reload();
              }}
            >
              تلاش مجدد
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                // Clear the googtrans cookie + dismiss overlay → stay Persian.
                const past = "expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/";
                const host = window.location.hostname;
                document.cookie = `googtrans=;${past}`;
                document.cookie = `googtrans=;domain=.${host};${past}`;
                try {
                  window.sessionStorage.removeItem("rj_translating");
                } catch {}
                setVisible(false);
              }}
            >
              ادامه به فارسی
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Loading phase ----------
  const isEnglish = mode === "en";
  const title = isEnglish
    ? "در حال ترجمه به انگلیسی..."
    : "در حال بازگشت به فارسی...";
  const subtitle = isEnglish
    ? "لطفاً چند لحظه صبر کنید — صفحه در حال ترجمه است"
    : "لطفاً یک لحظه صبر کنید";

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/95 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <div className="text-center px-6 max-w-sm w-full">
        <div className="mx-auto mb-5 h-12 w-12 rounded-full border-4 border-primary/15 border-t-primary animate-spin" />
        <p className="text-lg font-bold text-foreground mb-1.5">{title}</p>
        <p className="text-sm text-muted-foreground mb-5 leading-6">
          {subtitle}
        </p>
        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300 ease-out rounded-full"
            style={{ width: `${Math.min(progress, 100)}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground mt-2 tabular-nums">
          {Math.min(Math.round(progress), 100)}٪
        </p>
      </div>
    </div>
  );
}
