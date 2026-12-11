"use client";

/**
 * GoogleTranslate — loads the free Google Translate website widget via
 * next/script and initialises a TranslateElement whose container is hidden
 * from view. We use this widget (instead of an AI translation service) so
 * the whole page is translated in the browser at zero cost and with no
 * server-side dependencies.
 *
 * How it works:
 *  - The script `translate.google.com/translate_a/element.js?cb=googleTranslateElementInit`
 *    is injected with strategy="afterInteractive".
 *  - We expose `window.googleTranslateElementInit` which, once the script
 *    has loaded, constructs a `google.translate.TranslateElement` with:
 *      pageLanguage: 'fa'        (source is Persian)
 *      includedLanguages: 'en'   (only English is offered)
 *      autoDisplay: false        (don't pop up the banner automatically)
 *  - The widget container div is given `display:none` through CSS + an inline
 *    style so the visible "Select Language" dropdown never shows up; the
 *    visitor switches language through our own LangSwitch button instead.
 *
 * The visible language switching is driven by the `googtrans` cookie: when
 * it is `/fa/en`, Google Translate automatically translates the page to
 * English on load; when absent, the page stays in Persian. Our LangSwitch
 * button writes / clears that cookie and reloads the page.
 */

import Script from "next/script";
import { useEffect, useState } from "react";

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: any;
  }
}

/** Returns true when the current hash route points at the admin panel.
 *  The admin panel is intentionally left untranslated (its UI strings are
 *  Persian-only), so we skip loading the Google Translate widget there. */
function isAdminRoute(): boolean {
  if (typeof window === "undefined") return false;
  const h = window.location.hash.replace(/^#/, "");
  return h.startsWith("/admin") || h === "admin";
}

export function GoogleTranslate() {
  const [enabled, setEnabled] = useState(false);

  // Only enable the widget on public pages. We re-check on every hashchange
  // so navigating into /#/admin disables it and leaving re-enables it.
  useEffect(() => {
    const update = () => setEnabled(!isAdminRoute());
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  if (!enabled) return null;

  return (
    <>
      {/* Hidden container for the Google Translate widget.
          The CSS in globals.css (body .skiptranslate) also hides the
          banner frame; this div just makes sure the dropdown itself
          never takes up layout space. */}
      <div
        id="google_translate_element"
        style={{
          position: "absolute",
          width: 0,
          height: 0,
          overflow: "hidden",
          visibility: "hidden",
          left: -9999,
          top: -9999,
        }}
        aria-hidden="true"
      />

      <Script
        src="https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit"
        strategy="afterInteractive"
        onLoad={() => {
          // The widget script calls `window.googleTranslateElementInit`
          // itself (via the ?cb= query param), but in some cases the
          // callback is invoked before our function is defined. We define
          // it here as a safety net — if it already ran, this is a no-op.
          if (!window.googleTranslateElementInit) {
            window.googleTranslateElementInit = initGoogleTranslate;
          }
          // If google.translate is already present, init immediately.
          if (window.google?.translate?.TranslateElement) {
            initGoogleTranslate();
          }
        }}
      />

      {/* <script
        // Define the init callback as an inline script so it's available
        // BEFORE the external translate.js loads and calls it.
        dangerouslySetInnerHTML={{
          __html: `
            function googleTranslateElementInit() {
              if (window.google && window.google.translate && window.google.translate.TranslateElement) {
                new window.google.translate.TranslateElement({
                  pageLanguage: 'fa',
                  includedLanguages: 'en',
                  autoDisplay: false
                }, 'google_translate_element');
              }
            }
          `,
        }}
      /> */}
    </>
  );
}

/** Standalone init helper (also used by the inline script). */
function initGoogleTranslate() {
  if (typeof window === "undefined") return;
  if (!window.google?.translate?.TranslateElement) return;
  if (window.google.translate._rjInit) return; // already inited
  window.google.translate._rjInit = true;
  new window.google.translate.TranslateElement(
    {
      pageLanguage: "fa",
      includedLanguages: "en",
      autoDisplay: false,
    },
    "google_translate_element",
  );
}
