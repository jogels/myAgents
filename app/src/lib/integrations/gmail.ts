import { getValidGoogleAccessToken } from "@/lib/integrations/googleCalendar";

const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

export type GmailSummaryItem = {
  id: string;
  from: string;
  subject: string;
  date: string;
  snippet: string;
};

export async function listRecentGmailMessages(
  maxResults = 5,
): Promise<{ ok: boolean; messages?: GmailSummaryItem[]; error?: string }> {
  const auth = await getValidGoogleAccessToken();
  if (!auth.ok || !auth.accessToken) {
    return { ok: false, error: auth.error };
  }

  const limit = Math.min(Math.max(maxResults, 1), 10);
  try {
    const listRes = await fetch(
      `${GMAIL_API}/messages?maxResults=${limit}&q=in:inbox`,
      {
        headers: { Authorization: `Bearer ${auth.accessToken}` },
        signal: AbortSignal.timeout(15000),
      },
    );
    const listData = (await listRes.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };
    if (!listRes.ok) {
      return {
        ok: false,
        error: listData.error?.message || `Gmail HTTP ${listRes.status}`,
      };
    }

    const ids = (listData.messages ?? [])
      .map((m) => m.id)
      .filter((id): id is string => Boolean(id));

    const items = await Promise.all(
      ids.map(async (id) => {
        const res = await fetch(
          `${GMAIL_API}/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
          {
            headers: { Authorization: `Bearer ${auth.accessToken}` },
            signal: AbortSignal.timeout(12000),
          },
        );
        const detail = (await res.json().catch(() => ({}))) as {
          snippet?: string;
          payload?: { headers?: Array<{ name?: string; value?: string }> };
        };
        const headers = detail.payload?.headers ?? [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || "";
        return {
          id,
          from: getHeader("From"),
          subject: getHeader("Subject") || "(Tanpa subjek)",
          date: getHeader("Date"),
          snippet: (detail.snippet || "").slice(0, 180),
        };
      }),
    );

    return { ok: true, messages: items };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gmail network error",
    };
  }
}

export async function createGmailDraft(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ ok: boolean; draftId?: string; error?: string }> {
  const auth = await getValidGoogleAccessToken();
  if (!auth.ok || !auth.accessToken) {
    return { ok: false, error: auth.error };
  }

  const rawEmail = [
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    params.body,
  ].join("\r\n");

  const encoded = Buffer.from(rawEmail, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  try {
    const res = await fetch(`${GMAIL_API}/drafts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.accessToken}`,
      },
      body: JSON.stringify({ message: { raw: encoded } }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error?.message || `Gmail Draft HTTP ${res.status}`,
      };
    }
    return { ok: true, draftId: data.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gmail draft error",
    };
  }
}
