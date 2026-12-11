// extract.ts — extract title, body, image, date from an article HTML page
// Uses source-specific selectors when available, falls back to @mozilla/readability

import { Readability } from "@mozilla/readability";
import * as cheerio from "cheerio";
import { JSDOM } from "jsdom";
import { fetchPage } from "./fetchPage";
import { AggregatorSettings, ExtractedArticle } from "./types";

export interface ExtractorSelectors {
  titleSelector?: string | null;
  bodySelector?: string | null;
  imageSelector?: string | null;
  dateSelector?: string | null;
  categorySelector?: string | null;
  removeSelectors?: string[]; // CSS selectors to strip from the body
}

/** Fetch + extract an article. Returns null if content too short. */
export async function extractArticle(
  url: string,
  selectors: ExtractorSelectors,
  settings: AggregatorSettings,
  respectRobots: boolean,
): Promise<ExtractedArticle | null> {
  const res = await fetchPage(url, settings, { respectRobots });
  if (!res.ok) throw new Error(`fetch failed: HTTP ${res.status}`);

  const $ = cheerio.load(res.html);

  // ---- Video (embedded) ----
  // DISABLED: aggregator never saves videos (settings.importVideos=false,
  // locked in DB). The client uploads videos manually. Skipping the video
  // scan saves a meaningful chunk of CPU/RAM on a 2GB VPS for every page.
  const videoUrl: string | undefined = undefined;
  const videoHost: string | undefined = undefined;

  // strip script/style/etc up-front. NOTE: we do NOT remove <meta> here,
  // because SPA news sites (farsnews.ir, irna.ir, ...) server-render only
  // the <meta property="og:title"> and <meta property="og:description"> tags
  // — the article body itself is loaded client-side by JS. We rely on these
  // meta tags below for the title and the lead paragraph. Removing <meta>
  // here made every SPA source return null.
  $("script,style,noscript,iframe,form,button,svg,link").remove();

  // ---- Title ----
  let title = "";
  if (selectors.titleSelector) {
    const el = $(selectors.titleSelector).first();
    title = cleanText(el.text()) || cleanText(el.attr("content") || "");
  }
  if (!title) {
    title =
      cleanText($('meta[property="og:title"]').attr("content") || "") ||
      cleanText($("h1").first().text()) ||
      cleanText($("title").text());
  }

  // ---- Body HTML ----
  let bodyHtml = "";
  let rawText = "";
  if (selectors.bodySelector) {
    const el = $(selectors.bodySelector).first().clone();
    // strip removeSelectors within the body
    if (selectors.removeSelectors && selectors.removeSelectors.length) {
      for (const r of selectors.removeSelectors) {
        try {
          el.find(r).remove();
        } catch {}
      }
    }
    // strip noise tags
    el.find(
      'script,style,noscript,iframe,form,button,aside,.related,.share,.social,.ads,.advertise,.newsletter,.comments,[role="complementary"]',
    ).remove();
    bodyHtml = el.html() || "";
    rawText = cleanText(el.text());
  }
  if (!rawText || rawText.length < settings.minContentLength) {
    // fall back to Readability
    const dom = new JSDOM(res.html, { url });
    const reader = new Readability(dom.window.document, {
      charThreshold: settings.minContentLength,
    });
    const article = reader.parse();
    if (article) {
      if (!title) title = article.title || "";
      bodyHtml = article.content || "";
      rawText = cleanText(article.textContent || "");
    }
  }
  let usedOgFallback = false;
  if (!rawText || rawText.length < settings.minContentLength) {
    // Fall back to og:description (the long description meta tag). This is
    // how SPA news sites like farsnews.ir expose the article body — they
    // server-render only the meta tags, not the article body, so Readability
    // finds nothing. The og:description is the lead paragraph(s), which is
    // exactly what the client wants for "copy the original text".
    //
    // For SPA sources we accept a shorter body than the global minContentLength
    // (a single lead paragraph is enough for a "Fars:" byline + source credit).
    const ogDesc =
      cleanText($('meta[property="og:description"]').attr("content") || "") ||
      cleanText($('meta[name="description"]').attr("content") || "");
    if (ogDesc && ogDesc.length >= 80) {
      bodyHtml = `<p>${escapeHtml(ogDesc)}</p>`;
      rawText = ogDesc;
      usedOgFallback = true;
    }
  }
  if (!rawText || rawText.length < 80) {
    return null;
  }
  if (!title) return null;

  // ---- Strip site-name prefix from og:title ----
  // Many SPA news sites (farsnews.ir) prepend "fars | " to og:title. Drop it
  // so the imported title is just the headline.
  title = stripSitePrefix(title);

  // ---- Cover image ----
  let coverImage: string | undefined;
  if (selectors.imageSelector) {
    const el = $(selectors.imageSelector).first();
    coverImage =
      el.attr("src") || el.attr("data-src") || el.attr("content") || undefined;
  }
  if (!coverImage) {
    coverImage = $('meta[property="og:image"]').attr("content") || undefined;
  }
  if (!coverImage) {
    coverImage =
      $("article img, .article img").first().attr("src") || undefined;
  }
  if (coverImage) coverImage = resolveUrl(coverImage, res.finalUrl);

  // ---- Date ----
  let publishedAt: Date | undefined;
  if (selectors.dateSelector) {
    const el = $(selectors.dateSelector).first();
    const dt = el.attr("datetime") || el.attr("content") || el.text();
    if (dt) {
      const d = new Date(cleanText(dt));
      if (!isNaN(d.getTime())) publishedAt = d;
    }
  }
  if (!publishedAt) {
    const dt =
      $('meta[property="article:published_time"]').attr("content") ||
      $("time[datetime]").first().attr("datetime");
    if (dt) {
      const d = new Date(dt);
      if (!isNaN(d.getTime())) publishedAt = d;
    }
  }

  // ---- Category ----
  let category: string | undefined;
  if (selectors.categorySelector) {
    category =
      cleanText($(selectors.categorySelector).first().text()) || undefined;
  }
  if (!category) {
    category =
      $('meta[property="article:section"]').attr("content") || undefined;
  }

  // ---- Excerpt ----
  let excerpt = cleanText(
    $('meta[name="description"], meta[property="og:description"]')
      .first()
      .attr("content") || "",
  );
  if (!excerpt) {
    excerpt = rawText.slice(0, 200).trim() + (rawText.length > 200 ? "…" : "");
  }

  // ---- Author ----
  const author =
    $('meta[name="author"], meta[property="article:author"]')
      .first()
      .attr("content") || undefined;

  return {
    url,
    title: title.slice(0, 500),
    excerpt: excerpt.slice(0, 500),
    contentHtml: bodyHtml,
    coverImage,
    videoUrl,
    videoHost,
    publishedAt,
    category,
    author,
    isOgFallback: usedOgFallback,
  };
}

