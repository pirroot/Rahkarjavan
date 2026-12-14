'use client'

/**
 * TranslationOverlay — a full-screen loading screen shown after the visitor
 * clicks the language toggle, so they get immediate feedback that the
 * translation is in progress (Google Translate takes 1–4 seconds to run
 * after the page reloads, and without feedback the page looks frozen).
 *
 * How it works:
 *   1. LangSwitch sets `sessionStorage.rj_translating` to 'en' or 'fa', sets
 *      the googtrans cookie, then reloads the page.
 *   2. On mount, this overlay reads that flag. If present, it shows a
 *      spinner + progress bar.
 *   3. For 'en' (translating to English): we watch the DOM for Google
 *      Translate's signatures — the `translated-ltr` class on <html>, or
 *      the first `<font class="...">` wrapper it injects around text — and
 *      dismiss the overlay once they appear. A 10s safety timeout backs
 *      this up in case the widget never runs (e.g. offline / blocked).
 *   4. For 'fa' (switching back to Persian): the reload already returns the
 *      page in Persian, so we just show a short overlay (~1.2s) and
 *      dismiss it.
 *   5. The flag is always cleared, so a refresh on a translated page does
 *      not re-trigger the overlay.
 */

import { useEffect, useRef, useState } from 'react'

type Mode = 'en' | 'fa' | null

export function TranslationOverlay() {
  const [visible, setVisible] = useState(false)
  const [progress, setProgress] = useState(0)
  const [mode, setMode] = useState<Mode>(null)
  const cleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const flag = window.sessionStorage.getItem('rj_translating') as Mode
    if (!flag) return

    setMode(flag)
    setVisible(true)

    // Fake-but-smooth progress bar — eases toward 90% while we wait for the
    // real completion signal, then jumps to 100% on finish.
    const progressTimer = window.setInterval(() => {
      setProgress((p) => {
        if (p >= 92) return p
        // accelerate early, slow down near the end
        const remaining = 92 - p
        return p + Math.max(0.5, remaining * 0.08)
      })
    }, 180)

    let observer: MutationObserver | null = null
    let pollTimer: ReturnType<typeof setInterval> | null = null
    let safetyTimeout: ReturnType<typeof setTimeout> | null = null
    let done = false

    const finish = () => {
      if (done) return
      done = true
      setProgress(100)
      window.sessionStorage.removeItem('rj_translating')
      // small delay so the user sees the bar fill before we hide
      window.setTimeout(() => setVisible(false), 280)
      if (observer) observer.disconnect()
      if (pollTimer) clearInterval(pollTimer)
      if (safetyTimeout) clearTimeout(safetyTimeout)
    }

    const isTranslated = () => {
      const htmlClass = document.documentElement.className || ''
      if (htmlClass.includes('translated-ltr') || htmlClass.includes('translated-rtl')) {
        return true
      }
      // Google Translate wraps translated text in <font> nodes. Seeing the
      // first one is a reliable "translation has started" signal.
      if (document.querySelectorAll('font').length > 0) return true
      return false
    }

    if (flag === 'en') {
      // Wait for Google Translate to actually produce output.
      pollTimer = setInterval(() => {
        if (isTranslated()) finish()
      }, 250)

      observer = new MutationObserver(() => {
        if (isTranslated()) finish()
      })
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      })
      observer.observe(document.body, { childList: true, subtree: true })

      // Safety: if nothing happens in 10s, dismiss anyway.
      safetyTimeout = setTimeout(finish, 10000)
    } else {
      // Switching back to Persian: the reload already returns Persian HTML,
      // so just show a brief overlay and dismiss.
      safetyTimeout = setTimeout(finish, 1200)
    }

    cleanupRef.current = () => {
      if (observer) observer.disconnect()
      if (pollTimer) clearInterval(pollTimer)
      if (safetyTimeout) clearTimeout(safetyTimeout)
      clearInterval(progressTimer)
      window.sessionStorage.removeItem('rj_translating')
    }
    return cleanupRef.current
  }, [])

  if (!visible) return null

  const isEnglish = mode === 'en'
  const title = isEnglish ? 'در حال ترجمه به انگلیسی...' : 'در حال بازگشت به فارسی...'
  const subtitle = isEnglish
    ? 'لطفاً چند لحظه صبر کنید — صفحه در حال ترجمه است'
    : 'لطفاً یک لحظه صبر کنید'

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/95 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <div className="text-center px-6 max-w-sm w-full">
        {/* Spinner */}
        <div className="mx-auto mb-5 h-12 w-12 rounded-full border-4 border-primary/15 border-t-primary animate-spin" />
        {/* Title (always Persian — the page is still Persian before GT runs) */}
        <p className="text-lg font-bold text-foreground mb-1.5">{title}</p>
        <p className="text-sm text-muted-foreground mb-5 leading-6">{subtitle}</p>
        {/* Progress bar */}
        <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300 ease-out rounded-full"
            style={{ width: `${Math.min(progress, 100)}%` }}
          />
        </div>
        {/* Percentage */}
        <p className="text-xs text-muted-foreground mt-2 tabular-nums">
          {Math.min(Math.round(progress), 100)}٪
        </p>
      </div>
    </div>
  )
}
