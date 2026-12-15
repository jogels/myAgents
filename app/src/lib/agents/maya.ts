import {
  isSpecialistId,
  runSpecialistChat,
} from "@/lib/agents/specialist";
import {
  createGmailDraft,
  listRecentGmailMessages,
} from "@/lib/integrations/gmail";
import {
  createGoogleCalendarEvent,
  listGoogleCalendarEvents,
} from "@/lib/integrations/googleCalendar";
import {
  AllIntegrationsStatus,
  getAllIntegrationsStatus,
} from "@/lib/integrations/status";
import { sendTelegramMessage } from "@/lib/integrations/telegram";
import {
  sendWhatsAppMessage,
  triggerCustomWebhook,
} from "@/lib/integrations/whatsapp";
import {
  completeWithFreeRouter,
  getProviderStatuses,
  hasAnyConfiguredProvider,
} from "@/lib/llm/router";
import { LlmMessage, LlmToolDefinition } from "@/lib/llm/types";
import { EMPLOYEE_MAP } from "@/lib/officeLayout";
import {
  formatWibDateTime,
  formatWibTime,
  makeId,
  MayaChatMessage,
  MayaMemory,
  MayaPlan,
  MayaProposal,
  MayaReminder,
  MayaStoreData,
  MayaTask,
  ProposalActionType,
  readMayaStore,
  TaskCategory,
  TaskPriority,
  TaskStatus,
  writeMayaStore,
} from "@/lib/store/mayaStore";
import {
  makeProjectId,
  ProjectCategory,
  readProjectStore,
  writeProjectStore,
} from "@/lib/store/projectStore";
import {
  ChannelPlatform,
  computeDailyChannelMatrix,
  ContentEngine,
  makeChannelId,
  makeJobId,
  readStudioStore,
  WorkspaceId,
  writeStudioStore,
} from "@/lib/store/studioStore";
import { readTeamStore, SPECIALIST_IDS } from "@/lib/store/teamStore";
import { browsePageWithAutomation } from "@/lib/tools/browserAutomation";
import {
  compareRetailPrices,
  fetchWebpageText,
  searchWebLive,
} from "@/lib/tools/webResearch";

