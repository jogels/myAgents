import { NextResponse } from "next/server";
import { runMayaChat } from "@/lib/agents/maya";
import { sendTelegramMessage } from "@/lib/integrations/telegram";
import {
  readIntegrationStore,
  writeIntegrationStore,
} from "@/lib/store/integrationStore";

/**
 * Two-way Telegram Bot webhook endpoint.
 * When pointed from Telegram (via ngrok/Cloudflare tunnel/deployed URL),
 * Owner can chat Hidayati directly from Telegram HP and receive live replies!
 */
export async function POST(req: Request) {
  try {
    const update = (await req.json()) as {
      message?: {
        text?: string;
        chat?: { id?: number | string; username?: string; first_name?: string };
      };
    };

    const text = update.message?.text?.trim();
    const chatId =
      update.message?.chat?.id !== undefined
        ? String(update.message.chat.id)
        : undefined;

    if (!chatId || !text) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    // Security: if TELEGRAM_OWNER_CHAT_ID is pinned, only accept messages from Owner
    const allowedOwnerId = process.env.TELEGRAM_OWNER_CHAT_ID?.trim();
    if (allowedOwnerId && allowedOwnerId !== chatId) {
      return NextResponse.json({ ok: true, ignored: "unauthorized_chat" });
    }

    // Persist chatId automatically on first contact
    const store = await readIntegrationStore();
    if (!store.telegramChatId) {
      store.telegramChatId = chatId;
      store.telegramUsername =
        update.message?.chat?.username || update.message?.chat?.first_name;
      await writeIntegrationStore(store);
    }

    if (text === "/start") {
      await sendTelegramMessage({
        chatId,
        text: "Halo Boss! Hidayati (Owner Assistant · MyAgents HQ) sudah terhubung ke Telegram kamu. Langsung chat rencana, jadwal Google Calendar, atau task kamu di sini!",
      });
      return NextResponse.json({ ok: true });
    }

    const result = await runMayaChat(text, "id");
    const reply = result.replyMessage.proposal
      ? `${result.replyMessage.text}\n\n📋 Pengajuan Aksi:\n${result.replyMessage.proposal.actionText}\n(Buka MyAgents HQ untuk klik Lakukan/Selesai, atau balas "langsung jalankan sekarang".)`
      : result.replyMessage.text;

    await sendTelegramMessage({ chatId, text: reply });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Webhook error" },
      { status: 500 },
    );
  }
}
