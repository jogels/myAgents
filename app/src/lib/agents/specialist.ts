import {
  completeWithFreeRouter,
  hasAnyConfiguredProvider,
} from "@/lib/llm/router";
import { LlmMessage, LlmToolDefinition } from "@/lib/llm/types";
import { EMPLOYEE_MAP } from "@/lib/officeLayout";
import {
  formatWibDateTime,
  formatWibTime,
  makeId,
  MayaChatMessage,
} from "@/lib/store/mayaStore";
import {
  readTeamStore,
  SPECIALIST_IDS,
  SpecialistId,
  TeamStoreData,
  writeTeamStore,
} from "@/lib/store/teamStore";
import { searchWebLive } from "@/lib/tools/webResearch";

const SPECIALIST_BRIEFS: Record<SpecialistId, string> = {
  threads:
    "Spesialis konten Threads: jago membuat utas storytelling pendek, hook pembuka yang memancing balasan diskusi, reply strategy, dan konversi ke DM.",
  instagram:
    "Spesialis Instagram: jago merancang konsep Reels (hook 3 detik, skrip visual, CTA), slide Carousel edukasi/konversi, caption, dan strategi engagement DM.",
  reddit:
    "Spesialis Reddit: jago riset pain-point audiens di subreddit target, menulis komentar value-first anti-spam, dan merangkum insight produk dari diskusi komunitas.",
  facebook:
    "Spesialis Facebook: jago copywriting FB Page & Grup komunitas, storytelling panjang yang memicu share organik, dan skrip follow-up leads Messenger.",
  tiktok:
    "Spesialis TikTok: jago membuat skrip video pendek 15-45 detik dengan hook tren viral, pacing cepat, visual cue, dan CTA link bio.",
  youtube:
    "Spesialis YouTube: jago menyusun outline video long-form, ide judul + konsep thumbnail CTR tinggi, serta skrip YouTube Shorts.",
};

const SPECIALIST_TOOLS: LlmToolDefinition[] = [
  {
    name: "search_web",
    description:
      "Mencari tren terbaru, ide konten, kompetitor, atau fakta live di internet untuk memperkaya hasil kerjamu.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Kata kunci pencarian" },
      },
      required: ["query"],
    },
  },
  {
    name: "propose_owner_action",
    description:
      "Mengajukan hasil kerja / langkah eksekusi lanjutan kepada Owner agar Owner bisa klik tombol Lakukan atau Selesai.",
    parameters: {
      type: "object",
      properties: {
        actionText: {
          type: "string",
          description: "Ringkasan aksi konkret yang diajukan ke Owner",
        },
      },
      required: ["actionText"],
    },
  },
];

export function isSpecialistId(id: string): id is SpecialistId {
  return (SPECIALIST_IDS as string[]).includes(id);
}

