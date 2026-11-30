import dns from "node:dns";
import {
  GoogleCalendarTokens,
  readIntegrationStore,
  writeIntegrationStore,
} from "@/lib/store/integrationStore";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore
}

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
].join(" ");

export type GoogleCalendarStatus = {
  oauthConfigured: boolean;
  connected: boolean;
  email?: string;
  redirectUri: string;
};

export type CalendarEventItem = {
  id: string;
  summary: string;
  description?: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
};

function getOAuthCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    `${baseUrl}/api/integrations/google/callback`;

  return { clientId, clientSecret, redirectUri };
}

export async function getGoogleCalendarStatus(): Promise<GoogleCalendarStatus> {
  const { clientId, clientSecret, redirectUri } = getOAuthCredentials();
  const store = await readIntegrationStore();
  return {
    oauthConfigured: Boolean(clientId && clientSecret),
    connected: Boolean(store.googleCalendar?.accessToken),
    email: store.googleCalendar?.email,
    redirectUri,
  };
}

export function buildGoogleAuthUrl(): { ok: boolean; url?: string; error?: string } {
  const { clientId, clientSecret, redirectUri } = getOAuthCredentials();
  if (!clientId || !clientSecret) {
    return {
      ok: false,
      error: "GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum diisi di app/.env.local.",
    };
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
  });

  return { ok: true, url: `${GOOGLE_AUTH_URL}?${params.toString()}` };
}

export async function exchangeGoogleCode(
  code: string,
): Promise<{ ok: boolean; email?: string; error?: string }> {
  const { clientId, clientSecret, redirectUri } = getOAuthCredentials();
  if (!clientId || !clientSecret) {
    return { ok: false, error: "OAuth credentials missing" };
  }

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15000),
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !data.access_token) {
    return {
      ok: false,
      error: data.error_description || data.error || `Token HTTP ${res.status}`,
    };
  }

  // Fetch primary calendar ID (usually the Google account email)
  let email: string | undefined;
  try {
    const calRes = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary`, {
      headers: { Authorization: `Bearer ${data.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (calRes.ok) {
      const calData = (await calRes.json()) as { id?: string };
      email = calData.id;
    }
  } catch {
    // Optional metadata
  }

  const store = await readIntegrationStore();
  const prevRefresh = store.googleCalendar?.refreshToken;
  const tokens: GoogleCalendarTokens = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || prevRefresh,
    expiresAt: data.expires_in ? Date.now() + (data.expires_in - 60) * 1000 : undefined,
    scope: data.scope,
    email,
    connectedAt: new Date().toISOString(),
  };

  store.googleCalendar = tokens;
  await writeIntegrationStore(store);

  return { ok: true, email };
}

export async function getValidGoogleAccessToken(): Promise<{
  ok: boolean;
  accessToken?: string;
  error?: string;
}> {
  const store = await readIntegrationStore();
  const tokens = store.googleCalendar;
  if (!tokens?.accessToken) {
    return {
      ok: false,
      error:
        "Google Calendar belum terhubung. Buka tab '🔌 Koneksi' di Room Chat Hidayati lalu klik 'Hubungkan Google Calendar'.",
    };
  }

  if (!tokens.expiresAt || Date.now() < tokens.expiresAt) {
    return { ok: true, accessToken: tokens.accessToken };
  }

  // Refresh expired access token automatically
  const { clientId, clientSecret } = getOAuthCredentials();
  if (!tokens.refreshToken || !clientId || !clientSecret) {
    return {
      ok: false,
      error:
        "Sesi Google Calendar habis. Silakan klik 'Hubungkan Ulang' di tab Koneksi.",
    };
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: tokens.refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    return {
      ok: false,
      error: data.error_description || "Gagal refresh token Google Calendar.",
    };
  }

  store.googleCalendar = {
    ...tokens,
    accessToken: data.access_token,
    expiresAt: data.expires_in ? Date.now() + (data.expires_in - 60) * 1000 : undefined,
  };
  await writeIntegrationStore(store);
  return { ok: true, accessToken: data.access_token };
}

