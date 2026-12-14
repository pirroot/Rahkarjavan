"use client";

/**
 * /diag — Translation diagnostic page.
 *
 * A standalone page that pokes at Google Translate from the visitor's
 * browser and reports exactly what is going wrong. Open it on the
 * production server (e.g. https://yoursite.ir/diag) to find out whether
 * the translation failure is:
 *   - a CSP block (old build still deployed),
 *   - Google being network-blocked by the user's ISP (filter),
 *   - an ad-blocker / extension,
 *   - the widget script loading but failing to initialise.
 *
 * No styling dependencies — pure inline styles so it renders even if the
 * rest of the app fails to load.
 */

import { useEffect, useState } from "react";

type Status = "pending" | "ok" | "fail" | "checking";
interface Check {
  id: string;
  label: string;
  status: Status;
  detail: string;
  ms?: number;
}

const GOOGLE_HOSTS = [
  "https://translate.google.com",
  "https://translate.googleusercontent.com",
  "https://translate.googleapis.com",
  "https://www.google.com",
];

export default function DiagPage() {
  const [checks, setChecks] = useState<Check[]>([]);
  const [csp, setCsp] = useState<string>("");
  const [userAgent, setUserAgent] = useState<string>("");
  const [started, setStarted] = useState(false);

  const update = (id: string, patch: Partial<Check>) =>
    setChecks((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    );

  useEffect(() => {
    // Read meta info from the document
    setUserAgent(navigator.userAgent);
    // CSP is not directly readable from JS, but we can infer from the
    // response headers via fetch of the page itself.
    fetch(window.location.href, { method: "GET" })
      .then((r) => {
        const cspHeader = r.headers.get("content-security-policy") || "";
        setCsp(cspHeader || "(none — CSP not set on this response)");
      })
      .catch(() => setCsp("(could not read headers)"));
  }, []);

  const runChecks = async () => {
    setStarted(true);
    const initial: Check[] = [
      {
        id: "net-translate",
        label: "اتصال به translate.google.com",
        status: "checking",
        detail: "...",
      },
      {
        id: "net-usercontent",
        label: "اتصال به translate.googleusercontent.com",
        status: "checking",
        detail: "...",
      },
      {
        id: "net-apis",
        label: "اتصال به translate.googleapis.com",
        status: "checking",
        detail: "...",
      },
      {
        id: "net-www",
        label: "اتصال به www.google.com",
        status: "checking",
        detail: "...",
      },
      {
        id: "script-load",
        label: "لود اسکریپت element.js",
        status: "checking",
        detail: "...",
      },
      {
        id: "widget-init",
        label: "راه‌اندازی TranslateElement",
        status: "checking",
        detail: "...",
      },
      {
        id: "cookie-set",
        label: "نوشتن googtrans cookie",
        status: "checking",
        detail: "...",
      },
    ];
    setChecks(initial);

    // 1-4) Network reachability — use Image() to avoid CORS, just to
    // see if we can reach the host at all. A successful (even 404) load
    // means DNS + TCP + TLS work; an error means network block.
    for (let i = 0; i < GOOGLE_HOSTS.length; i++) {
      const host = GOOGLE_HOSTS[i];
      const id = ["net-translate", "net-usercontent", "net-apis", "net-www"][i];
      const start = performance.now();
      const img = new Image();
      const timeout = new Promise<{ ok: boolean; ms: number; err?: string }>(
        (resolve) => {
          const t = setTimeout(() => {
            resolve({
              ok: false,
              ms: performance.now() - start,
              err: "timeout (8s)",
            });
          }, 8000);
          img.onload = () => {
            clearTimeout(t);
            resolve({ ok: true, ms: performance.now() - start });
          };
          img.onerror = () => {
            clearTimeout(t);
            // onerror can mean 404 (host reachable) OR network block.
            // We can't tell them apart from Image(), so we do a fetch
            // HEAD as a second check.
            resolve({
              ok: false,
              ms: performance.now() - start,
              err: "image load error",
            });
          };
        },
      );
      img.src = `${host}/favicon.ico?_=${Date.now()}`;
      const res = await timeout;
      if (res.ok || res.err === "image load error") {
        // try a fetch to disambiguate
        try {
          const r = await fetch(`${host}/favicon.ico`, {
            method: "HEAD",
            mode: "no-cors",
          });
          update(id, {
            status: "ok",
            detail: `host reachable (HTTP ${r.status || "opaque"}, ${Math.round(res.ms)}ms)`,
            ms: res.ms,
          });
        } catch (e: any) {
          update(id, {
            status: "fail",
            detail: `${res.err} — احتمالاً فیلتر/بلاک شبکه (network blocked by ISP)`,
            ms: res.ms,
          });
        }
      } else {
        update(id, {
          status: "fail",
          detail: `${res.err} — فیلتر/بلاک شبکه`,
          ms: res.ms,
        });
      }
    }

    // 5) Load the actual element.js script
    const scriptStart = performance.now();
    const scriptPromise = new Promise<{
      ok: boolean;
      ms: number;
      err?: string;
    }>((resolve) => {
      const s = document.createElement("script");
      s.src =
        "https://translate.google.com/translate_a/element.js?cb=__rjGtDiagCb";
      const t = setTimeout(() => {
        resolve({
          ok: false,
          ms: performance.now() - scriptStart,
          err: "script load timeout (10s)",
        });
      }, 10000);
      s.onload = () => {
        clearTimeout(t);
        resolve({ ok: true, ms: performance.now() - scriptStart });
      };
      s.onerror = () => {
        clearTimeout(t);
        resolve({
          ok: false,
          ms: performance.now() - scriptStart,
          err: "script.onerror (CSP block یا network fail)",
        });
      };
      document.head.appendChild(s);
    });
    const scriptRes = await scriptPromise;
    update("script-load", {
      status: scriptRes.ok ? "ok" : "fail",
      detail: scriptRes.ok
        ? `script loaded in ${Math.round(scriptRes.ms)}ms`
        : `${scriptRes.err} — این یعنی CSP یا شبکه بلاک می‌کنه`,
      ms: scriptRes.ms,
    });

    // 6) Widget init
    const initPromise = new Promise<{ ok: boolean; ms: number; err?: string }>(
      (resolve) => {
        const t = setTimeout(() => {
          resolve({
            ok: false,
            ms: 5000,
            err: "google.translate.TranslateElement never appeared (5s)",
          });
        }, 5000);
        const check = () => {
          if ((window as any).google?.translate?.TranslateElement) {
            clearTimeout(t);
            try {
              // Create a hidden container
              const div = document.createElement("div");
              div.id = "__rj_gt_diag";
              div.style.position = "absolute";
              div.style.left = "-9999px";
              div.style.top = "-9999px";
              div.style.width = "1px";
              div.style.height = "1px";
              div.style.overflow = "hidden";
              document.body.appendChild(div);
              new (window as any).google.translate.TranslateElement(
                {
                  pageLanguage: "fa",
                  includedLanguages: "en",
                  autoDisplay: false,
                },
                "__rj_gt_diag",
              );
              resolve({ ok: true, ms: 0 });
            } catch (e: any) {
              resolve({ ok: false, ms: 0, err: `init threw: ${e.message}` });
            }
          } else {
            setTimeout(check, 200);
          }
        };
        check();
      },
    );
    const initRes = await initPromise;
    update("widget-init", {
      status: initRes.ok ? "ok" : "fail",
      detail: initRes.ok ? "TranslateElement initialised OK" : `${initRes.err}`,
      ms: initRes.ms,
    });

    // 7) Cookie write
    try {
      document.cookie = "googtrans=/fa/en;path=/;max-age=60";
      const ok = document.cookie.includes("googtrans=/fa/en");
      update("cookie-set", {
        status: ok ? "ok" : "fail",
        detail: ok
          ? "cookie written + read back OK"
          : "cookie not persisted (incognito?)",
      });
      // clean up
      document.cookie = "googtrans=;path=/;max-age=0";
    } catch (e: any) {
      update("cookie-set", { status: "fail", detail: `error: ${e.message}` });
    }
  };

  const statusColor = (s: Status) =>
    s === "ok"
      ? "#16a34a"
      : s === "fail"
        ? "#dc2626"
        : s === "checking"
          ? "#2563eb"
          : "#6b7280";
  const statusLabel = (s: Status) =>
    s === "ok"
      ? "✓ OK"
      : s === "fail"
        ? "✗ FAIL"
        : s === "checking"
          ? "… در حال بررسی"
          : "— pending";

  return (
    <div
      style={{
        fontFamily: "Tahoma, sans-serif",
        direction: "rtl",
        padding: "20px",
        maxWidth: "900px",
        margin: "0 auto",
        color: "#1f2937",
        lineHeight: 1.7,
      }}
    >
      <h1 style={{ fontSize: "24px", marginBottom: "8px" }}>
        🔍 تشخیص وضعیت ترجمه‌ی گوگل
      </h1>
      <p style={{ fontSize: "13px", color: "#6b7280", marginBottom: "20px" }}>
        این صفحه از مرورگر شما به سرویس‌های گوگل متصل می‌شود و گزارش می‌دهد کجا
        مشکل وجود دارد. نتیجه‌ی هر تست را ببینید تا بدانید مشکل از فیلتر، CSP یا
        چیز دیگری است.
      </p>

      <button
        onClick={runChecks}
        disabled={started && checks.some((c) => c.status === "checking")}
        style={{
          padding: "10px 20px",
          fontSize: "15px",
          fontWeight: "bold",
          background: "#2563eb",
          color: "white",
          border: "none",
          borderRadius: "8px",
          cursor: "pointer",
          marginBottom: "24px",
        }}
      >
        {started && checks.some((c) => c.status === "checking")
          ? "… در حال اجرا"
          : "▶ اجرای تست‌ها"}
      </button>

      <div style={{ marginBottom: "24px" }}>
        <h2 style={{ fontSize: "16px", marginBottom: "10px" }}>
          نتیجه‌ی تست‌ها
        </h2>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: "13px",
          }}
        >
          <thead>
            <tr style={{ background: "#f3f4f6" }}>
              <th
                style={{
                  padding: "8px",
                  textAlign: "right",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                تست
              </th>
              <th
                style={{
                  padding: "8px",
                  textAlign: "right",
                  borderBottom: "1px solid #e5e7eb",
                  width: "120px",
                }}
              >
                وضعیت
              </th>
              <th
                style={{
                  padding: "8px",
                  textAlign: "right",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                جزئیات
              </th>
            </tr>
          </thead>
          <tbody>
            {checks.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  style={{
                    padding: "12px",
                    color: "#9ca3af",
                    textAlign: "center",
                  }}
                >
                  روی «اجرای تست‌ها» کلیک کنید.
                </td>
              </tr>
            ) : (
              checks.map((c) => (
                <tr key={c.id}>
                  <td
                    style={{
                      padding: "8px",
                      borderBottom: "1px solid #f3f4f6",
                      fontWeight: 500,
                    }}
                  >
                    {c.label}
                  </td>
                  <td
                    style={{
                      padding: "8px",
                      borderBottom: "1px solid #f3f4f6",
                      color: statusColor(c.status),
                      fontWeight: "bold",
                    }}
                  >
                    {statusLabel(c.status)}
                  </td>
                  <td
                    style={{
                      padding: "8px",
                      borderBottom: "1px solid #f3f4f6",
                      color: "#4b5563",
                    }}
                  >
                    {c.detail}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div
        style={{
          marginBottom: "24px",
          background: "#fef3c7",
          padding: "12px 16px",
          borderRadius: "8px",
          fontSize: "13px",
        }}
      >
        <strong>📖 تفسیر نتایج:</strong>
        <ul style={{ marginTop: "8px", paddingRight: "20px" }}>
          <li>
            اگه <strong>اتصال به گوگل</strong> همه FAIL شد → گوگل از سمت کاربر
            فیلتره (نیاز به VPN)
          </li>
          <li>
            اگه اتصال OK ولی <strong>لود اسکریپت</strong> FAIL شد → CSP هنوز
            بلاک می‌کنه (نسخه‌ی قدیمی روی سرور، باید دوباره build کنی)
          </li>
          <li>
            اگه همه OK ولی <strong>راه‌اندازی widget</strong> FAIL شد → مشکل
            داخلی widget
          </li>
          <li>
            اگه همه OK بود ولی هنوز ترجمه نمی‌شه → مشکل از کوکی یا hash route
            است
          </li>
        </ul>
      </div>

      <div style={{ marginBottom: "16px" }}>
        <h2 style={{ fontSize: "14px", marginBottom: "6px" }}>
          CSP header این صفحه:
        </h2>
        <pre
          style={{
            background: "#f9fafb",
            padding: "10px",
            borderRadius: "6px",
            fontSize: "11px",
            overflow: "auto",
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
          }}
        >
          {csp}
        </pre>
      </div>

      <div>
        <h2 style={{ fontSize: "14px", marginBottom: "6px" }}>User-Agent:</h2>
        <pre
          style={{
            background: "#f9fafb",
            padding: "10px",
            borderRadius: "6px",
            fontSize: "11px",
            overflow: "auto",
            whiteSpace: "pre-wrap",
          }}
        >
          {userAgent}
        </pre>
      </div>

      <p style={{ marginTop: "24px", fontSize: "11px", color: "#9ca3af" }}>
        راهکار جوان — صفحه‌ی تشخیص ترجمه. این صفحه فقط برای دیباگ است و در
        نسخه‌ی نهایی نیازی به آن نیست.
      </p>
    </div>
  );
}
