'use client'

/**
 * LangSwitch — the visitor-facing "فارسی / English" toggle that drives the
 * Google Translate widget. Instead of swapping UI strings in JS, it writes
 * the `googtrans` cookie that Google Translate reads on page load, then
 * reloads the page so the widget applies the chosen language.
 *
 *  - Click "English":  set googtrans=/fa/en on path=/ AND on the current
 *                      domain (so it survives subdomain changes), then reload.
 *  - Click "فارسی":    delete the googtrans cookie (same two scopes), then
 *                      reload so the page returns to its original Persian.
 *
 * The cookie value Google Translate expects is `/<from>/<to>`, e.g. `/fa/en`.
 * Writing it on both path=/ and domain=.hostname matches the behaviour of
 * the widget itself and keeps the choice stable across the site.
 */

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Read the current `googtrans` cookie value (or null if absent). */
function readGoogtrans(): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie
    .split('; ')
    .find((c) => c.startsWith('googtrans='))
  if (!match) return null
  return decodeURIComponent(match.split('=')[1] || '')
}

/** Set the googtrans cookie on two scopes so it sticks everywhere. */
function setGoogtrans(value: string) {
  if (typeof document === 'undefined') return
  const expires = 'expires=Thu, 31 Dec 9999 23:59:59 UTC;path=/'
  // path=/ scope
  document.cookie = `googtrans=${encodeURIComponent(value)};${expires}`
  // domain=.hostname scope (so subdomains share the same choice)
  const host = window.location.hostname
  document.cookie = `googtrans=${encodeURIComponent(value)};domain=.${host};${expires}`
}

/** Clear the googtrans cookie on both scopes. */
function clearGoogtrans() {
  if (typeof document === 'undefined') return
  const past = 'expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/'
  const host = window.location.hostname
  document.cookie = `googtrans=;${past}`
  document.cookie = `googtrans=;domain=.${host};${past}`
}

export function LangSwitch({ className }: { className?: string }) {
  // We render the button label based on the cookie so SSR + first paint
  // match what the server set the <html lang/dir> to.
  const [isEn, setIsEn] = useState(false)

  useEffect(() => {
    // The cookie value `/fa/en` means Google Translate is translating to EN.
    setIsEn(readGoogtrans() === '/fa/en')
  }, [])

  const switchToEnglish = () => {
    // Tell the TranslationOverlay to show itself after the reload, so the
    // visitor sees immediate feedback while Google Translate runs.
    try {
      window.sessionStorage.setItem('rj_translating', 'en')
    } catch {}
    setGoogtrans('/fa/en')
    // Reload so the widget reads the cookie on load and translates the page.
    window.location.reload()
  }

  const switchToPersian = () => {
    // Show a brief "switching back" overlay while the Persian page reloads.
    try {
      window.sessionStorage.setItem('rj_translating', 'fa')
    } catch {}
    clearGoogtrans()
    window.location.reload()
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={isEn ? switchToPersian : switchToEnglish}
      className={cn('px-2 gap-1.5 font-semibold', className)}
      title={isEn ? 'تغییر به فارسی' : 'Switch to English'}
      aria-label="Toggle language"
    >
      {/* Two flag chips; the active one is highlighted */}
      <span
        className={cn(
          'inline-flex items-center justify-center w-6 h-4 rounded text-[10px] font-bold transition-all',
          !isEn ? 'bg-primary text-primary-foreground ring-2 ring-primary/40' : 'bg-muted text-muted-foreground',
        )}
        aria-hidden={isEn}
      >
        🇮🇷
      </span>
      <span
        className={cn(
          'inline-flex items-center justify-center w-6 h-4 rounded text-[10px] font-bold transition-all',
          isEn ? 'bg-primary text-primary-foreground ring-2 ring-primary/40' : 'bg-muted text-muted-foreground',
        )}
        aria-hidden={!isEn}
      >
        🇬🇧
      </span>
    </Button>
  )
}
