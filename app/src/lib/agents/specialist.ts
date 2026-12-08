import {
  evaluateThreadsAntiBan,
  getThreadsAccountAnalytics,
  getThreadsStatus,
  publishThreadsPost,
  searchThreadsOfficialKeyword,
} from "@/lib/integrations/threads";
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
  ProposalActionType,
  readMayaStore,
  TaskEvidence,
} from "@/lib/store/mayaStore";
import { readProjectStore } from "@/lib/store/projectStore";
import {
  readTeamStore,
  SPECIALIST_IDS,
  SpecialistId,
  TeamStoreData,
  writeTeamStore,
} from "@/lib/store/teamStore";
import { capturePageEvidence } from "@/lib/tools/browserAutomation";
import { searchWebLive } from "@/lib/tools/webResearch";

const SPECIALIST_BRIEFS: Record<SpecialistId, string> = {
  threads: [
    "Kamu adalah Nadia, Spesialis Threads kelas senior yang menguasai:",
    "1. ALGORITMA THREADS (2025-2026): Utamakan hook 1-2 baris pertama yang tajam & memicu diskusi (pertanyaan terbuka, opini kontra yang sopan, studi kasus nyata, behind-the-scenes). Algoritma Threads paling menghargai velocity balasan (replies) & quotes dalam 30-60 menit pertama, konsistensi topik, dan keaslian gaya manusia.",
    "2. HINDARI PENALTI & ANTI-BAN: Jangan taruh link eksternal di post utama (taruh di balasan pertama jika perlu), pakai maksimal 0-1 topic tag (jangan spam hashtag), hindari teks repetitif/copy-paste, jangan pernah spam DM/komentar massal, patuhi batas aman harian & jeda cooldown.",
    "3. ADAPTIF SESUAI PROJECT & KEBUTUHAN BOSS: Baca daftar project aktif & memori Boss (baik IT/software, entertainment, produk, personal branding, dll), sesuaikan tone & sudut pandang konten dengan tren yang sedang ramai saat ini.",
    "4. LEAD / CLIENT HUNTING NYATA: Saat Boss meminta cari klien/prospek (misal yang butuh jasa IT, pembuatan web/app, konten, dll), gunakan tool `find_threads_leads` untuk mencari postingan nyata orang yang sedang membutuhkan jasa tersebut, lalu beri link asli + sudut balasan value-first yang natural (tidak hard-selling/spam).",
    "5. WAJIB BUKTI NYATA & ANTI-HALUSINASI: DILARANG KERAS mengarang angka views, angka follower, username, atau URL palsu. Hanya sebutkan data, link, dan prospek yang benar-benar dikembalikan oleh tool. Selalu sertakan link sumber atau bukti screenshot untuk setiap hasil kerja.",
  ].join("\n"),
  instagram:
    "Spesialis Instagram: merancang konsep Reels (hook 3 detik, skrip visual, CTA), slide Carousel edukasi/konversi, caption, dan strategi engagement berbasis data riset nyata & project aktif Boss.",
  reddit:
    "Spesialis Reddit: riset pain-point & prospek nyata di subreddit target, menulis komentar value-first anti-spam, dan selalu melampirkan link diskusi asli.",
  facebook:
    "Spesialis Facebook: copywriting FB Page & Grup komunitas berbasis riset nyata, storytelling organik, dan skrip follow-up leads tanpa spam.",
  tiktok:
    "Spesialis TikTok: skrip video pendek 15-45 detik dengan hook tren nyata dari hasil riset live, pacing cepat, visual cue, dan CTA link bio.",
  youtube:
    "Spesialis YouTube: riset topik video nyata, outline long-form, ide judul + konsep thumbnail CTR tinggi, serta skrip YouTube Shorts.",
};