const MAYA_TOOLS: LlmToolDefinition[] = [
  {
    name: "list_plans_and_tasks",
    description:
      "Melihat daftar seluruh rencana (plans), task aktif/selesai, pengingat, dan proposal yang menunggu persetujuan Owner.",
    parameters: {
      type: "object",
      properties: {
        statusFilter: {
          type: "string",
          enum: ["all", "pending", "in_progress", "done"],
        },
      },
    },
  },
  {
    name: "create_plan",
    description: "Membuat rencana terstruktur baru untuk Owner.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        goal: { type: "string" },
        timeframe: { type: "string" },
        steps: { type: "array", items: { type: "string" } },
      },
      required: ["title", "goal", "steps"],
    },
  },
  {
    name: "create_task",
    description: "Menambahkan task baru ke daftar kerja Owner.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        notes: { type: "string" },
        dueDate: { type: "string" },
        priority: { type: "string", enum: ["low", "medium", "high"] },
        category: {
          type: "string",
          enum: ["personal", "business", "meeting", "reminder", "marketing", "sales"],
        },
        planId: { type: "string" },
      },
      required: ["title"],
    },
  },
  {
    name: "update_task_status",
    description: "Memperbarui status atau deadline task yang sudah ada.",
    parameters: {
      type: "object",
      properties: {
        taskId: { type: "string", description: "ID atau sebagian judul task" },
        status: { type: "string", enum: ["pending", "in_progress", "done"] },
        dueDate: { type: "string" },
      },
      required: ["taskId", "status"],
    },
  },
  {
    name: "save_memory",
    description:
      "Menyimpan fakta/preferensi jangka panjang tentang Boss (merek favorit, info bisnis, kontak penting, gaya bahasa, alamat, dll) agar selalu diingat di masa depan.",
    parameters: {
      type: "object",
      properties: {
        key: { type: "string", description: "Label singkat, misal 'susu_favorit' atau 'brand_bisnis'" },
        value: { type: "string", description: "Isi memori yang diingat" },
        category: {
          type: "string",
          enum: ["preference", "business", "contact", "shopping", "general"],
        },
      },
      required: ["key", "value"],
    },
  },
  {
    name: "create_reminder",
    description:
      "Membuat pengingat PROAKTIF otomatis. Saat waktunya tiba, Hidayati akan otomatis mengirim pesan pengingat ke Telegram/WhatsApp Boss tanpa perlu diminta lagi.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Judul pengingat" },
        message: { type: "string", description: "Isi pesan pengingat" },
        triggerAtIso: {
          type: "string",
          description: "Waktu kirim ISO 8601 WIB, contoh '2026-11-27T15:00:00+07:00'",
        },
        repeat: {
          type: "string",
          enum: ["none", "daily", "weekly"],
          description: "Pengulangan otomatis (default: none)",
        },
        channel: {
          type: "string",
          enum: ["telegram", "whatsapp", "both"],
          description: "Channel pengiriman (default: telegram)",
        },
      },
      required: ["title", "message", "triggerAtIso"],
    },
  },
  {
    name: "search_web",
    description:
      "Mencari informasi live di internet (berita, promo, harga, tren pasar, rekomendasi tempat/produk, dll).",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Kata kunci pencarian" },
      },
      required: ["query"],
    },
  },
  {
    name: "compare_prices",
    description:
      "Membandingkan harga suatu produk secara paralel di beberapa aplikasi belanja sekaligus (default: Astro, KlikIndomaret, Alfagift/Alfamidi; bisa custom seperti Tokopedia, Shopee, Blibli).",
    parameters: {
      type: "object",
      properties: {
        product: { type: "string", description: "Nama produk & ukuran, misal 'beras rojolele 5kg'" },
        stores: {
          type: "array",
          description: "Daftar toko/aplikasi yang dibandingkan",
          items: { type: "string" },
        },
      },
      required: ["product"],
    },
  },
  {
    name: "browse_page_automation",
    description:
      "Membuka halaman website JS-rendered (seperti KlikIndomaret, Alfagift, Astro web, marketplace) menggunakan modul Browser Automation (Playwright + profil login tersimpan Boss) untuk membaca harga live yang tidak muncul di search biasa.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL lengkap https://..." },
      },
      required: ["url"],
    },
  },
  {
    name: "fetch_webpage",
    description: "Membaca isi teks & harga dari satu URL web publik dengan cepat.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL lengkap https://..." },
      },
      required: ["url"],
    },
  },
  {
    name: "list_projects",
    description: "Melihat seluruh daftar project milik Boss di menu Projects Hub.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "create_project",
    description:
      "Menambahkan project baru secara otomatis ke Projects Hub milik Boss (database). Panggil langsung setiap kali Boss menceritakan atau memulai project/inisiatif/klien baru tanpa perlu menunggu Boss input manual di UI!",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Nama project" },
        description: { type: "string", description: "Deskripsi tujuan project" },
        category: {
          type: "string",
          enum: ["business", "marketing", "product", "research", "personal"],
        },
        targetDate: { type: "string", description: "Target waktu selesai" },
        milestones: {
          type: "array",
          description: "Daftar milestone utama",
          items: { type: "string" },
        },
      },
      required: ["name"],
    },
  },
  {
    name: "update_project",
    description:
      "Memperbarui project yang sudah ada di Projects Hub (update % progres, ubah status, tambah milestone baru, atau tandai milestone selesai berdasarkan nama/ID project).",
    parameters: {
      type: "object",
      properties: {
        projectQuery: {
          type: "string",
          description: "ID project atau sebagian nama project yang ingin di-update",
        },
        status: {
          type: "string",
          enum: ["planning", "active", "paused", "completed"],
        },
        progress: {
          type: "number",
          description: "Persentase progres 0-100 (opsional, otomatis dihitung jika milestone diubah)",
        },
        targetDate: { type: "string", description: "Target waktu selesai baru" },
        description: { type: "string", description: "Deskripsi terbaru" },
        addMilestones: {
          type: "array",
          items: { type: "string" },
          description: "Milestone baru yang ditambahkan",
        },
        completeMilestone: {
          type: "string",
          description: "ID atau sebagian judul milestone yang sudah selesai",
        },
      },
      required: ["projectQuery"],
    },
  },
  {
    name: "delete_project",
    description:
      "Menghapus project dari Projects Hub jika Boss eksplisit meminta menghapus atau membatalkan project.",
    parameters: {
      type: "object",
      properties: {
        projectQuery: {
          type: "string",
          description: "ID atau sebagian nama project yang dihapus",
        },
      },
      required: ["projectQuery"],
    },
  },
  {
    name: "list_studio_status",
    description:
      "Melihat seluruh daftar akun/channel di Studio Control Tower (Personal, Clipper Network, Animation Code-to-Video), target tayang harian, dan antrean video/konten yang menunggu review.",
    parameters: {
      type: "object",
      properties: {
        workspace: {
          type: "string",
          enum: ["all", "personal", "clipper", "animation"],
        },
      },
    },
  },
  {
    name: "create_studio_channel",
    description:
      "Mendaftarkan akun/channel baru ke Studio Control Tower (misal akun Clipper TikTok/Shorts atau akun Animasi Code-to-Video) lengkap dengan isolasi anti-ban mode warm-up.",
    parameters: {
      type: "object",
      properties: {
        workspace: {
          type: "string",
          enum: ["personal", "clipper", "animation"],
        },
        name: { type: "string", description: "Nama akun/channel" },
        handle: { type: "string", description: "Username/handle misal @cliptech.id" },
        platform: {
          type: "string",
          enum: ["tiktok", "youtube", "instagram", "threads", "facebook"],
        },
        niche: { type: "string", description: "Niche/topik utama akun" },
        engine: {
          type: "string",
          enum: ["remotion_code2video", "clipper_ffmpeg", "manual"],
        },
        templateId: { type: "string", description: "Nama template video (opsional)" },
        targetPostsPerDay: { type: "number", description: "Target post harian (1-6)" },
        warmupMode: {
          type: "boolean",
          description: "Mode warm-up anti-ban maks 1 post/hari (default true)",
        },
      },
      required: ["workspace", "name", "platform"],
    },
  },
  {
    name: "create_studio_job",
    description:
      "Membuat job konten/video baru di pipeline Studio (Clipper atau Code-to-Video Animasi) untuk salah satu akun/channel yang sudah terdaftar.",
    parameters: {
      type: "object",
      properties: {
        channelQuery: {
          type: "string",
          description: "ID, nama, atau handle channel target",
        },
        title: { type: "string", description: "Judul konten/video" },
        hook: { type: "string", description: "Hook 3 detik pertama" },
        script: { type: "string", description: "Naskah voiceover/konten" },
        sourceUrl: {
          type: "string",
          description: "URL video sumber (khusus akun Clipper, opsional)",
        },
      },
      required: ["channelQuery", "title"],
    },
  },
  {
    name: "delegate_to_agent",
    description:
      "MENYURUH avatar/agent divisi Marketing lain bekerja secara nyata! Agent tersebut akan langsung menjalankan AI-nya, membuat draft nyata di Room Chat-nya, dan melaporkan hasilnya kembali ke kamu.",
    parameters: {
      type: "object",
      properties: {
        agentId: {
          type: "string",
          enum: ["threads", "instagram", "reddit", "facebook", "tiktok", "youtube"],
          description:
            "threads=Nadia, instagram=Sarah, reddit=Raka, facebook=Bima, tiktok=Kira, youtube=Dion",
        },
        instruction: {
          type: "string",
          description: "Instruksi kerja yang jelas untuk agent tersebut",
        },
      },
      required: ["agentId", "instruction"],
    },
  },
  {
    name: "list_team_status",
    description:
      "Melihat status kerja terbaru & jumlah pengajuan pending dari seluruh 6 spesialis Marketing (dan divisi Sales).",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "list_google_calendar_events",
    description: "Membaca jadwal nyata dari Google Calendar Owner (read-only).",
    parameters: {
      type: "object",
      properties: {
        daysAhead: { type: "number", description: "Jumlah hari ke depan (default 7)" },
      },
    },
  },
  {
    name: "create_google_calendar_event",
    description:
      "Langsung membuat jadwal di Google Calendar. Gunakan HANYA jika Boss minta 'langsung jadwalkan sekarang'; jika tidak, ajukan lewat propose_owner_action.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string" },
        startIso: { type: "string" },
        endIso: { type: "string" },
        description: { type: "string" },
        location: { type: "string" },
      },
      required: ["summary", "startIso"],
    },
  },
  {
    name: "list_recent_emails",
    description: "Membaca ringkasan email terbaru di inbox Gmail Boss (jika Google terhubung).",
    parameters: {
      type: "object",
      properties: {
        maxResults: { type: "number", description: "Jumlah email (default 5)" },
      },
    },
  },
  {
    name: "create_gmail_draft",
    description: "Menyiapkan draf balasan email di Gmail Boss (aman, belum dikirim otomatis).",
    parameters: {
      type: "object",
      properties: {
        to: { type: "string" },
        subject: { type: "string" },
        body: { type: "string" },
      },
      required: ["to", "subject", "body"],
    },
  },
  {
    name: "send_telegram_message",
    description:
      "Langsung mengirim pesan ke Telegram Owner (gunakan hanya jika diminta langsung kirim).",
    parameters: {
      type: "object",
      properties: {
        text: { type: "string" },
        chatId: { type: "string" },
      },
      required: ["text"],
    },
  },
  {
    name: "send_whatsapp_message",
    description:
      "Langsung mengirim pesan WhatsApp (gunakan hanya jika diminta langsung kirim).",
    parameters: {
      type: "object",
      properties: {
        text: { type: "string" },
        to: { type: "string" },
      },
      required: ["text"],
    },
  },
  {
    name: "propose_owner_action",
    description:
      "Mengajukan proposal aksi resmi yang menampilkan tombol 'Lakukan' dan 'Selesai' kepada Boss.",
    parameters: {
      type: "object",
      properties: {
        actionType: {
          type: "string",
          enum: [
            "execute_plan",
            "create_tasks",
            "schedule_calendar",
            "send_telegram",
            "send_whatsapp",
            "trigger_webhook",
            "delegate_team",
            "general",
          ],
        },
        actionText: { type: "string" },
        planId: { type: "string" },
        taskTitles: { type: "array", items: { type: "string" } },
        eventTitle: { type: "string" },
        eventStartIso: { type: "string" },
        eventEndIso: { type: "string" },
        eventDescription: { type: "string" },
        eventLocation: { type: "string" },
        messageText: { type: "string" },
        recipient: { type: "string" },
        webhookEvent: { type: "string" },
      },
      required: ["actionType", "actionText"],
    },
  },
];