function cleanText(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .replace(/\u200c/g, "\u200c")
    .trim();
}

/** Escape HTML special characters for safe insertion into a <p> tag. */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Strip a leading "SiteName | " or "SiteName - " prefix from a title.
 * Sites like farsnews.ir expose og:title as "fars | <headline>". When we copy
 * the title to our site we want just the headline, never the source prefix.
 */
function stripSitePrefix(title: string): string {
  // "fars | headline"  →  "headline"
  let t = title.replace(
    /^[A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF _.&-]*\s*[\|\-–—]\s+/u,
    (m) => {
      // only strip if the prefix is short (1-15 chars) — a real headline can
      // contain " | " too, but a source-name prefix is short.
      return m.trim().length <= 18 ? "" : m;
    },
  );
  return t.trim();
}

function resolveUrl(src: string, base: string): string {
  try {
    return new URL(src, base).toString();
  } catch {
    return src;
  }
}

/**
 * Extract the first usable embedded video URL from the page.
 * Priority:
 *   1. <meta property="og:video" content="...">  (also og:video:url, og:video:secure_url)
 *   2. <video src="..."> or <video><source src="...">
 *   3. <iframe src="..."> (YouTube / Aparat / Vimeo / direct mp4 in iframe)
 * Returns the absolute URL plus a host label, or undefined when no video is found.
 */
function extractVideo(
  $: cheerio.CheerioAPI,
  base: string,
):
  | { url: string; host: "youtube" | "aparat" | "vimeo" | "direct" | "other" }
  | undefined {
  // 1) Open Graph video meta tags
  const ogSources = [
    $('meta[property="og:video:secure_url"]').attr("content"),
    $('meta[property="og:video:url"]').attr("content"),
    $('meta[property="og:video"]').attr("content"),
  ].filter(Boolean) as string[];
  for (const src of ogSources) {
    const v = classifyVideo(src, base);
    if (v) return v;
  }

  // 2) <video> element
  const videoEl = $("video").first();
  if (videoEl.length) {
    const src =
      videoEl.attr("src") || videoEl.find("source").first().attr("src");
    if (src) {
      const v = classifyVideo(src, base);
      if (v) return v;
    }
  }

  // 3) <iframe> (embedded players)
  const iframes = $("iframe").toArray();
  for (const el of iframes) {
    const src = $(el).attr("src");
    if (!src) continue;
    // only consider iframes that look like video embeds
    const lower = src.toLowerCase();
    if (
      lower.includes("youtube.com") ||
      lower.includes("youtu.be") ||
      lower.includes("aparat.com") ||
      lower.includes("aparat/") ||
      lower.includes("vimeo.com") ||
      lower.endsWith(".mp4") ||
      lower.includes(".mp4?")
    ) {
      const v = classifyVideo(src, base);
      if (v) return v;
    }
  }
  return undefined;
}

/** Resolve, validate and classify a candidate video URL. */
function classifyVideo(
  src: string,
  base: string,
):
  | { url: string; host: "youtube" | "aparat" | "vimeo" | "direct" | "other" }
  | undefined {
  let abs: string;
  try {
    abs = new URL(src, base).toString();
  } catch {
    return undefined;
  }
  const u = new URL(abs);
  const h = u.hostname.toLowerCase();
  if (h.includes("youtube.com") || h.includes("youtu.be")) {
    return { url: abs, host: "youtube" };
  }
  if (h.includes("aparat.com") || h.includes("aparat")) {
    return { url: abs, host: "aparat" };
  }
  if (h.includes("vimeo.com")) {
    return { url: abs, host: "vimeo" };
  }
  // direct mp4 (anywhere)
  if (
    abs.toLowerCase().endsWith(".mp4") ||
    abs.toLowerCase().includes(".mp4?")
  ) {
    return { url: abs, host: "direct" };
  }
  // other — return as-is so the admin can review, but only if it has a video-ish path
  if (u.pathname.toLowerCase().match(/\.(mp4|webm|mov|m3u8)(\?|$)/)) {
    return { url: abs, host: "direct" };
  }
  return undefined;
}
