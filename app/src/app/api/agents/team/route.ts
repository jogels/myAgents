import { NextResponse } from "next/server";
import {
  decideSpecialistProposal,
  isSpecialistId,
  runSpecialistChat,
} from "@/lib/agents/specialist";
import { readTeamStore } from "@/lib/store/teamStore";

export async function GET() {
  const store = await readTeamStore();
  return NextResponse.json({ ok: true, store });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      agentId?: string;
      action?: "chat" | "decision";
      message?: string;
      decision?: "executed" | "done";
      messageId?: string;
      language?: "id" | "en";
    };

    if (!body.agentId || !isSpecialistId(body.agentId)) {
      return NextResponse.json(
        { ok: false, error: "Invalid specialist agentId" },
        { status: 400 },
      );
    }

    if (body.action === "decision") {
      if (body.decision !== "executed" && body.decision !== "done") {
        return NextResponse.json(
          { ok: false, error: "decision must be executed or done" },
          { status: 400 },
        );
      }
      const res = await decideSpecialistProposal({
        agentId: body.agentId,
        decision: body.decision,
        messageId: body.messageId,
        language: body.language === "en" ? "en" : "id",
      });
      return NextResponse.json({ ok: true, ...res });
    }

    const message = (body.message ?? "").trim();
    if (!message) {
      return NextResponse.json(
        { ok: false, error: "message is required" },
        { status: 400 },
      );
    }

    const res = await runSpecialistChat({
      agentId: body.agentId,
      userText: message,
      language: body.language === "en" ? "en" : "id",
    });
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Team agent error" },
      { status: 500 },
    );
  }
}
