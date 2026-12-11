import type { Metadata } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Providers } from "@/components/Providers";
import { buildGlobalMetadata } from "@/lib/seo";
import { GoogleTranslate } from "@/components/layout/GoogleTranslate";
import { GoogleTranslatePatch } from "@/components/layout/GoogleTranslatePatch";

// Use the Vazirmatn font self-hosted under /public/fonts so the build does
// NOT depend on a network fetch to Google Fonts at build time (which was
// failing in restricted sandboxes). The .woff2 files are shipped with the
// project so the build is fully offline-friendly.
const vazirmatn = localFont({
  src: [
    {
      path: "../../public/fonts/Vazirmatn-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../public/fonts/Vazirmatn-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-vazirmatn",
  display: "swap",
});

// Dynamic metadata: merges the admin-configured SEO settings (from the
// SiteSetting table) with sane defaults, so the homepage always has correct
// title / description / OpenGraph / Twitter / canonical. Per-page metadata
// (article, video, category) is generated in their respective server routes
// via generateMetadata and overrides these.
export async function generateMetadata(): Promise<Metadata> {
  return buildGlobalMetadata();
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Read the Google Translate cookie server-side so we can set the correct
  // <html lang/dir> on first paint (no flash of Persian when the visitor
  // previously chose English). The cookie value is `/<from>/<to>`, e.g.
  // `/fa/en`. When it equals `/fa/en`, we render the page as English + LTR
  // so the layout flips before the widget even loads.
  const cookieStore = await cookies();
  const googtrans = cookieStore.get("googtrans")?.value;
  const isEn = googtrans === "/fa/en";
  const lang = isEn ? "en" : "fa";
  const dir = isEn ? "ltr" : "rtl";

  return (
    <html lang={lang} dir={dir} suppressHydrationWarning>
      <body
        className={`${vazirmatn.variable} antialiased bg-background text-foreground font-vazirmatn`}
      >
        {/* Safety patch for Google Translate + React: wraps removeChild /
            insertBefore so the <font> wrappers Google injects don't break
            React's reconciler. Must run before any content mounts. */}
        <GoogleTranslatePatch />
        <Providers>
          {children}
        </Providers>
        {/* Free Google Translate widget — translates the whole page in the
            browser. Hidden visually via CSS; the LangSwitch button drives
            the `googtrans` cookie that this widget reads on load. */}
        <GoogleTranslate />
        <Toaster />
        <Sonner position="top-center" />
      </body>
    </html>
  );
}