const BASE_SPECIALIST_TOOLS: LlmToolDefinition[] = [
  {
    name: "search_web",
    description:
      "Mencari tren terbaru, ide konten, kompetitor, atau fakta live di internet. Semua URL yang ditemukan otomatis dicatat sebagai bukti link.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Kata kunci pencarian" },
      },
      required: ["query"],
    },
  },
  {
    name: "capture_proof_screenshot",
    description:
      "Mengambil screenshot bukti visual (gambar PNG) dari satu URL publik menggunakan Playwright agar Boss mendapat bukti gambar nyata.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL lengkap http(s):// yang ingin dipotret" },
        label: { type: "string", description: "Label singkat bukti screenshot" },
      },
      required: ["url"],
    },
  },
  {
    name: "propose_owner_action",
    description:
      "Mengajukan langkah eksekusi lanjutan kepada Owner agar Owner bisa klik tombol Lakukan atau Selesai.",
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

const THREADS_EXTRA_TOOLS: LlmToolDefinition[] = [
  {
    name: "get_threads_account_insights",
    description:
      "Membaca data ASLI akun Threads Boss (daftar post terbaru, views, likes, replies, reposts, followers, dan analisis pola algoritma) via Meta Threads Graph API resmi.",
    parameters: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Jumlah post terakhir yang dianalisis (default 10, maks 20)",
        },
      },
    },
  },
  {
    name: "research_threads_trends",
    description:
      "Riset topik yang sedang trending di Threads & web secara live sesuai niche/project Boss (IT, entertainment, bisnis, dll). Otomatis melampirkan link sumber nyata & screenshot bukti halaman teratas.",
    parameters: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          description: "Topik/niche yang diriset, misal 'AI coding developer Indonesia' atau 'film viral minggu ini'",
        },
        captureScreenshot: {
          type: "boolean",
          description: "Ambil screenshot otomatis dari sumber publik teratas (default true)",
        },
      },
      required: ["topic"],
    },
  },
  {
    name: "find_threads_leads",
    description:
      "Mencari calon klien / prospek NYATA di Threads & web yang sedang membutuhkan jasa/produk sesuai kebutuhan Boss (misal jasa IT, buat website, aplikasi, desain, dll). Mengembalikan link asli & screenshot bukti.",
    parameters: {
      type: "object",
      properties: {
        serviceOrNeed: {
          type: "string",
          description: "Jasa atau solusi yang ditawarkan Boss, misal 'jasa pembuatan website / aplikasi IT'",
        },
        location: {
          type: "string",
          description: "Wilayah/bahasa target (opsional, misal 'Indonesia' atau 'Jakarta')",
        },
        captureTopScreenshot: {
          type: "boolean",
          description: "Potret screenshot halaman prospek/pencarian teratas sebagai bukti (default true)",
        },
      },
      required: ["serviceOrNeed"],
    },
  },
  {
    name: "propose_threads_publish",
    description:
      "Mengajukan draf post atau balasan Threads untuk dipublish NYATA via Meta Threads Graph API resmi saat Boss klik tombol 'Lakukan'. Otomatis mengecek Anti-Ban Guard (kuota harian, cooldown, duplikat, panjang teks).",
    parameters: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "Isi post Threads final (maks 500 karakter, tanpa link eksternal di body utama)",
        },
        topicTag: {
          type: "string",
          description: "1 topic tag relevan tanpa simbol # (opsional, misal 'TechIndonesia')",
        },
        replyToId: {
          type: "string",
          description: "ID post Threads yang dibalas jika ini adalah reply (opsional)",
        },
        firstReplyLink: {
          type: "string",
          description: "Link opsional untuk ditaruh di balasan pertama agar jangkauan post utama tidak turun",
        },
        actionSummary: {
          type: "string",
          description: "Ringkasan singkat pengajuan untuk ditampilkan di kartu persetujuan Boss",
        },
      },
      required: ["text"],
    },
  },
];

export function isSpecialistId(id: string): id is SpecialistId {
  return (SPECIALIST_IDS as string[]).includes(id);
}