export async function listGoogleCalendarEvents(params?: {
  daysAhead?: number;
  maxResults?: number;
}): Promise<{ ok: boolean; events?: CalendarEventItem[]; error?: string }> {
  const auth = await getValidGoogleAccessToken();
  if (!auth.ok || !auth.accessToken) {
    return { ok: false, error: auth.error };
  }

  const daysAhead = Math.min(Math.max(params?.daysAhead ?? 7, 1), 30);
  const maxResults = Math.min(Math.max(params?.maxResults ?? 15, 1), 30);
  const timeMin = new Date().toISOString();
  const timeMax = new Date(Date.now() + daysAhead * 24 * 3600_000).toISOString();

  const url = `${GOOGLE_CALENDAR_API}/calendars/primary/events?${new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: String(maxResults),
  }).toString()}`;

  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${auth.accessToken}` },
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      items?: Array<{
        id?: string;
        summary?: string;
        description?: string;
        location?: string;
        htmlLink?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
      }>;
      error?: { message?: string };
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error?.message || `Google Calendar HTTP ${res.status}`,
      };
    }

    const events: CalendarEventItem[] = (data.items ?? []).map((item) => ({
      id: item.id || "",
      summary: item.summary || "(Tanpa judul)",
      description: item.description,
      location: item.location,
      htmlLink: item.htmlLink,
      start: item.start?.dateTime || item.start?.date || "",
      end: item.end?.dateTime || item.end?.date || "",
    }));

    return { ok: true, events };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Google Calendar network error",
    };
  }
}

function ensureWibIso(input: string): string {
  const trimmed = input.trim();
  // Already has timezone offset (Z or +HH:MM / -HH:MM)
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  // Format YYYY-MM-DDTHH:mm or YYYY-MM-DD HH:mm
  const normalized = trimmed.replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)) {
    return `${normalized}:00+07:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(normalized)) {
    return `${normalized}+07:00`;
  }
  return trimmed;
}

export async function createGoogleCalendarEvent(params: {
  summary: string;
  startIso: string;
  endIso?: string;
  description?: string;
  location?: string;
  attendees?: string[];
}): Promise<{
  ok: boolean;
  event?: CalendarEventItem;
  error?: string;
}> {
  const auth = await getValidGoogleAccessToken();
  if (!auth.ok || !auth.accessToken) {
    return { ok: false, error: auth.error };
  }

  const startStr = ensureWibIso(params.startIso);
  const startMs = Date.parse(startStr);
  const endStr = params.endIso
    ? ensureWibIso(params.endIso)
    : Number.isFinite(startMs)
      ? new Date(startMs + 60 * 60_000).toISOString()
      : startStr;

  const payload: Record<string, unknown> = {
    summary: params.summary,
    description: params.description || "Dijadwalkan oleh Hidayati · MyAgents HQ",
    location: params.location,
    start: { dateTime: startStr, timeZone: "Asia/Jakarta" },
    end: { dateTime: endStr, timeZone: "Asia/Jakarta" },
  };

  if (params.attendees && params.attendees.length > 0) {
    payload.attendees = params.attendees
      .map((e) => e.trim())
      .filter((e) => e.includes("@"))
      .map((email) => ({ email }));
  }

  try {
    const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.accessToken}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      error?: { message?: string };
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error?.message || `Google Calendar HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      event: {
        id: data.id || "",
        summary: data.summary || params.summary,
        description: data.description,
        location: data.location,
        htmlLink: data.htmlLink,
        start: data.start?.dateTime || data.start?.date || startStr,
        end: data.end?.dateTime || data.end?.date || endStr,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Google Calendar network error",
    };
  }
}

export async function disconnectGoogleCalendar(): Promise<void> {
  const store = await readIntegrationStore();
  delete store.googleCalendar;
  await writeIntegrationStore(store);
}