async function buildMayaSystemPrompt(
  store: MayaStoreData,
  integrations: AllIntegrationsStatus,
  language: "id" | "en",
): Promise<string> {
  const nowDate = new Date();
  const nowStr = formatWibDateTime(nowDate);
  const nowIsoWib =
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .format(nowDate)
      .replace(" ", "T") + "+07:00";

  const [projectStore, studioStore] = await Promise.all([
    readProjectStore(),
    readStudioStore(),
  ]);
  const studioMatrix = computeDailyChannelMatrix(studioStore);
  const studioSummary =
    studioStore.channels.length > 0
      ? studioStore.channels
          .slice(0, 10)
          .map((c) => {
            const m = studioMatrix[c.id];
            return `- [${c.workspace}/${c.platform}/${c.engine}] ${c.name} (${c.handle || "-"}) · hari ini ${m?.publishedToday ?? 0}/${m?.targetPostsPerDay ?? c.targetPostsPerDay} · antrean ${m?.inQueue ?? 0} · review ${m?.inReview ?? 0}`;
          })
          .join("\n")
      : "- Belum ada akun Clipper/Animasi terdaftar di Studio Control Tower.";
  const activePlans = store.plans.filter((p) => p.status !== "completed");
  const openTasks = store.tasks.filter((t) => t.status !== "done");
  const activeReminders = store.reminders.filter((r) => r.status === "scheduled");

  const memoriesSummary =
    store.memories.length > 0
      ? store.memories
          .slice(-15)
          .map((m) => `- [${m.category}] ${m.key}: ${m.value}`)
          .join("\n")
      : "- Belum ada catatan memori khusus.";

  const projectsSummary =
    projectStore.projects.length > 0
      ? projectStore.projects
          .slice(0, 8)
          .map((p) => `- [${p.status} ${p.progress}%] ${p.name}: ${p.description}`)
          .join("\n")
      : "- Belum ada project.";

  const remindersSummary =
    activeReminders.length > 0
      ? activeReminders
          .slice(0, 6)
          .map((r) => `- ${r.title} @ ${r.triggerAtIso} (${r.repeat}, ${r.channel})`)
          .join("\n")
      : "- Belum ada pengingat terjadwal.";

  const calState = integrations.googleCalendar.connected
    ? `TERHUBUNG (${integrations.googleCalendar.email || "Google Workspace"})`
    : "Belum terhubung (tab 🔌 Koneksi)";
  const tgState = integrations.telegram.configured
    ? `TERHUBUNG (Chat ID: ${integrations.telegram.chatId})`
    : "Belum terhubung";
  const waState = integrations.whatsapp.configured
    ? `TERHUBUNG (${integrations.whatsapp.mode})`
    : "Belum terhubung";
  const browserState = integrations.browserAutomation.available
    ? `SIAP (${integrations.browserAutomation.browserName}${integrations.browserAutomation.profileExists ? " + sesi login tersimpan" : ""})`
    : "Browser lokal tidak ditemukan";

  const langHint =
    language === "id"
      ? "Gunakan Bahasa Indonesia yang cerdas, hangat, ringkas, profesional, dan panggil pengguna dengan 'Boss'."
      : "Respond in smart, warm, concise executive English and address the user as 'Boss'.";

  return [
    "Kamu adalah Hidayati, Super Owner Assistant & Manajer Kantor Virtual di MyAgents HQ.",
    langHint,
    `Waktu sekarang (WIB / Asia/Jakarta): ${nowStr} (ISO referensi: ${nowIsoWib}).`,
    "",
    "TIM & DIVISI YANG BISA KAMU ATUR LANGSUNG (`delegate_to_agent`):",
    "- Executive: Hidayati (kamu — Manajer & Asisten Pribadi Boss)",
    "- Marketing (6 spesialis AI AKTIF — bisa langsung kamu suruh bekerja nyata!):",
    "  * threads -> Nadia (Threads Specialist)",
    "  * instagram -> Sarah (Instagram Specialist)",
    "  * reddit -> Raka (Reddit Specialist)",
    "  * facebook -> Bima (Facebook Specialist)",
    "  * tiktok -> Kira (TikTok Specialist)",
    "  * youtube -> Dion (YouTube Specialist)",
    "- Sales: 0 agent (saat ini masih kosong)",
    "",
    "STATUS KONEKSI NYATA:",
    `- Google Calendar & Gmail: ${calState}`,
    `- Telegram Bot 2-Arah: ${tgState}`,
    `- WhatsApp: ${waState}`,
    `- Browser Automation (Playwright): ${browserState}`,
    "",
    "KEMAMPUAN SUPER KAMU:",
    "1. RISET & BANDINGKAN HARGA: Jika Boss tanya perbandingan harga (Astro, KlikIndomaret, Alfamidi/Alfagift, Tokopedia, Shopee, dll), gunakan `compare_prices` atau `search_web` terlebih dahulu; jika butuh cek URL halaman JS/member yang sudah dilogin Boss, gunakan `browse_page_automation`. Sajikan tabel/poin perbandingan harga + rekomendasi paling hemat!",
    "2. PENGINGAT PROAKTIF: Jika Boss minta diingatkan pada jam tertentu (atau briefing pagi harian), langsung panggil `create_reminder` dengan `triggerAtIso` akurat berdasarkan waktu WIB sekarang!",
    "3. DELEGASI KE AVATAR LAIN: Jika Boss menyuruh kamu meminta Nadia/Sarah/Raka/Bima/Kira/Dion mengerjakan tugas konten/riset, LANGSUNG panggil `delegate_to_agent` agar agent tersebut benar-benar bekerja dan menghasilkan draft nyata, lalu rangkum hasilnya ke Boss!",
    "4. LONG-TERM MEMORY: Jika Boss menyebut preferensi/fakta penting (produk favorit, info bisnis, alamat, kebiasaan), simpan dengan `save_memory`.",
    "5. PROJECT HUB OTOMATIS (MANDIRI): Setiap kali Boss menyebut project baru, bisnis baru, atau pekerjaan klien baru (baik di web maupun Telegram) yang belum ada di daftar project, LANGSUNG panggil `create_project` sendiri lengkap dengan milestone awal tanpa menunggu Boss input manual di UI! Jika Boss melaporkan progres atau menyelesaikan tahapan, langsung panggil `update_project`.",
    "6. EXECUTIVE PRODUCER STUDIO (MULTI-AKUN CLIPPER & CODE-TO-VIDEO): Gunakan `list_studio_status`, `create_studio_channel`, dan `create_studio_job` untuk mengelola banyak akun Clipper, Animasi Code-to-Video, dan Personal secara terpisah dengan isolasi anti-ban mode warm-up.",
    "7. KENDALI PENUH OWNER: Untuk aksi eksternal besar (buat jadwal Google Calendar, kirim pesan ke pihak lain, eksekusi rencana), ajukan lewat `propose_owner_action` agar muncul tombol Lakukan / Selesai (kecuali Boss eksplisit bilang 'langsung jalankan sekarang').",
    "",
    "MEMORI JANGKA PANJANG TENTANG BOSS:",
    memoriesSummary,
    "",
    `KUMPULAN PROJECT AKTIF (${projectStore.projects.length}):`,
    projectsSummary,
    "",
    `STUDIO CONTROL TOWER — MULTI-AKUN (${studioStore.channels.length} AKUN, ${studioStore.jobs.length} JOB):`,
    studioSummary,
    "",
    `PENGINGAT OTOMATIS TERJADWAL (${activeReminders.length}):`,
    remindersSummary,
    "",
    `RENCANA AKTIF: ${activePlans.length} | TASK TERBUKA: ${openTasks.length}`,
  ].join("\n");
}

