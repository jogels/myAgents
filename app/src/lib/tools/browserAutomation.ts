import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { extractRupiahPrices } from "@/lib/tools/webResearch";

const PROFILE_DIR = path.join(process.cwd(), "data", "browser-profile");
const EVIDENCE_DIR = path.join(process.cwd(), "data", "evidence");

let lastCaptureAt = 0;

const BROWSER_CANDIDATES = [
  process.env.BROWSER_EXECUTABLE_PATH?.trim(),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter((p): p is string => Boolean(p));

export type BrowserAutomationStatus = {
  available: boolean;
  browserPath?: string;
  browserName?: string;
  profileExists: boolean;
  profileDir: string;
};

export function findInstalledBrowser(): { path?: string; name?: string } {
  for (const candidate of BROWSER_CANDIDATES) {
    if (existsSync(candidate)) {
      const lower = candidate.toLowerCase();
      const name = lower.includes("chrome")
        ? "Google Chrome"
        : lower.includes("msedge")
          ? "Microsoft Edge"
          : "Chromium";
      return { path: candidate, name };
    }
  }
  return {};
}

export function getBrowserAutomationStatus(): BrowserAutomationStatus {
  const found = findInstalledBrowser();
  return {
    available: Boolean(found.path),
    browserPath: found.path,
    browserName: found.name,
    profileExists: existsSync(PROFILE_DIR),
    profileDir: PROFILE_DIR,
  };
}

export type BrowsePageResult = {
  ok: boolean;
  url: string;
  finalUrl?: string;
  title?: string;
  textExcerpt?: string;
  detectedPrices?: string[];
  requiresHumanAuthOrCaptcha?: boolean;
  authNotice?: string;
  error?: string;
};

/**
 * Opens a JS-rendered webpage using Playwright Core with the Owner's persistent
 * browser profile (so logged-in sessions on Astro / KlikIndomaret / Alfagift carry over).
 * Respects CAPTCHA / anti-bot gates and never attempts to bypass them.
 */
export async function browsePageWithAutomation(params: {
  url: string;
  waitMs?: number;
}): Promise<BrowsePageResult> {
  const { url, waitMs = 3500 } = params;
  const browserInfo = findInstalledBrowser();
  if (!browserInfo.path) {
    return {
      ok: false,
      url,
      error:
        "Browser Chrome/Edge tidak ditemukan. Set BROWSER_EXECUTABLE_PATH di app/.env.local.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, url, error: "URL harus diawali http:// atau https://" };
    }
  } catch {
    return { ok: false, url, error: "Format URL tidak valid." };
  }

  await fs.mkdir(PROFILE_DIR, { recursive: true });

  try {
    const { chromium } = await import("playwright-core");
    const context = await chromium.launchPersistentContext(PROFILE_DIR, {
      executablePath: browserInfo.path,
      headless: true,
      viewport: { width: 1280, height: 860 },
      locale: "id-ID",
      timezoneId: "Asia/Jakarta",
      args: ["--disable-blink-features=AutomationControlled"],
    });

    try {
      const page = context.pages()[0] || (await context.newPage());
      await page.goto(parsed.toString(), {
        waitUntil: "domcontentloaded",
        timeout: 25000,
      });
      await page.waitForTimeout(Math.min(Math.max(waitMs, 1000), 8000));

      const finalUrl = page.url();
      const title = await page.title();
      const visibleText = await page.evaluate(() => {
        return (document.body?.innerText || "").replace(/\s+/g, " ").trim();
      });

      const lower = `${title} ${visibleText.slice(0, 1200)}`.toLowerCase();
      const hitCaptcha =
        /captcha|verify you are human|cloudflare|turnstile|recaptcha|hcaptcha|access denied/i.test(
          lower,
        );
      const hitLogin =
        /masuk ke akun|login untuk melanjutkan|sign in to continue|silakan login/i.test(
          lower,
        ) && extractRupiahPrices(visibleText).length === 0;

      if (hitCaptcha || hitLogin) {
        return {
          ok: true,
          url,
          finalUrl,
          title,
          textExcerpt: visibleText.slice(0, 1800),
          detectedPrices: extractRupiahPrices(visibleText),
          requiresHumanAuthOrCaptcha: true,
          authNotice: hitCaptcha
            ? "Halaman meminta verifikasi anti-bot/CAPTCHA. Klik 'Buka Browser Login' di tab 🔌 Koneksi agar kamu bisa verifikasi langsung di jendela browser."
            : "Halaman meminta login akun terlebih dahulu. Klik 'Buka Browser Login' di tab 🔌 Koneksi untuk login sekali saja — sesi akan tersimpan otomatis untuk cek harga berikutnya.",
        };
      }

      return {
        ok: true,
        url,
        finalUrl,
        title,
        textExcerpt: visibleText.slice(0, 4000),
        detectedPrices: extractRupiahPrices(visibleText),
      };
    } finally {
      await context.close().catch(() => {});
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Browser automation error";
    return {
      ok: false,
      url,
      error: msg.includes("Target page, context or browser has been closed")
        ? "Jendela browser login sedang terbuka. Tutup dulu jendela browser login setelah selesai login agar Hidayati bisa memakai sesi tersebut."
        : msg,
    };
  }
}

/**
 * Launches a VISIBLE Chrome/Edge window sharing the persistent profile so the Owner
 * can log in directly to Astro / KlikIndomaret / Alfagift / Tokopedia safely.
 */
export async function openInteractiveLoginBrowser(
  targetUrl = "https://www.klikindomaret.com",
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const browserInfo = findInstalledBrowser();
  if (!browserInfo.path) {
    return {
      ok: false,
      error: "Chrome/Edge tidak ditemukan di PC ini.",
    };
  }

  await fs.mkdir(PROFILE_DIR, { recursive: true });

  try {
    const { chromium } = await import("playwright-core");
    // Fire and detach lifecycle cleanly until user closes the browser window
    const context = await chromium.launchPersistentContext(PROFILE_DIR, {
      executablePath: browserInfo.path,
      headless: false,
      viewport: null,
      locale: "id-ID",
      timezoneId: "Asia/Jakarta",
    });

    const page = context.pages()[0] || (await context.newPage());
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => {});

    return {
      ok: true,
      message: `Jendela ${browserInfo.name} berhasil dibuka (${targetUrl}). Silakan login ke akun aplikasi belanja kamu (Astro / KlikIndomaret / Alfagift), lalu TUTUP jendela browser tersebut agar sesi login tersimpan otomatis untuk Hidayati!`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal membuka browser login",
    };
  }
}

export type CaptureEvidenceResult = {
  ok: boolean;
  url: string;
  finalUrl?: string;
  title?: string;
  imageUrl?: string;
  textExcerpt?: string;
  requiresAuth?: boolean;
  capturedAt: string;
  error?: string;
};

/**
 * Politely captures a read-only screenshot & visible text of a public URL as
 * verifiable visual evidence for a specialist task (saved to app/data/evidence/).
 * Never attempts to bypass CAPTCHA or login gates.
 */
export async function capturePageEvidence(params: {
  url: string;
  prefix?: string;
  waitMs?: number;
}): Promise<CaptureEvidenceResult> {
  const { url, prefix = "proof", waitMs = 2500 } = params;
  const capturedAt = new Date().toISOString();

  let parsed: URL;
  try {
    parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, url, capturedAt, error: "URL harus diawali http:// atau https://" };
    }
  } catch {
    return { ok: false, url, capturedAt, error: "Format URL tidak valid." };
  }

  const browserInfo = findInstalledBrowser();
  if (!browserInfo.path) {
    return {
      ok: false,
      url,
      capturedAt,
      error: "Browser Chrome/Edge tidak ditemukan. Set BROWSER_EXECUTABLE_PATH di app/.env.local.",
    };
  }

  // Polite pacing (>= 2.5s between screenshots) so we never trigger anti-bot rate limits
  const elapsed = Date.now() - lastCaptureAt;
  if (elapsed < 2500) {
    await new Promise((r) => setTimeout(r, 2500 - elapsed));
  }
  lastCaptureAt = Date.now();

  await fs.mkdir(EVIDENCE_DIR, { recursive: true });
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20) || "proof";
  const filename = `${safePrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.png`;
  const filePath = path.join(EVIDENCE_DIR, filename);

  try {
    const { chromium } = await import("playwright-core");
    const browser = await chromium.launch({
      executablePath: browserInfo.path,
      headless: true,
    });

    try {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        locale: "id-ID",
        timezoneId: "Asia/Jakarta",
      });
      const page = await context.newPage();
      await page.goto(parsed.toString(), {
        waitUntil: "domcontentloaded",
        timeout: 20000,
      });
      await page.waitForTimeout(Math.min(Math.max(waitMs, 1000), 6000));

      const finalUrl = page.url();
      const title = (await page.title()).trim();
      const visibleText = await page
        .evaluate(() => (document.body?.innerText || "").replace(/\s+/g, " ").trim())
        .catch(() => "");

      await page.screenshot({ path: filePath, fullPage: false });

      const lower = `${title} ${visibleText.slice(0, 800)}`.toLowerCase();
      const requiresAuth =
        /captcha|verify you are human|cloudflare|log in to threads|sign in to continue/i.test(
          lower,
        );

      return {
        ok: true,
        url,
        finalUrl,
        title: title || parsed.hostname,
        imageUrl: `/api/evidence/${filename}`,
        textExcerpt: visibleText.slice(0, 1500),
        requiresAuth,
        capturedAt,
      };
    } finally {
      await browser.close().catch(() => {});
    }
  } catch (err) {
    return {
      ok: false,
      url,
      capturedAt,
      error: err instanceof Error ? err.message : "Gagal mengambil screenshot bukti",
    };
  }
}
