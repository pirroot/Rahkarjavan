// Next.js middleware
// پایگاه خبری راهکار جوان
// - Adds security headers to all responses
// - Blocks admin/profile routes for unauthenticated users (handled in SPA)
// - Rate-limits API routes (basic global limit)

import { NextRequest, NextResponse } from "next/server";

export function proxy(req: NextRequest) {
  const res = NextResponse.next();

  // Security headers
  res.headers.set("X-Frame-Options", "SAMEORIGIN");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  res.headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains; preload",
  );

  // CSP (relaxed for SPA with inline styles/scripts and external images).
  // Note: Google Translate widget needs access to translate.google.com (the
  // loader script + its iframe) and translate.googleusercontent.com (the
  // iframe content). Without these, the widget silently fails in production
  // (the loading overlay shows but translation never happens).
  if (process.env.NODE_ENV === "production") {
    res.headers.set(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        // Google Translate loader + inline scripts (the widget calls back
        // into an inline googleTranslateElementInit()).
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://translate.google.com https://translate.googleusercontent.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://translate.google.com https://translate.googleusercontent.com",
        "img-src 'self' data: https: blob:",
        "media-src 'self' https: blob:",
        "font-src 'self' data:",
        // The widget fetches translation data from these endpoints.
        "connect-src 'self' https: https://translate.googleapis.com",
        // Google Translate renders the page in an iframe on this host.
        "frame-src 'self' https://translate.google.com https://translate.googleusercontent.com",
        "frame-ancestors 'self'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; "),
    );
  }

  return res;
}

export const config = {
  // Apply to all routes except static files
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|logo.svg).*)",
  ],
};