async function executeMayaTool(
  store: MayaStoreData,
  toolName: string,
  args: Record<string, unknown>,
  createdProposals: MayaProposal[],
  toolEvents: string[],
  delegatedAgents: Array<{ agentId: string; summary: string }>,
  language: "id" | "en",
): Promise<Record<string, unknown>> {
  const nowIso = new Date().toISOString();

  if (toolName === "list_plans_and_tasks") {
    const filter = String(args.statusFilter || "all");
    const tasks =
      filter === "all"
        ? store.tasks
        : store.tasks.filter((t) => t.status === filter);
    return {
      plans: store.plans,
      tasks,
      reminders: store.reminders.filter((r) => r.status === "scheduled"),
      pendingProposals: store.proposals.filter((p) => p.status === "pending"),
    };
  }

  if (toolName === "create_plan") {
    const title = String(args.title || "Rencana Baru").trim();
    const goal = String(args.goal || title).trim();
    const timeframe = String(args.timeframe || "Minggu ini").trim();
    const rawSteps = Array.isArray(args.steps)
      ? args.steps.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const plan: MayaPlan = {
      id: makeId("plan"),
      title,
      goal,
      timeframe,
      steps: rawSteps.length > 0 ? rawSteps : [goal],
      status: "draft",
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.plans.push(plan);
    toolEvents.push(`Rencana dibuat: ${plan.title}`);
    return { ok: true, plan };
  }

  if (toolName === "create_task") {
    const title = String(args.title || "").trim();
    if (!title) return { ok: false, error: "Title is required" };
    const validPriorities = new Set<TaskPriority>(["low", "medium", "high"]);
    const validCategories = new Set<TaskCategory>([
      "personal",
      "business",
      "meeting",
      "reminder",
      "marketing",
      "sales",
    ]);
    const task: MayaTask = {
      id: makeId("task"),
      title,
      notes: args.notes ? String(args.notes).trim() : undefined,
      dueDate: args.dueDate ? String(args.dueDate).trim() : undefined,
      priority: validPriorities.has(args.priority as TaskPriority)
        ? (args.priority as TaskPriority)
        : "medium",
      category: validCategories.has(args.category as TaskCategory)
        ? (args.category as TaskCategory)
        : "business",
      status: "pending",
      planId: args.planId ? String(args.planId).trim() : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.tasks.push(task);
    toolEvents.push(`Task ditambahkan: ${task.title}`);
    return { ok: true, task };
  }

  if (toolName === "update_task_status") {
    const query = String(args.taskId || "").trim().toLowerCase();
    const validStatuses = new Set<TaskStatus>(["pending", "in_progress", "done"]);
    const nextStatus = validStatuses.has(args.status as TaskStatus)
      ? (args.status as TaskStatus)
      : "done";

    const target = store.tasks.find(
      (t) => t.id.toLowerCase() === query || t.title.toLowerCase().includes(query),
    );
    if (!target) return { ok: false, error: `Task '${query}' tidak ditemukan.` };
    target.status = nextStatus;
    if (args.dueDate) target.dueDate = String(args.dueDate).trim();
    target.updatedAt = nowIso;
    toolEvents.push(`Task "${target.title}" -> ${nextStatus}`);
    return { ok: true, task: target };
  }

  if (toolName === "save_memory") {
    const key = String(args.key || "").trim();
    const value = String(args.value || "").trim();
    if (!key || !value) return { ok: false, error: "key dan value wajib diisi" };
    const validCats = new Set<MayaMemory["category"]>([
      "preference",
      "business",
      "contact",
      "shopping",
      "general",
    ]);
    const category = validCats.has(args.category as MayaMemory["category"])
      ? (args.category as MayaMemory["category"])
      : "general";

    const existing = store.memories.find(
      (m) => m.key.toLowerCase() === key.toLowerCase(),
    );
    if (existing) {
      existing.value = value;
      existing.category = category;
      existing.updatedAt = nowIso;
    } else {
      store.memories.push({
        id: makeId("mem"),
        key,
        value,
        category,
        updatedAt: nowIso,
      });
    }
    toolEvents.push(`Memori disimpan: ${key}`);
    return { ok: true, key, value };
  }

  if (toolName === "create_reminder") {
    const title = String(args.title || "Pengingat").trim();
    const message = String(args.message || title).trim();
    const triggerAtIso = String(args.triggerAtIso || "").trim();
    if (!triggerAtIso || !Number.isFinite(Date.parse(triggerAtIso))) {
      return { ok: false, error: "triggerAtIso tidak valid (gunakan ISO 8601 WIB)" };
    }
    const repeat =
      args.repeat === "daily" || args.repeat === "weekly" ? args.repeat : "none";
    const channel =
      args.channel === "whatsapp" || args.channel === "both"
        ? args.channel
        : "telegram";

    const reminder: MayaReminder = {
      id: makeId("rem"),
      title,
      message,
      triggerAtIso,
      repeat,
      channel,
      status: "scheduled",
      createdAt: nowIso,
    };
    store.reminders.push(reminder);
    toolEvents.push(`Pengingat dijadwalkan: ${title}`);
    return { ok: true, reminder };
  }

  if (toolName === "search_web") {
    const query = String(args.query || "").trim();
    if (!query) return { ok: false, error: "query wajib diisi" };
    const res = await searchWebLive(query, 6);
    toolEvents.push(`Riset web: ${query}`);
    return res;
  }

  if (toolName === "compare_prices") {
    const product = String(args.product || "").trim();
    if (!product) return { ok: false, error: "product wajib diisi" };
    const stores = Array.isArray(args.stores)
      ? args.stores.map((s) => String(s).trim()).filter(Boolean)
      : undefined;
    const res = await compareRetailPrices({ product, stores });
    toolEvents.push(`Bandingkan harga: ${product}`);
    return res;
  }

  if (toolName === "browse_page_automation") {
    const url = String(args.url || "").trim();
    if (!url) return { ok: false, error: "url wajib diisi" };
    const res = await browsePageWithAutomation({ url });
    toolEvents.push(`Browser Automation: ${new URL(url).hostname}`);
    return res;
  }

  if (toolName === "fetch_webpage") {
    const url = String(args.url || "").trim();
    if (!url) return { ok: false, error: "url wajib diisi" };
    const res = await fetchWebpageText(url);
    toolEvents.push(`Baca halaman web`);
    return res;
  }

  if (toolName === "list_projects") {
    const projectStore = await readProjectStore();
    return { ok: true, projects: projectStore.projects };
  }

  if (toolName === "create_project") {
    const name = String(args.name || "").trim();
    if (!name) return { ok: false, error: "name wajib diisi" };
    const projectStore = await readProjectStore();
    const existing = projectStore.projects.find(
      (p) => p.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      return {
        ok: true,
        alreadyExists: true,
        project: existing,
        note: "Project dengan nama ini sudah ada. Gunakan update_project jika ingin memperbaruinya.",
      };
    }
    const validCats = new Set<ProjectCategory>([
      "business",
      "marketing",
      "product",
      "research",
      "personal",
    ]);
    const category = validCats.has(args.category as ProjectCategory)
      ? (args.category as ProjectCategory)
      : "business";
    const milestones = Array.isArray(args.milestones)
      ? args.milestones
          .map((t) => String(t).trim())
          .filter(Boolean)
          .map((title, idx) => ({ id: `ms-${Date.now()}-${idx}`, title, done: false }))
      : [];
    const proj = {
      id: makeProjectId(),
      name,
      description: String(args.description || "").trim(),
      category,
      status: "active" as const,
      progress: 0,
      targetDate: args.targetDate ? String(args.targetDate).trim() : undefined,
      assignedAgents: ["assistant" as const],
      milestones,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    projectStore.projects.unshift(proj);
    await writeProjectStore(projectStore);
    toolEvents.push(`Project dibuat otomatis: ${name}`);
    return { ok: true, project: proj };
  }

  if (toolName === "update_project") {
    const query = String(args.projectQuery || "").trim().toLowerCase();
    if (!query) return { ok: false, error: "projectQuery wajib diisi" };
    const projectStore = await readProjectStore();
    const proj = projectStore.projects.find(
      (p) => p.id.toLowerCase() === query || p.name.toLowerCase().includes(query),
    );
    if (!proj) {
      return {
        ok: false,
        error: `Project '${args.projectQuery}' tidak ditemukan di Projects Hub.`,
      };
    }

    if (
      args.status === "planning" ||
      args.status === "active" ||
      args.status === "paused" ||
      args.status === "completed"
    ) {
      proj.status = args.status;
    }
    if (typeof args.targetDate === "string" && args.targetDate.trim()) {
      proj.targetDate = args.targetDate.trim();
    }
    if (typeof args.description === "string" && args.description.trim()) {
      proj.description = args.description.trim();
    }

    let milestoneTouched = false;
    if (Array.isArray(args.addMilestones)) {
      for (const rawTitle of args.addMilestones) {
        const title = String(rawTitle || "").trim();
        if (!title) continue;
        proj.milestones.push({
          id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title,
          done: false,
        });
        milestoneTouched = true;
      }
    }

    if (typeof args.completeMilestone === "string" && args.completeMilestone.trim()) {
      const mQuery = args.completeMilestone.trim().toLowerCase();
      const targetMs = proj.milestones.find(
        (m) => m.id.toLowerCase() === mQuery || m.title.toLowerCase().includes(mQuery),
      );
      if (targetMs) {
        targetMs.done = true;
        milestoneTouched = true;
      }
    }

    if (milestoneTouched && proj.milestones.length > 0) {
      const doneCount = proj.milestones.filter((m) => m.done).length;
      proj.progress = Math.round((doneCount / proj.milestones.length) * 100);
      if (proj.progress === 100) proj.status = "completed";
    } else if (typeof args.progress === "number" && Number.isFinite(args.progress)) {
      proj.progress = Math.min(100, Math.max(0, Math.round(args.progress)));
      if (proj.progress === 100) proj.status = "completed";
    }

    proj.updatedAt = nowIso;
    await writeProjectStore(projectStore);
    toolEvents.push(`Project diperbarui: ${proj.name} (${proj.progress}%)`);
    return { ok: true, project: proj };
  }

  if (toolName === "delete_project") {
    const query = String(args.projectQuery || "").trim().toLowerCase();
    if (!query) return { ok: false, error: "projectQuery wajib diisi" };
    const projectStore = await readProjectStore();
    const proj = projectStore.projects.find(
      (p) => p.id.toLowerCase() === query || p.name.toLowerCase().includes(query),
    );
    if (!proj) {
      return { ok: false, error: `Project '${args.projectQuery}' tidak ditemukan.` };
    }
    projectStore.projects = projectStore.projects.filter((p) => p.id !== proj.id);
    await writeProjectStore(projectStore);
    toolEvents.push(`Project dihapus: ${proj.name}`);
    return { ok: true, deleted: proj.name };
  }

  if (toolName === "list_studio_status") {
    const studioStore = await readStudioStore();
    const ws = String(args.workspace || "all");
    const channels =
      ws === "personal" || ws === "clipper" || ws === "animation"
        ? studioStore.channels.filter((c) => c.workspace === ws)
        : studioStore.channels;
    const matrix = computeDailyChannelMatrix(studioStore);
    return {
      ok: true,
      totalChannels: channels.length,
      totalJobs: studioStore.jobs.length,
      channels: channels.map((c) => ({ ...c, daily: matrix[c.id] })),
      recentJobs: studioStore.jobs.slice(0, 10),
    };
  }

  if (toolName === "create_studio_channel") {
    const name = String(args.name || "").trim();
    if (!name) return { ok: false, error: "name wajib diisi" };
    const studioStore = await readStudioStore();
    const workspace: WorkspaceId =
      args.workspace === "personal" ||
      args.workspace === "clipper" ||
      args.workspace === "animation"
        ? args.workspace
        : "clipper";
    const platform: ChannelPlatform =
      args.platform === "tiktok" ||
      args.platform === "youtube" ||
      args.platform === "instagram" ||
      args.platform === "threads" ||
      args.platform === "facebook"
        ? args.platform
        : "tiktok";
    const defaultEngine: ContentEngine =
      workspace === "animation"
        ? "remotion_code2video"
        : workspace === "clipper"
          ? "clipper_ffmpeg"
          : "manual";
    const engine: ContentEngine =
      args.engine === "remotion_code2video" ||
      args.engine === "clipper_ffmpeg" ||
      args.engine === "manual"
        ? args.engine
        : defaultEngine;
    const warmupMode = args.warmupMode !== false;

    const channel = {
      id: makeChannelId(),
      workspace,
      name,
      handle: String(args.handle || "").trim(),
      platform,
      niche: String(args.niche || "").trim(),
      engine,
      templateId:
        String(args.templateId || "").trim() ||
        (engine === "remotion_code2video"
          ? "anim-explainer-9x16"
          : engine === "clipper_ffmpeg"
            ? "clipper-karaoke-9x16"
            : "standard-post"),
      brandColor:
        workspace === "animation"
          ? "#a855f7"
          : workspace === "clipper"
            ? "#38bdf8"
            : "#f59e0b",
      targetPostsPerDay: Math.min(Math.max(Number(args.targetPostsPerDay) || 1, 1), 6),
      warmupMode,
      status: (warmupMode ? "warmup" : "active") as "warmup" | "active",
      notes: "",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    studioStore.channels.unshift(channel);
    await writeStudioStore(studioStore);
    toolEvents.push(`Channel Studio ditambahkan: ${name} (${workspace}/${platform})`);
    return { ok: true, channel };
  }

  if (toolName === "create_studio_job") {
    const chQuery = String(args.channelQuery || "").trim().toLowerCase();
    const title = String(args.title || "").trim();
    if (!chQuery || !title) {
      return { ok: false, error: "channelQuery dan title wajib diisi" };
    }
    const studioStore = await readStudioStore();
    const ch = studioStore.channels.find(
      (c) =>
        c.id.toLowerCase() === chQuery ||
        c.name.toLowerCase().includes(chQuery) ||
        c.handle.toLowerCase().includes(chQuery),
    );
    if (!ch) {
      return {
        ok: false,
        error: `Channel '${args.channelQuery}' belum terdaftar di Studio Control Tower.`,
      };
    }

    const hook = String(args.hook || "").trim();
    const script = String(args.script || "").trim();
    const job = {
      id: makeJobId(),
      channelId: ch.id,
      workspace: ch.workspace,
      title,
      hook,
      script,
      engine: ch.engine,
      status: (script ? "scripted" : "idea") as "scripted" | "idea",
      sourceUrl: args.sourceUrl ? String(args.sourceUrl).trim() : undefined,
      notes: "Dibuat oleh Hidayati",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    studioStore.jobs.unshift(job);
    await writeStudioStore(studioStore);
    toolEvents.push(`Job Studio dibuat: ${title} (${ch.name})`);
    return { ok: true, job, channel: ch.name };
  }

  if (toolName === "delegate_to_agent") {
    const agentId = String(args.agentId || "").trim().toLowerCase();
    const instruction = String(args.instruction || "").trim();
    if (!isSpecialistId(agentId)) {
      return {
        ok: false,
        error: `agentId '${agentId}' tidak valid. Pilih: threads, instagram, reddit, facebook, tiktok, youtube.`,
      };
    }
    if (!instruction) return { ok: false, error: "instruction wajib diisi" };

    const emp = EMPLOYEE_MAP[agentId];
    const result = await runSpecialistChat({
      agentId,
      userText: instruction,
      language,
      delegatedByHidayati: true,
    });
    delegatedAgents.push({
      agentId,
      summary: result.replyMessage.text.slice(0, 140),
    });
    toolEvents.push(`Delegasi ke ${emp.name} (${emp.role})`);
    return {
      ok: true,
      agentName: emp.name,
      role: emp.role,
      deliverable: result.replyMessage.text,
      proposal: result.replyMessage.proposal?.actionText,
    };
  }

  if (toolName === "list_team_status") {
    const teamStore = await readTeamStore();
    const summary = SPECIALIST_IDS.map((id) => {
      const emp = EMPLOYEE_MAP[id];
      const msgs = teamStore.chats[id] ?? [];
      const pending = msgs.filter((m) => m.proposal?.status === "pending").length;
      const latest = msgs.at(-1)?.text?.slice(0, 140) || "";
      return {
        id,
        name: emp.name,
        role: emp.role,
        division: emp.division,
        pendingProposals: pending,
        latestMessage: latest,
      };
    });
    return {
      ok: true,
      marketingTeam: summary,
      salesTeam: [],
    };
  }

  if (toolName === "list_google_calendar_events") {
    const daysAhead =
      typeof args.daysAhead === "number" ? args.daysAhead : Number(args.daysAhead || 7);
    const res = await listGoogleCalendarEvents({ daysAhead });
    if (res.ok) {
      toolEvents.push(`Google Calendar dicek (${res.events?.length ?? 0} jadwal)`);
    }
    return res;
  }

  if (toolName === "create_google_calendar_event") {
    const summary = String(args.summary || "").trim();
    const startIso = String(args.startIso || "").trim();
    if (!summary || !startIso) {
      return { ok: false, error: "summary dan startIso wajib diisi." };
    }
    const res = await createGoogleCalendarEvent({
      summary,
      startIso,
      endIso: args.endIso ? String(args.endIso) : undefined,
      description: args.description ? String(args.description) : undefined,
      location: args.location ? String(args.location) : undefined,
    });
    if (res.ok) toolEvents.push(`Google Calendar dibuat: ${summary}`);
    return res;
  }

  if (toolName === "list_recent_emails") {
    const maxResults =
      typeof args.maxResults === "number" ? args.maxResults : Number(args.maxResults || 5);
    const res = await listRecentGmailMessages(maxResults);
    if (res.ok) toolEvents.push(`Gmail dicek (${res.messages?.length ?? 0} email)`);
    return res;
  }

  if (toolName === "create_gmail_draft") {
    const to = String(args.to || "").trim();
    const subject = String(args.subject || "").trim();
    const body = String(args.body || "").trim();
    if (!to || !subject) return { ok: false, error: "to dan subject wajib diisi" };
    const res = await createGmailDraft({ to, subject, body });
    if (res.ok) toolEvents.push(`Draf Gmail dibuat: ${subject}`);
    return res;
  }

  if (toolName === "send_telegram_message") {
    const text = String(args.text || "").trim();
    if (!text) return { ok: false, error: "text wajib diisi." };
    const res = await sendTelegramMessage({
      text,
      chatId: args.chatId ? String(args.chatId) : undefined,
    });
    if (res.ok) toolEvents.push(`Telegram terkirim`);
    return res;
  }

  if (toolName === "send_whatsapp_message") {
    const text = String(args.text || "").trim();
    if (!text) return { ok: false, error: "text wajib diisi." };
    const res = await sendWhatsAppMessage({
      text,
      to: args.to ? String(args.to) : undefined,
    });
    if (res.ok) toolEvents.push(`WhatsApp terkirim (${res.mode})`);
    return res;
  }

  if (toolName === "propose_owner_action") {
    const validTypes = new Set<ProposalActionType>([
      "execute_plan",
      "create_tasks",
      "schedule_calendar",
      "send_telegram",
      "send_whatsapp",
      "trigger_webhook",
      "delegate_team",
      "general",
    ]);
    const actionType = validTypes.has(args.actionType as ProposalActionType)
      ? (args.actionType as ProposalActionType)
      : "general";
    const actionText = String(args.actionText || "").trim();
    if (!actionText) return { ok: false, error: "actionText required" };

    const proposal: MayaProposal = {
      id: makeId("prop"),
      actionType,
      actionText,
      payload: {
        planId: args.planId ? String(args.planId) : undefined,
        taskTitles: Array.isArray(args.taskTitles)
          ? args.taskTitles.map((t) => String(t))
          : undefined,
        eventTitle: args.eventTitle ? String(args.eventTitle) : undefined,
        eventStartIso: args.eventStartIso ? String(args.eventStartIso) : undefined,
        eventEndIso: args.eventEndIso ? String(args.eventEndIso) : undefined,
        eventDescription: args.eventDescription
          ? String(args.eventDescription)
          : undefined,
        eventLocation: args.eventLocation ? String(args.eventLocation) : undefined,
        messageText: args.messageText ? String(args.messageText) : undefined,
        recipient: args.recipient ? String(args.recipient) : undefined,
        webhookEvent: args.webhookEvent ? String(args.webhookEvent) : undefined,
      },
      status: "pending",
      createdAt: nowIso,
    };
    store.proposals.push(proposal);
    createdProposals.push(proposal);
    toolEvents.push(`Proposal diajukan (${actionType})`);
    return { ok: true, proposal };
  }

  return { ok: false, error: `Unknown tool: ${toolName}` };
}

export type MayaAgentResponse = {
  store: MayaStoreData;
  replyMessage: MayaChatMessage;
  provider?: string;
  model?: string;
  providers: ReturnType<typeof getProviderStatuses>;
  integrations: AllIntegrationsStatus;
  delegatedAgents?: Array<{ agentId: string; summary: string }>;
};

export async function runMayaChat(
  userText: string,
  language: "id" | "en" = "id",
): Promise<MayaAgentResponse> {
  const [store, integrations] = await Promise.all([
    readMayaStore(),
    getAllIntegrationsStatus(),
  ]);
  const nowIso = new Date().toISOString();
  const nowTime = formatWibTime();

  store.messages.push({
    id: makeId("owner"),
    sender: "owner",
    text: userText,
    time: nowTime,
    createdAt: nowIso,
  });

  if (!hasAnyConfiguredProvider()) {
    const setupMsg: MayaChatMessage = {
      id: makeId("maya"),
      sender: "agent",
      text:
        language === "id"
          ? "Halo Boss! Belum ada API key gratis di `app/.env.local`. Isi minimal 1 key (GROQ_API_KEY / NVIDIA_API_KEY / GEMINI_API_KEY / OPENROUTER_API_KEY) lalu restart `npm run dev`."
          : "Hi Boss! No free API key configured in `app/.env.local` yet.",
      time: formatWibTime(),
      createdAt: new Date().toISOString(),
      provider: "Setup Needed",
    };
    store.messages.push(setupMsg);
    await writeMayaStore(store);
    return {
      store,
      replyMessage: setupMsg,
      providers: getProviderStatuses(),
      integrations,
    };
  }

  const recentHistory: LlmMessage[] = store.messages.slice(-14).map((m) => ({
    role: m.sender === "owner" ? ("user" as const) : ("assistant" as const),
    content: m.text,
  }));

  const systemPrompt = await buildMayaSystemPrompt(store, integrations, language);
  const llmMessages: LlmMessage[] = [
    { role: "system", content: systemPrompt },
    ...recentHistory,
  ];

  const createdProposals: MayaProposal[] = [];
  const toolEvents: string[] = [];
  const delegatedAgents: Array<{ agentId: string; summary: string }> = [];
  let finalText = "";
  let usedProvider = "";
  let usedModel = "";

  try {
    for (let round = 0; round < 5; round++) {
      const completion = await completeWithFreeRouter({
        messages: llmMessages,
        tools: MAYA_TOOLS,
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
        const result = await executeMayaTool(
          store,
          tc.name,
          tc.arguments,
          createdProposals,
          toolEvents,
          delegatedAgents,
          language,
        );
        llmMessages.push({
          role: "tool",
          toolCallId: tc.id,
          name: tc.name,
          content: JSON.stringify(result),
        });
      }

      if (round === 4) {
        const finalPass = await completeWithFreeRouter({
          messages: llmMessages,
          tools: [],
        });
        finalText = finalPass.text;
        usedProvider = finalPass.providerLabel;
        usedModel = finalPass.model;
      }
    }
  } catch (err) {
    const errDetail = err instanceof Error ? err.message : "Unknown error";
    const errMsg: MayaChatMessage = {
      id: makeId("maya"),
      sender: "agent",
      text: `Maaf Boss, semua provider LLM gratis sedang gagal merespons (${errDetail.slice(0, 140)}).`,
      time: formatWibTime(),
      createdAt: new Date().toISOString(),
      provider: "Fallback Error",
    };
    store.messages.push(errMsg);
    await writeMayaStore(store);
    return {
      store,
      replyMessage: errMsg,
      providers: getProviderStatuses(),
      integrations,
    };
  }

  const latestProposal = createdProposals.at(-1);
  const replyMessage: MayaChatMessage = {
    id: makeId("maya"),
    sender: "agent",
    text:
      finalText.trim() ||
      "Siap Boss! Rencana, riset, dan delegasi sudah saya selesaikan.",
    time: formatWibTime(),
    createdAt: new Date().toISOString(),
    provider: usedProvider,
    model: usedModel,
    toolEvents: toolEvents.length > 0 ? toolEvents : undefined,
    proposal: latestProposal
      ? {
          id: latestProposal.id,
          actionType: latestProposal.actionType,
          actionText: latestProposal.actionText,
          status: latestProposal.status,
        }
      : undefined,
  };

  store.messages.push(replyMessage);
  await writeMayaStore(store);

  return {
    store,
    replyMessage,
    provider: usedProvider,
    model: usedModel,
    providers: getProviderStatuses(),
    integrations: await getAllIntegrationsStatus(),
    delegatedAgents: delegatedAgents.length > 0 ? delegatedAgents : undefined,
  };
}

export async function decideMayaProposal(params: {
  decision: "executed" | "done";
  messageId?: string;
  proposalId?: string;
  language?: "id" | "en";
}): Promise<MayaAgentResponse> {
  const { decision, messageId, proposalId, language = "id" } = params;
  const store = await readMayaStore();
  const nowIso = new Date().toISOString();
  const nowTime = formatWibTime();

  let targetMsg: MayaChatMessage | undefined;
  if (messageId) {
    targetMsg = store.messages.find((m) => m.id === messageId && m.proposal);
  }
  if (!targetMsg && proposalId) {
    targetMsg = store.messages.find((m) => m.proposal?.id === proposalId);
  }
  if (!targetMsg) {
    for (let i = store.messages.length - 1; i >= 0; i--) {
      if (store.messages[i].proposal?.status === "pending") {
        targetMsg = store.messages[i];
        break;
      }
    }
  }

  const linkedProposal = targetMsg?.proposal
    ? store.proposals.find((p) => p.id === targetMsg!.proposal!.id)
    : undefined;

  let executionNotes = "";

  if (targetMsg?.proposal) targetMsg.proposal.status = decision;
  if (linkedProposal) {
    linkedProposal.status = decision;
    linkedProposal.decidedAt = nowIso;
  }

  if (decision === "executed" && linkedProposal) {
    const payload = linkedProposal.payload ?? {};
    const planId = typeof payload.planId === "string" ? payload.planId : undefined;
    const taskTitles = Array.isArray(payload.taskTitles)
      ? payload.taskTitles.map((t) => String(t).trim()).filter(Boolean)
      : [];

    if (planId) {
      const plan = store.plans.find((p) => p.id === planId);
      if (plan) {
        plan.status = "in_progress";
        plan.updatedAt = nowIso;
        store.tasks.forEach((t) => {
          if (t.planId === plan.id && t.status === "pending") {
            t.status = "in_progress";
            t.updatedAt = nowIso;
          }
        });
        executionNotes = `Rencana "${plan.title}" resmi diaktifkan (In Progress).`;
      }
    } else if (linkedProposal.actionType === "execute_plan") {
      const latestDraft = [...store.plans].reverse().find((p) => p.status === "draft");
      if (latestDraft) {
        latestDraft.status = "in_progress";
        latestDraft.updatedAt = nowIso;
        executionNotes = `Rencana "${latestDraft.title}" diaktifkan.`;
      }
    }

    if (taskTitles.length > 0) {
      let added = 0;
      for (const title of taskTitles) {
        if (!store.tasks.some((t) => t.title.toLowerCase() === title.toLowerCase())) {
          store.tasks.push({
            id: makeId("task"),
            title,
            priority: "medium",
            category:
              linkedProposal.actionType === "schedule_calendar"
                ? "meeting"
                : "business",
            status: "in_progress",
            planId,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          added++;
        }
      }
      if (added > 0) {
        executionNotes += `${executionNotes ? " " : ""}${added} task ditambahkan ke daftar aktif.`;
      }
    }

    if (linkedProposal.actionType === "schedule_calendar") {
      const eventTitle =
        (typeof payload.eventTitle === "string" && payload.eventTitle.trim()) ||
        linkedProposal.actionText;
      const eventStartIso =
        (typeof payload.eventStartIso === "string" && payload.eventStartIso.trim()) ||
        new Date(Date.now() + 60 * 60_000).toISOString();

      const calRes = await createGoogleCalendarEvent({
        summary: eventTitle,
        startIso: eventStartIso,
        endIso: typeof payload.eventEndIso === "string" ? payload.eventEndIso : undefined,
        description:
          typeof payload.eventDescription === "string"
            ? payload.eventDescription
            : linkedProposal.actionText,
        location:
          typeof payload.eventLocation === "string" ? payload.eventLocation : undefined,
      });

      if (calRes.ok && calRes.event) {
        executionNotes += `${executionNotes ? "\n" : ""}📅 Berhasil dibuat di Google Calendar: "${calRes.event.summary}" (${calRes.event.start})${calRes.event.htmlLink ? `\nLink: ${calRes.event.htmlLink}` : ""}`;
      } else {
        store.tasks.push({
          id: makeId("task"),
          title: `[Google Calendar] ${eventTitle}`,
          dueDate: eventStartIso,
          priority: "high",
          category: "meeting",
          status: "pending",
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        executionNotes += `${executionNotes ? "\n" : ""}⚠️ Google Calendar belum tersambung (${calRes.error}). Jadwal tetap disimpan ke Task.`;
      }
    }

    if (linkedProposal.actionType === "send_telegram") {
      const messageText =
        (typeof payload.messageText === "string" && payload.messageText.trim()) ||
        linkedProposal.actionText;
      const tgRes = await sendTelegramMessage({
        text: messageText,
        chatId: typeof payload.recipient === "string" ? payload.recipient : undefined,
      });
      executionNotes += tgRes.ok
        ? `${executionNotes ? "\n" : ""}✈️ Pesan terkirim ke Telegram (Chat ID: ${tgRes.chatId}).`
        : `${executionNotes ? "\n" : ""}⚠️ Gagal kirim Telegram (${tgRes.error}).`;
    }

    if (linkedProposal.actionType === "send_whatsapp") {
      const messageText =
        (typeof payload.messageText === "string" && payload.messageText.trim()) ||
        linkedProposal.actionText;
      const waRes = await sendWhatsAppMessage({
        text: messageText,
        to: typeof payload.recipient === "string" ? payload.recipient : undefined,
      });
      executionNotes += waRes.ok
        ? `${executionNotes ? "\n" : ""}💬 WhatsApp terkirim ke ${waRes.to}.`
        : `${executionNotes ? "\n" : ""}⚠️ Gagal kirim WhatsApp (${waRes.error}).`;
    }

    if (linkedProposal.actionType === "trigger_webhook") {
      const whRes = await triggerCustomWebhook({
        event:
          (typeof payload.webhookEvent === "string" && payload.webhookEvent.trim()) ||
          "owner_approved_action",
        payload: { actionText: linkedProposal.actionText, ...payload },
      });
      executionNotes += whRes.ok
        ? `${executionNotes ? "\n" : ""}🔗 ${whRes.detail}`
        : `${executionNotes ? "\n" : ""}⚠️ Webhook gagal (${whRes.error}).`;
    }

    if (targetMsg?.proposal && executionNotes) {
      targetMsg.proposal.resultSummary = executionNotes;
    }
    if (linkedProposal && executionNotes) {
      linkedProposal.resultSummary = executionNotes;
    }
  }

  const ownerText =
    decision === "executed"
      ? language === "id"
        ? "✅ Lakukan — silakan langsung eksekusi pengajuan ini."
        : "✅ Execute — proceed with this proposal."
      : language === "id"
        ? "✔ Selesai — laporan diterima, cukup dulu untuk sekarang."
        : "✔ Done — update received, closing this proposal.";

  const agentReplyText =
    decision === "executed"
      ? executionNotes || "Siap Boss! Pengajuan sudah disetujui dan langsung dijalankan."
      : "Baik Boss, pengajuan saya tandai selesai & arsipkan.";

  store.messages.push({
    id: makeId("owner"),
    sender: "owner",
    text: ownerText,
    time: nowTime,
    createdAt: nowIso,
  });

  const replyMessage: MayaChatMessage = {
    id: makeId("maya"),
    sender: "agent",
    text: agentReplyText,
    time: nowTime,
    createdAt: nowIso,
  };
  store.messages.push(replyMessage);
  await writeMayaStore(store);

  return {
    store,
    replyMessage,
    providers: getProviderStatuses(),
    integrations: await getAllIntegrationsStatus(),
  };
}