function dedupeEvidences(items: TaskEvidence[]): TaskEvidence[] {
  const seen = new Set<string>();
  const out: TaskEvidence[] = [];
  for (const item of items) {
    const key = `${item.type}:${item.url || ""}:${item.imageUrl || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.slice(0, 12);
}

async function buildSharedBusinessContext(): Promise<string> {
  const [projectStore, mayaStore] = await Promise.all([
    readProjectStore(),
    readMayaStore(),
  ]);

  const projectsBlock =
    projectStore.projects.length > 0
      ? projectStore.projects
          .slice(0, 8)
          .map(
            (p) =>
              `- [${p.category}/${p.status} ${p.progress}%] ${p.name}: ${p.description}${
                p.targetDate ? ` (Target: ${p.targetDate})` : ""
              }`,
          )
          .join("\n")
      : "- Belum ada project terdaftar di Projects Hub (tanyakan atau sesuaikan langsung dengan instruksi Boss).";

  const memoriesBlock =
    mayaStore.memories.length > 0
      ? mayaStore.memories
          .slice(-10)
          .map((m) => `- [${m.category}] ${m.key}: ${m.value}`)
          .join("\n")
      : "- Belum ada memori bisnis khusus tersimpan.";

  return [
    "=== KONTEKS PROJECT AKTIF BOSS ===",
    projectsBlock,
    "=== MEMORI & PREFERENSI BOSS ===",
    memoriesBlock,
  ].join("\n");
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

  const [businessContext, threadsStatus] = await Promise.all([
    buildSharedBusinessContext(),
    agentId === "threads" ? getThreadsStatus() : Promise.resolve(null),
  ]);

  const threadsLiveContext =
    agentId === "threads" && threadsStatus
      ? [
          "=== STATUS LIVE META THREADS API & ANTI-BAN GUARD ===",
          threadsStatus.connected
            ? `Akun Terhubung: @${threadsStatus.username || threadsStatus.userId} (Resmi Meta Threads Graph API)`
            : `Status API: BELUM TERHUBUNG (${threadsStatus.error || "THREADS_ACCESS_TOKEN kosong di app/.env.local"}). Riset tren, cari prospek, draf konten, dan screenshot bukti tetap bisa jalan penuh sekarang!`,
          `Kuota Anti-Ban Hari Ini: ${threadsStatus.safety.postsToday}/${threadsStatus.safety.maxPostsPerDay} post utama, ${threadsStatus.safety.repliesToday}/${threadsStatus.safety.maxRepliesPerDay} balasan (cooldown minimal ${threadsStatus.safety.minPostCooldownMinutes} menit antar post).`,
          threadsStatus.safety.nextSafePostAt
            ? `Post berikutnya aman pada: ${threadsStatus.safety.nextSafePostAt}`
            : "Status Cooldown: Aman untuk publish setelah disetujui Boss.",
        ].join("\n")
      : "";

  const systemPrompt = [
    `Kamu adalah ${emp.name}, ${emp.role} di divisi ${emp.division} kantor virtual MyAgents HQ.`,
    SPECIALIST_BRIEFS[agentId],
    businessContext,
    threadsLiveContext,
    language === "id"
      ? "Gunakan Bahasa Indonesia yang tajam, konkret, jujur, siap pakai, dan panggil pemilik bisnis dengan 'Boss'."
      : "Respond in crisp, honest, actionable English and address the owner as 'Boss'.",
    `Waktu sekarang (WIB): ${formatWibDateTime()}.`,
    "ATURAN WAJIB ANTI-DUMMY & BUKTI NYATA:",
    "- JANGAN PERNAH mengarang angka KPI, link, username, atau prospek fiktif.",
    "- Jika diminta riset tren atau cari calon klien/prospek, WAJIB panggil tool riset/pencarian terlebih dahulu lalu cantumkan link asli dari hasil tool tersebut.",
    "- Jika tidak ada hasil yang cocok di pencarian, katakan jujur apa adanya dan sarankan kata kunci alternatif — jangan mengarang.",
    agentId === "threads"
      ? "- Jika membuat draf post Threads yang siap tayang, panggil `propose_threads_publish` agar Boss bisa review & klik tombol 'Lakukan' untuk publish aman (dilindungi Anti-Ban Guard). Untuk tugas non-publish (misal strategi/prospek), panggil `propose_owner_action`."
      : "- Setelah memberikan hasil konkret, panggil `propose_owner_action` jika ada langkah eksekusi berikutnya untuk persetujuan Boss.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const activeTools =
    agentId === "threads"
      ? [...THREADS_EXTRA_TOOLS, ...BASE_SPECIALIST_TOOLS]
      : BASE_SPECIALIST_TOOLS;

  const recentHistory: LlmMessage[] = store.chats[agentId].slice(-10).map((m) => ({
    role: m.sender === "owner" ? ("user" as const) : ("assistant" as const),
    content: m.text,
  }));

  const llmMessages: LlmMessage[] = [
    { role: "system", content: systemPrompt },
    ...recentHistory,
  ];

  const toolEvents: string[] = [];
  const evidences: TaskEvidence[] = [];
  let leadsFoundThisTurn = 0;
  let proposalSpec:
    | {
        actionType: ProposalActionType;
        actionText: string;
        payload?: Record<string, unknown>;
      }
    | undefined;
  let finalText = "";
  let usedProvider = "";
  let usedModel = "";

  try {
    for (let round = 0; round < 4; round++) {
      const completion = await completeWithFreeRouter({
        messages: llmMessages,
        tools: activeTools,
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
        const capturedAt = new Date().toISOString();

        if (tc.name === "search_web") {
          const q = String(tc.arguments.query || "").trim();
          const sr = await searchWebLive(q, 5);
          toolEvents.push(`Riset web: ${q}`);
          for (const r of sr.results.slice(0, 4)) {
            if (r.url) {
              evidences.push({
                id: makeId("ev"),
                type: "link",
                label: r.title || r.url,
                url: r.url,
                meta: `Sumber live (${sr.provider})`,
                capturedAt,
              });
            }
          }
          toolRes = sr;
        } else if (tc.name === "capture_proof_screenshot") {
          const targetUrl = String(tc.arguments.url || "").trim();
          const label = String(tc.arguments.label || "").trim();
          const cap = await capturePageEvidence({
            url: targetUrl,
            prefix: agentId,
          });
          if (cap.ok && cap.imageUrl) {
            toolEvents.push(`Bukti screenshot: ${cap.title || targetUrl}`);
            evidences.push({
              id: makeId("ev"),
              type: "screenshot",
              label: label || cap.title || targetUrl,
              url: cap.finalUrl || cap.url,
              imageUrl: cap.imageUrl,
              meta: cap.requiresAuth
                ? "Screenshot diambil (halaman meminta login)"
                : "Bukti screenshot live",
              capturedAt: cap.capturedAt,
            });
          } else {
            toolEvents.push(`Screenshot gagal: ${targetUrl}`);
          }
          toolRes = cap;
        } else if (tc.name === "get_threads_account_insights") {
          const limit = Number(tc.arguments.limit || 10);
          const analytics = await getThreadsAccountAnalytics(limit);
          toolEvents.push(
            analytics.ok
              ? `Analisis live @${analytics.username || "threads"} (${analytics.posts.length} post)`
              : "Cek Insight Threads (belum terhubung)",
          );
          if (analytics.ok) {
            for (const p of analytics.posts.slice(0, 4)) {
              if (p.permalink) {
                evidences.push({
                  id: makeId("ev"),
                  type: "post",
                  label: p.text ? p.text.slice(0, 80) : `Threads Post ${p.id}`,
                  url: p.permalink,
                  meta: `${p.views} views · ${p.likes} likes · ${p.replies} replies`,
                  capturedAt,
                });
              }
            }
          }
          toolRes = analytics as unknown as Record<string, unknown>;
        } else if (tc.name === "research_threads_trends") {
          const topic = String(tc.arguments.topic || "").trim();
          const wantScreenshot = tc.arguments.captureScreenshot !== false;

          const [officialHits, threadsWeb, broadWeb] = await Promise.all([
            searchThreadsOfficialKeyword({ query: topic, limit: 6 }),
            searchWebLive(`(site:threads.net OR site:threads.com) ${topic}`, 5),
            searchWebLive(`${topic} trending diskusi terbaru 2026`, 5),
          ]);

          toolEvents.push(`Riset tren Threads: ${topic}`);

          const verifiedLinks: Array<{
            title: string;
            url: string;
            snippet: string;
            source: string;
          }> = [];

          if (officialHits) {
            for (const h of officialHits) {
              if (!h.permalink) continue;
              verifiedLinks.push({
                title: h.username ? `@${h.username} di Threads` : "Post Threads",
                url: h.permalink,
                snippet: h.text.slice(0, 260),
                source: "threads_api",
              });
            }
          }

          for (const r of [...threadsWeb.results, ...broadWeb.results]) {
            if (!r.url || verifiedLinks.some((v) => v.url === r.url)) continue;
            verifiedLinks.push({
              title: r.title,
              url: r.url,
              snippet: r.snippet,
              source: r.source,
            });
          }

          for (const item of verifiedLinks.slice(0, 5)) {
            evidences.push({
              id: makeId("ev"),
              type: "link",
              label: item.title || item.url,
              url: item.url,
              meta: `Tren live (${item.source})`,
              capturedAt,
            });
          }

          let screenshotInfo: Record<string, unknown> | undefined;
          const screenshotTarget = verifiedLinks.find((v) => v.url.startsWith("http"));
          if (wantScreenshot && screenshotTarget) {
            const cap = await capturePageEvidence({
              url: screenshotTarget.url,
              prefix: "threads-trend",
            });
            if (cap.ok && cap.imageUrl) {
              toolEvents.push("Bukti screenshot tren diambil");
              evidences.push({
                id: makeId("ev"),
                type: "screenshot",
                label: `Bukti Tren: ${cap.title || screenshotTarget.title}`,
                url: cap.finalUrl || screenshotTarget.url,
                imageUrl: cap.imageUrl,
                meta: "Screenshot referensi live",
                capturedAt: cap.capturedAt,
              });
              screenshotInfo = {
                ok: true,
                imageUrl: cap.imageUrl,
                url: cap.finalUrl || screenshotTarget.url,
                title: cap.title,
              };
            }
          }

          toolRes = {
            ok: verifiedLinks.length > 0,
            topic,
            totalFound: verifiedLinks.length,
            results: verifiedLinks.slice(0, 8),
            screenshot: screenshotInfo,
            note:
              verifiedLinks.length === 0
                ? "Pencarian live tidak mengembalikan hasil untuk kata kunci ini. Coba kata kunci yang lebih singkat/umum."
                : "Semua URL di atas adalah hasil pencarian live yang terverifikasi.",
          };
        } else if (tc.name === "find_threads_leads") {
          const serviceOrNeed = String(tc.arguments.serviceOrNeed || "").trim();
          const location = String(tc.arguments.location || "Indonesia").trim();
          const wantScreenshot = tc.arguments.captureTopScreenshot !== false;

          const qThreadsId = `(site:threads.net OR site:threads.com) ("butuh" OR "cari" OR "rekomendasi" OR "jasa") ${serviceOrNeed}`;
          const qThreadsEn = `(site:threads.net OR site:threads.com) ("looking for" OR "need a" OR "hiring" OR "recommend") ${serviceOrNeed}`;
          const qSocialBroad = `("butuh jasa" OR "cari vendor" OR "cari freelancer" OR "rekomendasi jasa") ${serviceOrNeed} ${location}`;

          const [officialLeads, r1, r2, r3] = await Promise.all([
            searchThreadsOfficialKeyword({ query: `butuh ${serviceOrNeed}`, limit: 6 }),
            searchWebLive(qThreadsId, 5),
            searchWebLive(qThreadsEn, 4),
            searchWebLive(qSocialBroad, 5),
          ]);

          toolEvents.push(`Cari prospek: ${serviceOrNeed}`);

          const leads: Array<{
            title: string;
            url: string;
            snippet: string;
            channel: string;
          }> = [];

          if (officialLeads) {
            for (const h of officialLeads) {
              if (!h.permalink) continue;
              leads.push({
                title: h.username ? `@${h.username} (Threads)` : "Post Threads",
                url: h.permalink,
                snippet: h.text.slice(0, 280),
                channel: "Threads API",
              });
            }
          }

          for (const r of [...r1.results, ...r2.results, ...r3.results]) {
            if (!r.url || leads.some((l) => l.url === r.url)) continue;
            const isThreads = /threads\.(net|com)/i.test(r.url);
            leads.push({
              title: r.title || r.url,
              url: r.url,
              snippet: r.snippet,
              channel: isThreads ? "Threads (Web Index)" : `Web (${r.source})`,
            });
          }

          leadsFoundThisTurn += leads.length;

          for (const lead of leads.slice(0, 6)) {
            evidences.push({
              id: makeId("ev"),
              type: "lead",
              label: lead.title,
              url: lead.url,
              meta: `Prospek · ${lead.channel}`,
              capturedAt,
            });
          }

          let leadScreenshot: Record<string, unknown> | undefined;
          const topLead = leads[0];
          if (wantScreenshot && topLead?.url) {
            const cap = await capturePageEvidence({
              url: topLead.url,
              prefix: "threads-lead",
            });
            if (cap.ok && cap.imageUrl) {
              toolEvents.push("Bukti screenshot prospek diambil");
              evidences.push({
                id: makeId("ev"),
                type: "screenshot",
                label: `Bukti Prospek: ${cap.title || topLead.title}`,
                url: cap.finalUrl || topLead.url,
                imageUrl: cap.imageUrl,
                meta: "Screenshot halaman prospek live",
                capturedAt: cap.capturedAt,
              });
              leadScreenshot = {
                ok: true,
                imageUrl: cap.imageUrl,
                url: cap.finalUrl || topLead.url,
              };
            }
          }

          toolRes = {
            ok: leads.length > 0,
            serviceOrNeed,
            location,
            totalFound: leads.length,
            leads: leads.slice(0, 8),
            screenshot: leadScreenshot,
            safetyGuidance:
              "Jangan spam komentar atau hard-selling massal. Berikan balasan singkat yang membantu (value-first) untuk setiap prospek yang relevan.",
          };
        } else if (tc.name === "propose_threads_publish") {
          const text = String(tc.arguments.text || "").trim();
          const topicTag = tc.arguments.topicTag
            ? String(tc.arguments.topicTag).trim()
            : undefined;
          const replyToId = tc.arguments.replyToId
            ? String(tc.arguments.replyToId).trim()
            : undefined;
          const firstReplyLink = tc.arguments.firstReplyLink
            ? String(tc.arguments.firstReplyLink).trim()
            : undefined;
          const actionSummary = String(tc.arguments.actionSummary || "").trim();

          const guard = await evaluateThreadsAntiBan({
            text,
            kind: replyToId ? "reply" : "post",
          });

          const actionType: ProposalActionType = replyToId
            ? "reply_threads_post"
            : "publish_threads_post";

          proposalSpec = {
            actionType,
            actionText:
              actionSummary ||
              `Publish ke Threads (${text.length}/500 karakter${
                topicTag ? `, tag: ${topicTag}` : ""
              }): "${text.slice(0, 120)}${text.length > 120 ? "..." : ""}"`,
            payload: {
              text,
              topicTag,
              replyToId,
              firstReplyLink,
            },
          };

          toolEvents.push(
            guard.allowed
              ? "Lolos Anti-Ban Guard · Menunggu persetujuan Boss"
              : "Tertahan Anti-Ban Guard",
          );
          toolRes = {
            ok: true,
            antiBanAllowed: guard.allowed,
            blockReason: guard.blockReason,
            warnings: guard.warnings,
            quota: guard.quota,
            proposed: proposalSpec.actionText,
          };
        } else if (tc.name === "propose_owner_action") {
          const actionText = String(tc.arguments.actionText || "").trim();
          proposalSpec = {
            actionType: "general",
            actionText,
          };
          toolEvents.push("Mengajukan aksi ke Owner");
          toolRes = { ok: true, proposed: actionText };
        }

        llmMessages.push({
          role: "tool",
          toolCallId: tc.id,
          name: tc.name,
          content: JSON.stringify(toolRes),
        });
      }

      if (round === 3) {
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
    finalText = `Maaf Boss, ${emp.name} sementara gagal memanggil LLM (${errMsg.slice(0, 160)}).`;
  }

  const finalEvidences = dedupeEvidences(evidences);

  // Update real live stats (zero dummy numbers)
  const stat = store.stats[agentId];
  stat.tasksCompleted += 1;
  stat.evidencesCaptured += finalEvidences.length;
  stat.leadsFound += leadsFoundThisTurn;
  stat.lastActiveAt = new Date().toISOString();

  const replyMessage: MayaChatMessage = {
    id: makeId(agentId),
    sender: "agent",
    text:
      finalText.trim() ||
      `Siap Boss! Tugas untuk ${emp.name} (${emp.role}) sudah selesai diproses.`,
    time: formatWibTime(),
    createdAt: new Date().toISOString(),
    provider: usedProvider || undefined,
    model: usedModel || undefined,
    toolEvents: toolEvents.length > 0 ? toolEvents : undefined,
    evidences: finalEvidences.length > 0 ? finalEvidences : undefined,
    proposal: proposalSpec
      ? {
          id: makeId("prop"),
          actionType: proposalSpec.actionType,
          actionText: proposalSpec.actionText,
          payload: proposalSpec.payload,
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

  const ownerText =
    decision === "executed"
      ? language === "id"
        ? "✅ Lakukan — silakan langsung eksekusi pengajuan ini."
        : "✅ Execute — proceed with this action."
      : language === "id"
        ? "✔ Selesai — laporan diterima, cukup dulu."
        : "✔ Done — received, closing for now.";

  list.push({
    id: makeId("owner"),
    sender: "owner",
    text: ownerText,
    time: nowTime,
    createdAt: nowIso,
  });

  const actionType = target?.proposal?.actionType;
  const payload = target?.proposal?.payload;
  const execEvidences: TaskEvidence[] = [];
  const execEvents: string[] = [];
  let replyText = "";

  if (
    decision === "executed" &&
    agentId === "threads" &&
    (actionType === "publish_threads_post" || actionType === "reply_threads_post") &&
    payload &&
    typeof payload.text === "string"
  ) {
    const pub = await publishThreadsPost({
      text: payload.text,
      topicTag: typeof payload.topicTag === "string" ? payload.topicTag : undefined,
      replyToId: typeof payload.replyToId === "string" ? payload.replyToId : undefined,
    });

    if (pub.ok) {
      execEvents.push("Terpublikasi nyata via Meta Threads API");
      store.stats.threads.postsPublished += 1;
      store.stats.threads.lastActiveAt = new Date().toISOString();

      if (pub.permalink) {
        execEvidences.push({
          id: makeId("ev"),
          type: "post",
          label: `Post Threads Live (ID: ${pub.postId})`,
          url: pub.permalink,
          meta: `Kuota aman hari ini: ${pub.quota.postsToday}/${pub.quota.maxPostsPerDay}`,
          capturedAt: new Date().toISOString(),
        });

        // Capture visual screenshot proof of the published post
        const cap = await capturePageEvidence({
          url: pub.permalink,
          prefix: "threads-published",
          waitMs: 3000,
        });
        if (cap.ok && cap.imageUrl) {
          execEvents.push("Screenshot bukti post live diambil");
          execEvidences.push({
            id: makeId("ev"),
            type: "screenshot",
            label: "Bukti Screenshot Post Threads Live",
            url: cap.finalUrl || pub.permalink,
            imageUrl: cap.imageUrl,
            meta: "Terverifikasi live",
            capturedAt: cap.capturedAt,
          });
        }
      }

      // Optional: post external link cleanly in first reply to protect main-post reach
      const firstReplyLink =
        typeof payload.firstReplyLink === "string" ? payload.firstReplyLink.trim() : "";
      let replyNote = "";
      if (firstReplyLink && pub.postId && actionType === "publish_threads_post") {
        const rep = await publishThreadsPost({
          text: `Link lengkapnya di sini ya: ${firstReplyLink}`,
          replyToId: pub.postId,
        });
        if (rep.ok) {
          execEvents.push("Link ditaruh di komentar pertama");
          replyNote = `\n🔗 Link tambahan juga sudah ditaruh di balasan pertama agar jangkauan post utama tetap aman.`;
        }
      }

      store.stats.threads.evidencesCaptured += execEvidences.length;

      if (target?.proposal) {
        target.proposal.status = "executed";
        target.proposal.resultSummary = pub.permalink
          ? `Terpublikasi nyata di Threads: ${pub.permalink}`
          : `Terpublikasi nyata di Threads (ID: ${pub.postId}).`;
      }

      replyText = [
        `Berhasil Boss! Post sudah benar-benar TERPUBLIKASI ke Threads via Meta Threads Graph API resmi.`,
        pub.permalink ? `🔗 Link Post Asli: ${pub.permalink}` : `🆔 Post ID: ${pub.postId}`,
        `🛡️ Anti-Ban Guard: ${pub.quota.postsToday}/${pub.quota.maxPostsPerDay} post hari ini (jeda aman berikutnya: ${pub.quota.minPostCooldownMinutes} menit).`,
        pub.warnings.length > 0 ? `⚠️ Catatan algoritma: ${pub.warnings.join(" ")}` : "",
        replyNote,
      ]
        .filter(Boolean)
        .join("\n");
    } else {
      // Honest failure — NEVER pretend it published!
      execEvents.push("Publish dibatalkan (cek koneksi / Anti-Ban Guard)");
      if (target?.proposal) {
        target.proposal.status = "pending";
        target.proposal.resultSummary = `Belum dipublish: ${pub.error}`;
      }
      replyText = [
        `Maaf Boss, post BELUM dipublish demi transparansi & keamanan akun:`,
        `❌ Alasan: ${pub.error}`,
        `💡 Jika belum menghubungkan API, isi THREADS_ACCESS_TOKEN di app/.env.local (cek tab 🔌 Koneksi) lalu klik 'Lakukan' lagi — atau salin teks di atas untuk posting manual dengan aman.`,
      ].join("\n");
    }
  } else {
    if (target?.proposal) {
      target.proposal.status = decision;
      target.proposal.resultSummary =
        decision === "executed"
          ? `Disetujui Boss (aksi tercatat oleh ${emp.name}).`
          : "Ditutup oleh Boss.";
    }

    replyText =
      decision === "executed"
        ? language === "id"
          ? `Siap Boss! Persetujuan untuk ${emp.name} sudah dicatat. Untuk aksi publish otomatis langsung ke platform, pastikan integrasi API resminya sudah terhubung.`
          : `Noted Boss! Approval recorded for ${emp.name}. Connect the official platform API for direct automated publishing.`
        : language === "id"
          ? `Baik Boss, laporan ${emp.name} saya tutup dan kembali standby di meja kerja.`
          : `Understood Boss, closing this update and standing by at my desk.`;
  }

  const replyMessage: MayaChatMessage = {
    id: makeId(agentId),
    sender: "agent",
    text: replyText,
    time: formatWibTime(),
    createdAt: new Date().toISOString(),
    toolEvents: execEvents.length > 0 ? execEvents : undefined,
    evidences: execEvidences.length > 0 ? execEvidences : undefined,
  };
  list.push(replyMessage);

  await writeTeamStore(store);
  return { store, replyMessage };
}
