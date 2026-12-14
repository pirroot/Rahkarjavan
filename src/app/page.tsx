'use client'

import { useEffect } from 'react'
import { useStore, parseHash } from '@/lib/store'
import { useAuth, useSettings } from '@/hooks/use-auth'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import { VideoHome } from '@/components/pages/VideoHome'
import { MagazineHome } from '@/components/pages/MagazineHome'
import { MixedHome } from '@/components/pages/MixedHome'
import { VideoDetailPage } from '@/components/pages/VideoDetailPage'
import { ArticleDetailPage } from '@/components/pages/ArticleDetailPage'
import { CategoryPage } from '@/components/pages/CategoryPage'
import { AboutContactPage } from '@/components/pages/AboutContactPage'
import { SearchPage } from '@/components/pages/SearchPage'
import { AuthPage } from '@/components/pages/AuthPage'
import { UserPanelPage } from '@/components/pages/UserPanelPage'
import { AdminPanelPage } from '@/components/pages/AdminPanelPage'
import { LegalPage } from '@/components/pages/LegalPage'
import { TranslationOverlay } from '@/components/layout/TranslationOverlay'

export default function Home() {
  const { page, params, navigate, theme, setTheme, setLang } = useStore()
  useAuth() // Initialize auth session
  const settings = useSettings()

  // Site structure (December 2026):
  //   - صفحه‌ی اصلی (/) = قابل تنظیم از ادمین (ویدیو یا مجله).
  //     تنظیم `home_content_type` تعیین می‌کند صفحه‌ی اصلی چه نشان دهد:
  //     'video' → ویدیوها, 'article' (یا پیش‌فرض) → اخبار/مجله, 'mixed' → ترکیبی.
  //   - /videos  = همیشه رسانه تصویری (ویدیوها) — جداگانه.
  //   - /magazine = همیشه مجله خبری (اخبار) — جداگانه.

  // On mount, parse URL hash to determine initial page
  useEffect(() => {
    setTheme('dark') // Always dark theme (matches reference design)
    if (typeof window !== 'undefined') {
      // Restore the language the visitor last picked (fa is default)
      try {
        const savedLang = window.localStorage.getItem('rj_lang')
        if (savedLang === 'en' || savedLang === 'fa') setLang(savedLang)
      } catch {}
      const hash = window.location.hash.slice(1)
      if (hash) {
        const parsed = parseHash(hash)
        navigate(parsed.page, parsed.params)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Listen to hashchange (back/forward buttons)
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.slice(1)
      const parsed = parseHash(hash)
      // Use replaceState-style navigation (no extra history entry)
      useStore.setState({ page: parsed.page, params: parsed.params })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // homepage content type from admin settings (default: video, matching the
  // previous fixed behaviour so existing installs keep showing videos on `/`).
  const homeContentType = settings.home_content_type || 'video'

  // The admin panel must always render in Persian (its UI strings are not
  // localized, so Google Translate would just churn through admin labels
  // pointlessly). When the visitor is on /#/admin we force <html> back to
  // fa/rtl on the client so the layout flips to Persian, and we clear the
  // Google Translate cookie for this tab so the widget does not re-translate
  // admin content. We restore it when the visitor leaves the admin section.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const html = document.documentElement
    if (page === 'admin') {
      // Force Persian for the admin panel
      html.setAttribute('lang', 'fa')
      html.setAttribute('dir', 'rtl')
    }
    // NOTE: we do NOT touch the googtrans cookie here. The cookie persists
    // so that when the visitor navigates back to a public page, the page
    // reloads with the right lang/dir. The widget itself does not run on
    // admin pages because we hide its container via CSS for the admin route
    // and the admin panel renders its own content fresh (React replaces
    // translated <font> nodes on mount).
  }, [page])

  // For admin page, render without header/footer (full-screen). The admin
  // panel is intentionally left Persian-only (no Google Translate widget),
  // since the admin UI strings are not localized.
  if (page === 'admin') {
    return <AdminPanelPage />
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Loading overlay shown after the visitor clicks the language toggle,
          so they get feedback while Google Translate runs (1–4s). */}
      <TranslationOverlay />
      <Header />
      <main className="flex-1">
        {/* صفحه‌ی اصلی (/) = قابل تنظیم از ادمین.
            - 'video'   → ویدیوها (پیش‌فرض)
            - 'article' → اخبار/مجله
            - 'mixed'   → ترکیبی اخبار + ویدیوها */}
        {page === 'home' && homeContentType === 'video' && <VideoHome />}
        {page === 'home' && homeContentType === 'article' && <MagazineHome />}
        {page === 'home' && homeContentType === 'mixed' && <MixedHome />}
        {/* رسانه تصویری (/videos) = همیشه ویدیوها — جدا از صفحه‌ی اصلی */}
        {page === 'videos' && <VideoHome />}
        {/* مجله خبری (/magazine) = همیشه اخبار — جدا از صفحه‌ی اصلی */}
        {page === 'magazine' && <MagazineHome />}
        {page === 'video' && <VideoDetailPage slug={params.slug} />}
        {page === 'article' && <ArticleDetailPage slug={params.slug} />}
        {page === 'category' && <CategoryPage slug={params.slug} />}
        {page === 'about' && <AboutContactPage focus="about" />}
        {page === 'contact' && <AboutContactPage focus="contact" />}
        {page === 'search' && <SearchPage initialQuery={params.q} />}
        {page === 'auth' && <AuthPage />}
        {page === 'profile' && <UserPanelPage />}
        {page === 'legal' && <LegalPage />}
      </main>
      <Footer />
    </div>
  )
}

