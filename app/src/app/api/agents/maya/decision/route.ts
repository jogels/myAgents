import { NextResponse } from "next/server";
import { decideMayaProposal } from "@/lib/agents/maya";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      decision?: "executed" | "done";
      messageId?: string;
      proposalId?: string;
      language?: "id" | "en";
    };
    if (body.decision !== "executed" && body.decision !== "done") {
      return NextResponse.json(
        { ok: false, error: "decision must be 'executed' or 'done'" },
        { status: 400 },
      );
    }

    const result = await decideMayaProposal({
      decision: body.decision,
      messageId: body.messageId,
      proposalId: body.proposalId,
      language: body.language === "en" ? "en" : "id",
    });

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to apply decision";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
