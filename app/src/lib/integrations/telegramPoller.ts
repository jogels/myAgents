import dns from "node:dns";
import { decideMayaProposal, runMayaChat } from "@/lib/agents/maya";
import {
  fetchTelegramUpdates,
  getTelegramBotToken,
  sendTelegramMessage,
  telegramApiUrl,
} from "@/lib/integrations/telegram";
import {
  readIntegrationStore,
  writeIntegrationStore,
} from "@/lib/store/integrationStore";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore
}

type PollerState = {
  started: boolean;
  running: boolean;
  webhookCleared: boolean;
  offset: number;
  lastError?: string;
  timer?: ReturnType<typeof setInterval>;
};

const globalForPoller = globalThis as typeof globalThis & {
  __myagentsTelegramPoller?: PollerState;
};

function getState(): PollerState {
  if (!globalForPoller.__myagentsTelegramPoller) {
    globalForPoller.__myagentsTelegramPoller = {
      started: false,
      running: false,
      webhookCleared: false,
      offset: 0,
    };
  }
  return globalForPoller.__myagentsTelegramPoller;
}

export function isTelegramPollingActive(): boolean {
  return Boolean(getState().started && getTelegramBotToken());
}

async function clearWebhookOnce(token: string, state: PollerState) {
  if (state.webhookCleared) return;
  try {
    await fetch(telegramApiUrl(token, "deleteWebhook"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drop_pending_updates: false }),
      signal: AbortSignal.timeout(15000),
    });
    state.webhookCleared = true;
  } catch {
    // Retry next tick if temporary network glitch
  }
}

async function pollOnce() {
  const state = getState();
  if (state.running) return;
  const token = getTelegramBotToken();
  if (!token) return;

  state.running = true;
  try {
    await clearWebhookOnce(token, state);

    const store = await readIntegrationStore();
    if (state.offset === 0 && typeof store.telegramLastUpdateId === "number") {
      state.offset = store.telegramLastUpdateId + 1;
    }

    const res = await fetchTelegramUpdates({
      offset: state.offset > 0 ? state.offset : undefined,
      limit: 10,
      timeout: 0,
    });

    if (!res.ok) {
      state.lastError = res.error;
      console.warn("[TelegramPoller] getUpdates error:", res.error);
      return;
    }

    state.lastError = undefined;
    const updates = res.updates ?? [];
    if (updates.length === 0) return;

    const allowedOwnerId = process.env.TELEGRAM_OWNER_CHAT_ID?.trim();
    const isFreshFirstRun =
      typeof store.telegramLastUpdateId !== "number" && state.offset === 0;

    // Persist highest update_id immediately so updates are never replayed on restart
    const maxUpdateId = updates[updates.length - 1].update_id;
    state.offset = maxUpdateId + 1;
    store.telegramLastUpdateId = maxUpdateId;

    // Capture Owner's chatId from latest update
    for (let i = updates.length - 1; i >= 0; i--) {
      const chat =
        updates[i].message?.chat ??
        updates[i].edited_message?.chat ??
        updates[i].my_chat_member?.chat;
      if (chat?.id !== undefined) {
        const chatId = String(chat.id);
        if (!allowedOwnerId || allowedOwnerId === chatId) {
          store.telegramChatId = chatId;
          store.telegramUsername = chat.username || chat.first_name || undefined;
          break;
        }
      }
    }
    await writeIntegrationStore(store);

    // On first bootstrap without saved offset, only answer the single newest pending message
    const toProcess = isFreshFirstRun ? [updates[updates.length - 1]] : updates;

    for (const u of toProcess) {
      const msg = u.message;
      const text = msg?.text?.trim();
      const chatId = msg?.chat?.id !== undefined ? String(msg.chat.id) : undefined;
      if (!text || !chatId) continue;
      if (allowedOwnerId && allowedOwnerId !== chatId) continue;

      const lower = text.toLowerCase();

      if (lower === "/start") {
        await sendTelegramMessage({
          chatId,
          text: "Halo Boss! Saya Hidayati, asisten pribadi kamu di MyAgents HQ. Langsung chat santai saja di sini tanpa perlu kode perintah apa pun — mau susun rencana, catat task, atau atur jadwal, tinggal bilang saja!",
        });
        continue;
      }

      if (
        lower === "/lakukan" ||
        lower === "lakukan" ||
        lower === "oke lakukan" ||
        lower === "ok lakukan" ||
        lower === "jalankan" ||
        lower === "setuju"
      ) {
        const decision = await decideMayaProposal({
          decision: "executed",
          language: "id",
        });
        await sendTelegramMessage({
          chatId,
          text: decision.replyMessage.text,
        });
        continue;
      }

      if (
        lower === "/selesai" ||
        lower === "selesai" ||
        lower === "oke selesai" ||
        lower === "ok selesai"
      ) {
        const decision = await decideMayaProposal({
          decision: "done",
          language: "id",
        });
        await sendTelegramMessage({
          chatId,
          text: decision.replyMessage.text,
        });
        continue;
      }

      const result = await runMayaChat(text, "id");
      const reply = result.replyMessage.proposal
        ? `${result.replyMessage.text}\n\n📋 Pengajuan Aksi:\n${result.replyMessage.proposal.actionText}\n\nCukup balas "Lakukan" untuk jalankan atau "Selesai" untuk tutup.`
        : result.replyMessage.text;

      await sendTelegramMessage({ chatId, text: reply });
    }
  } catch (err) {
    state.lastError = err instanceof Error ? err.message : "Unknown poller error";
    console.warn("[TelegramPoller] loop error:", state.lastError);
  } finally {
    state.running = false;
  }
}

/**
 * Starts lightweight background Telegram polling (every 3s) on localhost
 * so Owner can send `/start` or chat Hidayati directly from Telegram without ngrok!
 */
export function ensureTelegramPollerStarted() {
  if (process.env.TELEGRAM_POLLING?.trim().toLowerCase() === "false") return;
  if (!getTelegramBotToken()) return;

  const state = getState();
  if (state.started) return;

  state.started = true;
  console.log("[TelegramPoller] Started 2-way local polling for Hidayati Bot");
  void pollOnce();
  state.timer = setInterval(() => {
    void pollOnce();
  }, 3000);
}
