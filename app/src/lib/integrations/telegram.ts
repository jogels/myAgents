import dns from "node:dns";
import {
  readIntegrationStore,
  writeIntegrationStore,
} from "@/lib/store/integrationStore";

// Avoid 30-60s IPv6 DNS fallback delays on Windows/ISP networks
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore on runtimes that don't support setDefaultResultOrder
}

export type TelegramStatus = {
  configured: boolean;
  hasBotToken: boolean;
  hasChatId: boolean;
  chatId?: string;
  username?: string;
  botUsername?: string;
  tokenValid?: boolean;
  tokenError?: string;
  pollingActive?: boolean;
};

let cachedBotInfo: {
  tokenHash: string;
  expiresAt: number;
  ok: boolean;
  botUsername?: string;
  error?: string;
} | null = null;

export async function verifyTelegramBotToken(): Promise<{
  ok: boolean;
  botUsername?: string;
  error?: string;
}> {
  const token = getTelegramBotToken();
  if (!token) return { ok: false, error: "TELEGRAM_BOT_TOKEN kosong" };

  const tokenHash = `${token.slice(0, 6)}:${token.length}`;
  if (
    cachedBotInfo &&
    cachedBotInfo.tokenHash === tokenHash &&
    Date.now() < cachedBotInfo.expiresAt
  ) {
    return {
      ok: cachedBotInfo.ok,
      botUsername: cachedBotInfo.botUsername,
      error: cachedBotInfo.error,
    };
  }

  try {
    const res = await fetch(telegramApiUrl(token, "getMe"), {
      signal: AbortSignal.timeout(10000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { username?: string };
    };
    const result =
      res.ok && data.ok
        ? { ok: true, botUsername: data.result?.username }
        : {
            ok: false,
            error: data.description || `Telegram HTTP ${res.status}`,
          };

    cachedBotInfo = {
      tokenHash,
      expiresAt: Date.now() + 5 * 60_000,
      ...result,
    };
    return result;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal verifikasi bot token",
    };
  }
}

export function getTelegramBotToken(): string | undefined {
  const raw = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!raw) return undefined;
  // Strip any accidental surrounding quotes or whitespace; keep ':' literal for Telegram URL
  return raw.replace(/^["']|["']$/g, "").replace(/\s+/g, "");
}

export function telegramApiUrl(token: string, method: string): string {
  return `https://api.telegram.org/bot${token}/${method}`;
}

export async function getTelegramStatus(pollingActive = false): Promise<TelegramStatus> {
  const token = getTelegramBotToken();
  const store = await readIntegrationStore();
  const chatId = process.env.TELEGRAM_OWNER_CHAT_ID?.trim() || store.telegramChatId;
  const botCheck = token ? await verifyTelegramBotToken() : null;
  return {
    configured: Boolean(token && chatId && (botCheck ? botCheck.ok : true)),
    hasBotToken: Boolean(token),
    hasChatId: Boolean(chatId),
    chatId,
    username: store.telegramUsername,
    botUsername: botCheck?.botUsername,
    tokenValid: botCheck ? botCheck.ok : undefined,
    tokenError: botCheck && !botCheck.ok ? botCheck.error : undefined,
    pollingActive,
  };
}

export type TelegramUpdate = {
  update_id: number;
  message?: {
    message_id?: number;
    text?: string;
    chat?: { id?: number | string; username?: string; first_name?: string };
  };
  edited_message?: {
    text?: string;
    chat?: { id?: number | string; username?: string; first_name?: string };
  };
  my_chat_member?: {
    chat?: { id?: number | string; username?: string; first_name?: string };
  };
};

export async function fetchTelegramUpdates(params?: {
  offset?: number;
  limit?: number;
  timeout?: number;
}): Promise<{ ok: boolean; updates?: TelegramUpdate[]; error?: string }> {
  const token = getTelegramBotToken();
  if (!token) {
    return {
      ok: false,
      error: "TELEGRAM_BOT_TOKEN belum diisi di app/.env.local",
    };
  }

  const query = new URLSearchParams();
  if (params?.offset !== undefined) query.set("offset", String(params.offset));
  if (params?.limit !== undefined) query.set("limit", String(params.limit));
  if (params?.timeout !== undefined) query.set("timeout", String(params.timeout));

  const url = `${telegramApiUrl(token, "getUpdates")}${query.toString() ? `?${query.toString()}` : ""}`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(((params?.timeout ?? 0) + 25) * 1000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: TelegramUpdate[];
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.description || `Telegram HTTP ${res.status}`,
      };
    }

    return { ok: true, updates: data.result ?? [] };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menghubungi Telegram",
    };
  }
}

