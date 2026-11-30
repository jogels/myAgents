import { NextResponse } from "next/server";
import { runMayaChat } from "@/lib/agents/maya";
import { getAllIntegrationsStatus } from "@/lib/integrations/status";
import { ensureTelegramPollerStarted } from "@/lib/integrations/telegramPoller";
import { getProviderStatuses } from "@/lib/llm/router";
import { ensureReminderSchedulerStarted } from "@/lib/scheduler/reminderScheduler";
import { readMayaStore } from "@/lib/store/mayaStore";

export async function GET() {
  ensureTelegramPollerStarted();
  ensureReminderSchedulerStarted();
  const [store, integrations] = await Promise.all([
    readMayaStore(),
    getAllIntegrationsStatus(),
  ]);
  return NextResponse.json({
    ok: true,
    store,
    providers: getProviderStatuses(),
    integrations,
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      message?: string;
      language?: "id" | "en";
    };
    const message = (body.message ?? "").trim();
    if (!message) {
      return NextResponse.json(
        { ok: false, error: "Message is required" },
        { status: 400 },
      );
    }

    const result = await runMayaChat(message, body.language === "en" ? "en" : "id");
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to run Hidayati agent";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
