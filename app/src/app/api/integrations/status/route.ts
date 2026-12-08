import { NextResponse } from "next/server";
import { getDatabaseStatus } from "@/lib/db/postgres";
import {
  disconnectGoogleCalendar,
  listGoogleCalendarEvents,
} from "@/lib/integrations/googleCalendar";
import { getAllIntegrationsStatus } from "@/lib/integrations/status";
import {
  detectTelegramChatId,
  sendTelegramMessage,
} from "@/lib/integrations/telegram";
import { ensureTelegramPollerStarted } from "@/lib/integrations/telegramPoller";
import { getThreadsStatus } from "@/lib/integrations/threads";
import {
  sendWhatsAppMessage,
  triggerCustomWebhook,
} from "@/lib/integrations/whatsapp";
import {
  ensureReminderSchedulerStarted,
  sendProactiveProjectCheckIn,
} from "@/lib/scheduler/reminderScheduler";
import { openInteractiveLoginBrowser } from "@/lib/tools/browserAutomation";

export async function GET() {
  ensureTelegramPollerStarted();
  ensureReminderSchedulerStarted();
  const integrations = await getAllIntegrationsStatus();
  return NextResponse.json({ ok: true, integrations });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?:
        | "detect_telegram"
        | "test_telegram"
        | "test_whatsapp"
        | "test_webhook"
        | "test_threads"
        | "test_database"
        | "send_proactive_checkin"
        | "disconnect_google"
        | "list_calendar"
        | "open_login_browser";
      to?: string;
      url?: string;
    };

    if (body.action === "detect_telegram") {
      const result = await detectTelegramChatId();
      return NextResponse.json({
        ...result,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "test_telegram") {
      const result = await sendTelegramMessage({
        text: "Halo Boss! Ini pesan tes dari Hidayati (Owner Assistant · MyAgents HQ). Koneksi Telegram berhasil tersambung!",
      });
      return NextResponse.json({
        ...result,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "test_whatsapp") {
      const result = await sendWhatsAppMessage({
        text: "Halo Boss! Ini pesan tes dari Hidayati (Owner Assistant · MyAgents HQ). Koneksi WhatsApp berhasil tersambung!",
        to: body.to,
      });
      return NextResponse.json({
        ...result,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "test_webhook") {
      const result = await triggerCustomWebhook({
        event: "ping",
        payload: { message: "Test ping dari Hidayati · MyAgents HQ" },
      });
      return NextResponse.json({
        ...result,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "disconnect_google") {
      await disconnectGoogleCalendar();
      return NextResponse.json({
        ok: true,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "list_calendar") {
      const result = await listGoogleCalendarEvents({ daysAhead: 7, maxResults: 8 });
      return NextResponse.json({
        ...result,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "test_threads") {
      const status = await getThreadsStatus();
      return NextResponse.json({
        ok: status.connected,
        message: status.connected
          ? `Threads terhubung sebagai @${status.username || status.userId} (Kuota aman hari ini: ${status.safety.postsToday}/${status.safety.maxPostsPerDay} post).`
          : status.error ||
            "THREADS_ACCESS_TOKEN belum diisi di app/.env.local.",
        error: status.connected ? undefined : status.error,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "test_database") {
      const db = await getDatabaseStatus();
      return NextResponse.json({
        ok: db.connected,
        message: db.connected
          ? `Terhubung ke ${db.provider}! Seluruh project, chat, memori, task & koneksi otomatis tersinkronisasi lintas laptop.`
          : db.error || "DATABASE_URL belum diisi di app/.env.local (saat ini pakai JSON lokal).",
        error: db.connected ? undefined : db.error,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "send_proactive_checkin") {
      const result = await sendProactiveProjectCheckIn({ force: true });
      return NextResponse.json({
        ...result,
        message: result.ok
          ? `Hidayati berhasil mengirim check-in proaktif project via ${result.sentVia.join(", ")}!`
          : undefined,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    if (body.action === "open_login_browser") {
      const result = await openInteractiveLoginBrowser(
        body.url || "https://www.klikindomaret.com",
      );
      return NextResponse.json({
        ...result,
        integrations: await getAllIntegrationsStatus(),
      });
    }

    return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Integration error" },
      { status: 500 },
    );
  }
}