/**
 * Auto-detect Owner's Telegram chat_id from recent updates (/start or any chat sent to the bot).
 */
export async function detectTelegramChatId(): Promise<{
  ok: boolean;
  chatId?: string;
  username?: string;
  error?: string;
}> {
  const store = await readIntegrationStore();
  const envChatId = process.env.TELEGRAM_OWNER_CHAT_ID?.trim();
  if (envChatId) {
    return { ok: true, chatId: envChatId, username: store.telegramUsername };
  }

  const res = await fetchTelegramUpdates({ limit: 20 });
  if (!res.ok) {
    // If poller already captured chatId earlier, fall back gracefully to stored value
    if (store.telegramChatId) {
      return {
        ok: true,
        chatId: store.telegramChatId,
        username: store.telegramUsername,
      };
    }
    return { ok: false, error: res.error };
  }

  const updates = res.updates ?? [];
  for (let i = updates.length - 1; i >= 0; i--) {
    const u = updates[i];
    const chat =
      u.message?.chat ?? u.edited_message?.chat ?? u.my_chat_member?.chat;
    if (chat?.id !== undefined) {
      const chatId = String(chat.id);
      const username = chat.username || chat.first_name || undefined;
      store.telegramChatId = chatId;
      store.telegramUsername = username;
      await writeIntegrationStore(store);
      return { ok: true, chatId, username };
    }
  }

  if (store.telegramChatId) {
    return {
      ok: true,
      chatId: store.telegramChatId,
      username: store.telegramUsername,
    };
  }

  return {
    ok: false,
    error:
      "Belum ada chat masuk ke bot. Kirim pesan '/start' ke bot Telegram kamu dulu, lalu klik Deteksi lagi.",
  };
}

export async function sendTelegramMessage(params: {
  text: string;
  chatId?: string;
}): Promise<{
  ok: boolean;
  messageId?: number;
  chatId?: string;
  error?: string;
}> {
  const token = getTelegramBotToken();
  if (!token) {
    return {
      ok: false,
      error: "TELEGRAM_BOT_TOKEN belum diisi di app/.env.local.",
    };
  }

  const store = await readIntegrationStore();
  let targetChatId =
    params.chatId?.trim() ||
    process.env.TELEGRAM_OWNER_CHAT_ID?.trim() ||
    store.telegramChatId;

  if (!targetChatId) {
    const detected = await detectTelegramChatId();
    if (detected.ok && detected.chatId) {
      targetChatId = detected.chatId;
    } else if (detected.error) {
      return { ok: false, error: detected.error };
    }
  }

  if (!targetChatId) {
    return {
      ok: false,
      error:
        "Chat ID Telegram belum terdeteksi. Kirim '/start' ke bot kamu di Telegram lalu klik 'Deteksi Chat ID' di tab Koneksi.",
    };
  }

  try {
    const res = await fetch(telegramApiUrl(token, "sendMessage"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: targetChatId,
        text: params.text,
      }),
      signal: AbortSignal.timeout(25000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.description || `Telegram HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      messageId: data.result?.message_id,
      chatId: targetChatId,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Telegram network error",
    };
  }
}