export async function runSpecialistChat(params: {
  agentId: SpecialistId;
  userText: string;
  language?: "id" | "en";
  delegatedByHidayati?: boolean;
}): Promise<{
  store: TeamStoreData;
  replyMessage: MayaChatMessage;
}> {
  const { agentId, userText, language = "id", delegatedByHidayati = false } = params;
  const emp = EMPLOYEE_MAP[agentId];
  const store = await readTeamStore();
  const nowIso = new Date().toISOString();
  const nowTime = formatWibTime();

  const senderLabel = delegatedByHidayati
    ? `[Delegasi dari Hidayati] ${userText}`
    : userText;

  store.chats[agentId].push({
    id: makeId("owner"),
    sender: "owner",
    text: senderLabel,
    time: nowTime,
    createdAt: nowIso,
  });

  if (delegatedByHidayati) {
    store.lastDelegation = {
      agentId,
      instruction: userText,
      at: nowIso,
    };
  }

  if (!hasAnyConfiguredProvider()) {
    const replyMessage: MayaChatMessage = {
      id: makeId(agentId),
      sender: "agent",
      text: `Siap Boss! Saya ${emp.name} (${emp.role}), tapi belum ada API key LLM gratis di app/.env.local.`,
      time: formatWibTime(),
      createdAt: new Date().toISOString(),
      provider: "Setup Needed",
    };
    store.chats[agentId].push(replyMessage);
    await writeTeamStore(store);
    return { store, replyMessage };
  }

  const systemPrompt = [
    `Kamu adalah ${emp.name}, ${emp.role} di divisi ${emp.division} kantor virtual MyAgents HQ.`,
    SPECIALIST_BRIEFS[agentId],
    language === "id"
      ? "Gunakan Bahasa Indonesia yang energik, profesional, siap pakai (langsung berikan draft konten/hasil konkret, bukan sekadar janji), dan panggil pemilik bisnis dengan 'Boss'."
      : "Respond in crisp, energetic English with ready-to-use deliverables and address the owner as 'Boss'.",
    `Waktu sekarang (WIB): ${formatWibDateTime()}.`,
    "Jika kamu butuh tren atau info terbaru, gunakan tool `search_web`.",
    "Setelah memberikan hasil draft/analisis konkret, selalu panggil `propose_owner_action` dengan 1 langkah eksekusi berikutnya supaya Boss tetap memegang kendali lewat tombol Lakukan / Selesai.",
  ].join("\n");

  const recentHistory: LlmMessage[] = store.chats[agentId].slice(-10).map((m) => ({
    role: m.sender === "owner" ? ("user" as const) : ("assistant" as const),
    content: m.text,
  }));

  const llmMessages: LlmMessage[] = [
    { role: "system", content: systemPrompt },
    ...recentHistory,
  ];

  const toolEvents: string[] = [];
  let proposalActionText: string | undefined;
  let finalText = "";
  let usedProvider = "";
  let usedModel = "";

  try {
    for (let round = 0; round < 3; round++) {
      const completion = await completeWithFreeRouter({
        messages: llmMessages,
        tools: SPECIALIST_TOOLS,
      });
      usedProvider = completion.providerLabel;
      usedModel = completion.model;

      if (completion.toolCalls.length === 0) {
        finalText = completion.text;
        break;
      }

      llmMessages.push({
        role: "assistant",
        content: completion.text || "",
        toolCalls: completion.toolCalls,
      });

      for (const tc of completion.toolCalls) {
        let toolRes: Record<string, unknown> = { ok: true };
        if (tc.name === "search_web") {
          const q = String(tc.arguments.query || "").trim();
          const sr = await searchWebLive(q, 5);
          toolEvents.push(`Riset web: ${q}`);
          toolRes = sr;
        } else if (tc.name === "propose_owner_action") {
          proposalActionText = String(tc.arguments.actionText || "").trim();
          toolEvents.push("Mengajukan aksi ke Owner");
          toolRes = { ok: true, proposed: proposalActionText };
        }
        llmMessages.push({
          role: "tool",
          toolCallId: tc.id,
          name: tc.name,
          content: JSON.stringify(toolRes),
        });
      }

      if (round === 2) {
        const pass = await completeWithFreeRouter({
          messages: llmMessages,
          tools: [],
        });
        finalText = pass.text;
        usedProvider = pass.providerLabel;
        usedModel = pass.model;
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "LLM error";
    finalText = `Maaf Boss, ${emp.name} sementara gagal memanggil LLM (${errMsg.slice(0, 120)}).`;
  }

  const replyMessage: MayaChatMessage = {
    id: makeId(agentId),
    sender: "agent",
    text:
      finalText.trim() ||
      `Siap Boss! Draft dari ${emp.name} (${emp.role}) sudah selesai disiapkan.`,
    time: formatWibTime(),
    createdAt: new Date().toISOString(),
    provider: usedProvider || undefined,
    model: usedModel || undefined,
    toolEvents: toolEvents.length > 0 ? toolEvents : undefined,
    proposal: proposalActionText
      ? {
          id: makeId("prop"),
          actionType: "general",
          actionText: proposalActionText,
          status: "pending",
        }
      : undefined,
  };

  store.chats[agentId].push(replyMessage);
  await writeTeamStore(store);

  return { store, replyMessage };
}

export async function decideSpecialistProposal(params: {
  agentId: SpecialistId;
  decision: "executed" | "done";
  messageId?: string;
  language?: "id" | "en";
}): Promise<{ store: TeamStoreData; replyMessage: MayaChatMessage }> {
  const { agentId, decision, messageId, language = "id" } = params;
  const emp = EMPLOYEE_MAP[agentId];
  const store = await readTeamStore();
  const list = store.chats[agentId];
  const nowIso = new Date().toISOString();
  const nowTime = formatWibTime();

  let target = messageId
    ? list.find((m) => m.id === messageId && m.proposal)
    : undefined;
  if (!target) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].proposal?.status === "pending") {
        target = list[i];
        break;
      }
    }
  }

  if (target?.proposal) {
    target.proposal.status = decision;
    target.proposal.resultSummary =
      decision === "executed"
        ? `Disetujui Boss & dikerjakan oleh ${emp.name}.`
        : "Ditutup oleh Boss.";
  }

  const ownerText =
    decision === "executed"
      ? language === "id"
        ? "✅ Lakukan — silakan langsung eksekusi pengajuan ini."
        : "✅ Execute — proceed with this action."
      : language === "id"
        ? "✔ Selesai — laporan diterima, cukup dulu."
        : "✔ Done — received, closing for now.";

  const replyText =
    decision === "executed"
      ? language === "id"
        ? `Siap Boss! ${emp.name} langsung mengeksekusi rencana ${emp.role} ini sekarang.`
        : `On it Boss! ${emp.name} is executing this ${emp.role} deliverable now.`
      : language === "id"
        ? `Baik Boss, laporan ${emp.name} saya tutup dan kembali stand-by di meja kerja.`
        : `Understood Boss, closing this update and standing by at my desk.`;

  list.push({
    id: makeId("owner"),
    sender: "owner",
    text: ownerText,
    time: nowTime,
    createdAt: nowIso,
  });

  const replyMessage: MayaChatMessage = {
    id: makeId(agentId),
    sender: "agent",
    text: replyText,
    time: nowTime,
    createdAt: nowIso,
  };
  list.push(replyMessage);

  await writeTeamStore(store);
  return { store, replyMessage };
}
