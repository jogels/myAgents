export type WhatsAppMode = "meta_cloud" | "fonnte" | "custom_gateway" | "none";

export type WhatsAppStatus = {
  configured: boolean;
  mode: WhatsAppMode;
  defaultRecipient?: string;
};

export function getWhatsAppStatus(): WhatsAppStatus {
  const defaultRecipient = process.env.WHATSAPP_DEFAULT_TO?.trim() || undefined;

  if (
    process.env.WHATSAPP_META_TOKEN?.trim() &&
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  ) {
    return { configured: true, mode: "meta_cloud", defaultRecipient };
  }
  if (process.env.FONNTE_TOKEN?.trim()) {
    return { configured: true, mode: "fonnte", defaultRecipient };
  }
  if (process.env.WHATSAPP_GATEWAY_URL?.trim()) {
    return { configured: true, mode: "custom_gateway", defaultRecipient };
  }
  return { configured: false, mode: "none", defaultRecipient };
}

function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

export async function sendWhatsAppMessage(params: {
  text: string;
  to?: string;
}): Promise<{
  ok: boolean;
  mode: WhatsAppMode;
  to?: string;
  detail?: string;
  error?: string;
}> {
  const status = getWhatsAppStatus();
  const rawTo = params.to?.trim() || status.defaultRecipient;

  if (!status.configured) {
    return {
      ok: false,
      mode: "none",
      error:
        "WhatsApp belum dikonfigurasi di app/.env.local (isi FONNTE_TOKEN, atau WHATSAPP_META_TOKEN + WHATSAPP_PHONE_NUMBER_ID, atau WHATSAPP_GATEWAY_URL).",
    };
  }

  if (!rawTo) {
    return {
      ok: false,
      mode: status.mode,
      error:
        "Nomor tujuan WhatsApp tidak diberikan dan WHATSAPP_DEFAULT_TO belum diisi di app/.env.local.",
    };
  }

  const normalizedTo = normalizePhone(rawTo);

  try {
    // 1. Official Meta WhatsApp Cloud API
    if (status.mode === "meta_cloud") {
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
      const token = process.env.WHATSAPP_META_TOKEN!.trim();
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: normalizedTo,
            type: "text",
            text: { body: params.text },
          }),
          signal: AbortSignal.timeout(15000),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        return {
          ok: false,
          mode: "meta_cloud",
          to: normalizedTo,
          error: data.error?.message || `Meta WhatsApp HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        mode: "meta_cloud",
        to: normalizedTo,
        detail: data.messages?.[0]?.id || "Sent via Meta Cloud API",
      };
    }

    // 2. Fonnte (popular Indonesian WhatsApp gateway with free starter quota)
    if (status.mode === "fonnte") {
      const token = process.env.FONNTE_TOKEN!.trim();
      const form = new URLSearchParams();
      form.set("target", normalizedTo);
      form.set("message", params.text);
      const res = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: { Authorization: token },
        body: form,
        signal: AbortSignal.timeout(15000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: boolean;
        reason?: string;
        detail?: string;
      };
      if (!res.ok || data.status === false) {
        return {
          ok: false,
          mode: "fonnte",
          to: normalizedTo,
          error: data.reason || `Fonnte HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        mode: "fonnte",
        to: normalizedTo,
        detail: data.detail || "Terkirim via Fonnte",
      };
    }

    // 3. Custom self-hosted gateway (WAHA / Evolution API / n8n webhook)
    const gatewayUrl = process.env.WHATSAPP_GATEWAY_URL!.trim();
    const gatewayToken = process.env.WHATSAPP_GATEWAY_TOKEN?.trim();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (gatewayToken) headers.Authorization = `Bearer ${gatewayToken}`;

    const res = await fetch(gatewayUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        to: normalizedTo,
        chatId: `${normalizedTo}@c.us`,
        text: params.text,
        message: params.text,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        mode: "custom_gateway",
        to: normalizedTo,
        error: `Gateway HTTP ${res.status}: ${errText.slice(0, 160)}`,
      };
    }
    return {
      ok: true,
      mode: "custom_gateway",
      to: normalizedTo,
      detail: "Terkirim via WhatsApp Gateway",
    };
  } catch (err) {
    return {
      ok: false,
      mode: status.mode,
      to: normalizedTo,
      error: err instanceof Error ? err.message : "WhatsApp network error",
    };
  }
}

export async function triggerCustomWebhook(params: {
  event: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string; detail?: string }> {
  const url = process.env.CUSTOM_WEBHOOK_URL?.trim();
  if (!url) {
    return {
      ok: false,
      error: "CUSTOM_WEBHOOK_URL (n8n/Make/Zapier) belum diisi di app/.env.local.",
    };
  }
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const secret = process.env.CUSTOM_WEBHOOK_SECRET?.trim();
    if (secret) headers["X-Webhook-Secret"] = secret;

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        source: "myagents-hidayati",
        event: params.event,
        timestamp: new Date().toISOString(),
        data: params.payload,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Webhook HTTP ${res.status}: ${errText.slice(0, 160)}`,
      };
    }
    return { ok: true, detail: `Webhook '${params.event}' terkirim (${res.status})` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Webhook error",
    };
  }
}
