import { promises as fs } from "node:fs";
import path from "node:path";
import {
  isPostgresConfigured,
  readPgDocument,
  writePgDocument,
} from "@/lib/db/postgres";
import { getTelegramStatus, sendTelegramMessage } from "@/lib/integrations/telegram";
import { getWhatsAppStatus, sendWhatsAppMessage } from "@/lib/integrations/whatsapp";
import {
  completeWithFreeRouter,
  hasAnyConfiguredProvider,
} from "@/lib/llm/router";
import {
  formatWibDateTime,
  formatWibTime,
  makeId,
  readMayaStore,
  writeMayaStore,
} from "@/lib/store/mayaStore";
import { ProjectItem, readProjectStore } from "@/lib/store/projectStore";
import { computeDailyChannelMatrix, readStudioStore } from "@/lib/store/studioStore";
import { readTeamStore } from "@/lib/store/teamStore";

const DATA_DIR = path.join(process.cwd(), "data");
const PROACTIVE_STATE_PATH = path.join(DATA_DIR, "proactive-state.json");

type ProactiveState = {
  version: 1;
  lastSlotKey?: string; // e.g. "2026-12-08-09"
  lastSentAt?: string;
  updatedAt: string;
};

type SchedulerState = {
  started: boolean;
  running: boolean;
  timer?: ReturnType<typeof setInterval>;
};

const globalForScheduler = globalThis as typeof globalThis & {
  __myagentsReminderScheduler?: SchedulerState;
};

function getSchedulerState(): SchedulerState {
  if (!globalForScheduler.__myagentsReminderScheduler) {
    globalForScheduler.__myagentsReminderScheduler = {
      started: false,
      running: false,
    };
  }
  return globalForScheduler.__myagentsReminderScheduler;
}

function isProactiveEnabled(): boolean {
  const raw = process.env.PROACTIVE_CHECKIN_ENABLED?.trim().toLowerCase();
  return raw !== "false" && raw !== "0" && raw !== "off";
}

function getProactiveHoursWib(): number[] {
  const raw = process.env.PROACTIVE_CHECKIN_HOURS?.trim();
  if (!raw) return [9, 14, 19];
  const parsed = raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 23);
  return parsed.length > 0 ? Array.from(new Set(parsed)).sort((a, b) => a - b) : [9, 14, 19];
}

function getWibClockParts(date = new Date()): {
  dateKey: string;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    dateKey: `${map.year}-${map.month}-${map.day}`,
    hour: Number(map.hour ?? 0),
    minute: Number(map.minute ?? 0),
  };
}

async function readProactiveState(): Promise<ProactiveState> {
  if (isPostgresConfigured()) {
    try {
      const pgDoc = await readPgDocument<Partial<ProactiveState>>("proactive_state");
      if (pgDoc) {
        return {
          version: 1,
          lastSlotKey: pgDoc.lastSlotKey,
          lastSentAt: pgDoc.lastSentAt,
          updatedAt: pgDoc.updatedAt || new Date().toISOString(),
        };
      }
    } catch {
      // Fallback to local
    }
  }
  try {
    const raw = await fs.readFile(PROACTIVE_STATE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ProactiveState>;
    return {
      version: 1,
      lastSlotKey: parsed.lastSlotKey,
      lastSentAt: parsed.lastSentAt,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
    };
  }
}

async function writeProactiveState(state: ProactiveState): Promise<void> {
  const payload: ProactiveState = {
    ...state,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  if (isPostgresConfigured()) {
    await writePgDocument("proactive_state", payload).catch(() => {});
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${PROACTIVE_STATE_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmp, PROACTIVE_STATE_PATH);
}

function formatFallbackCheckIn(params: {
  slotLabel: string;
  activeProjects: ProjectItem[];
  openTasks: Array<{ title: string; priority: string; dueDate?: string }>;
  pendingProposalsCount: number;
}): string {
  const { slotLabel, activeProjects, openTasks, pendingProposalsCount } = params;
  const lines: string[] = [
    `👋 ${slotLabel}, Boss! Hidayati izin check-in proaktif nih:`,
    "",
  ];

  if (activeProjects.length > 0) {
    lines.push(`📂 Project Aktif (${activeProjects.length}):`);
    for (const p of activeProjects.slice(0, 5)) {
      const nextMilestone = p.milestones.find((m) => !m.done)?.title;
      const staleHours = Math.floor(
        (Date.now() - Date.parse(p.updatedAt || p.createdAt)) / 3600_000,
      );
      lines.push(
        `• ${p.name} — ${p.progress}% (${p.status})${
          p.targetDate ? ` · Target: ${p.targetDate}` : ""
        }${staleHours >= 24 ? ` · belum update ${staleHours} jam` : ""}`,
      );
      if (nextMilestone) {
        lines.push(`  ↳ Milestone berikutnya: ${nextMilestone}`);
      }
    }
    lines.push("");
  } else {
    lines.push(
      "📂 Belum ada project aktif tercatat di Projects Hub. Ceritakan saja project yang sedang Boss kerjakan di sini supaya saya bantu catat & kawal progresnya!",
    );
    lines.push("");
  }

  if (openTasks.length > 0) {
    lines.push(`✅ Task Terbuka (${openTasks.length}):`);
    for (const t of openTasks.slice(0, 5)) {
      lines.push(
        `• [${t.priority.toUpperCase()}] ${t.title}${t.dueDate ? ` (⏰ ${t.dueDate})` : ""}`,
      );
    }
    lines.push("");
  }

  if (pendingProposalsCount > 0) {
    lines.push(
      `📋 Ada ${pendingProposalsCount} pengajuan aksi yang masih menunggu persetujuan Boss (cukup balas "Lakukan" atau "Selesai").`,
    );
    lines.push("");
  }

  lines.push(
    "Ada progres project hari ini yang mau di-update, atau ada tugas yang mau langsung saya delegasikan ke tim Marketing (misal Nadia di Threads)?",
  );
  return lines.join("\n");
}

/**
 * Generates and sends a proactive executive check-in from Hidayati about
 * active projects, unfinished milestones, open tasks, and pending approvals.
 */
export async function sendProactiveProjectCheckIn(params?: {
  force?: boolean;
  slotLabel?: string;
}): Promise<{
  ok: boolean;
  sentVia: string[];
  text?: string;
  skippedReason?: string;
  error?: string;
}> {
  const force = Boolean(params?.force);
  const [tgStatus, waStatus, projectStore, mayaStore, teamStore, studioStore] =
    await Promise.all([
      getTelegramStatus(true),
      Promise.resolve(getWhatsAppStatus()),
      readProjectStore(),
      readMayaStore(),
      readTeamStore(),
      readStudioStore(),
    ]);
  const studioMatrix = computeDailyChannelMatrix(studioStore);
  const studioNeedsContent = studioStore.channels.filter(
    (c) => studioMatrix[c.id]?.needsContentToday,
  );
  const studioInReview = studioStore.jobs.filter((j) => j.status === "review");

  if (!tgStatus.configured && !waStatus.configured) {
    return {
      ok: false,
      sentVia: [],
      error:
        "Telegram (atau WhatsApp) belum terhubung. Kirim '/start' ke bot Telegram kamu dulu agar Chat ID terdeteksi otomatis.",
    };
  }

  const activeProjects = projectStore.projects.filter(
    (p) => p.status === "active" || p.status === "planning",
  );
  const openTasks = mayaStore.tasks.filter((t) => t.status !== "done");
  const pendingProposals = mayaStore.proposals.filter((p) => p.status === "pending");

  const { hour } = getWibClockParts();
  const slotLabel =
    params?.slotLabel ||
    (hour < 11
      ? "Selamat pagi"
      : hour < 15
        ? "Selamat siang"
        : hour < 19
          ? "Selamat sore"
          : "Selamat malam");

  // During automatic non-morning slots, avoid bothering Boss if nothing is tracked yet
  if (
    !force &&
    activeProjects.length === 0 &&
    openTasks.length === 0 &&
    pendingProposals.length === 0 &&
    hour >= 11
  ) {
    return {
      ok: true,
      sentVia: [],
      skippedReason: "No active projects/tasks for afternoon/evening check-in",
    };
  }

  let messageText = "";

  if (hasAnyConfiguredProvider()) {
    try {
      const projectDigest =
        activeProjects.length > 0
          ? activeProjects
              .slice(0, 6)
              .map((p) => {
                const pendingMs = p.milestones
                  .filter((m) => !m.done)
                  .map((m) => m.title);
                const staleHours = Math.floor(
                  (Date.now() - Date.parse(p.updatedAt || p.createdAt)) / 3600_000,
                );
                return `- ${p.name} [${p.category}/${p.status}, ${p.progress}%, target: ${
                  p.targetDate || "-"
                }, terakhir update ${staleHours} jam lalu]. Milestone belum selesai: ${
                  pendingMs.length > 0 ? pendingMs.join("; ") : "tidak ada"
                }`;
              })
              .join("\n")
          : "- Belum ada project aktif tercatat.";

      const taskDigest =
        openTasks.length > 0
          ? openTasks
              .slice(0, 6)
              .map(
                (t) =>
                  `- [${t.priority}] ${t.title} (deadline: ${t.dueDate || "-"}, status: ${t.status})`,
              )
              .join("\n")
          : "- Tidak ada task terbuka.";

      const studioDigest =
        studioStore.channels.length > 0
          ? `Total ${studioStore.channels.length} akun Studio (${studioNeedsContent.length} akun belum capai target hari ini, ${studioInReview.length} video menunggu review Boss).`
          : "Belum ada akun Studio Clipper/Animasi terdaftar.";
      const teamDigest = `Threads(Nadia): ${teamStore.stats.threads.postsPublished} post live, ${teamStore.stats.threads.leadsFound} prospek ditemukan. ${studioDigest}`;

      const completion = await completeWithFreeRouter({
        messages: [
          {
            role: "system",
            content: [
              "Kamu adalah Hidayati, asisten eksekutif proaktif untuk Boss di MyAgents HQ.",
              "Tugasmu menulis pesan check-in PROAKTIF singkat ke Telegram Boss (maks 12 baris, bahasa Indonesia hangat, profesional, natural, tanpa markdown berantakan).",
              "JANGAN mengarang project atau angka yang tidak ada di data. Gunakan HANYA data nyata di bawah.",
              "Sebutkan progres project aktif & milestone berikutnya (atau ajak Boss mendaftarkan project jika belum ada), ingatkan task penting/approval yang tertunda, lalu tutup dengan 1 pertanyaan konkret yang gampang dibalas Boss.",
            ].join("\n"),
          },
          {
            role: "user",
            content: [
              `Waktu WIB: ${formatWibDateTime()} (${slotLabel})`,
              `=== PROJECT AKTIF ===\n${projectDigest}`,
              `=== TASK TERBUKA ===\n${taskDigest}`,
              `=== PROPOSAL MENUNGGU APPROVAL ===\n${pendingProposals.length} proposal`,
              `=== RINGKASAN TIM ===\n${teamDigest}`,
              "Tulis pesan check-in Telegram sekarang.",
            ].join("\n\n"),
          },
        ],
        tools: [],
      });

      if (completion.text && completion.text.trim().length > 20) {
        messageText = completion.text.trim();
      }
    } catch {
      // Fall back to clean deterministic template
    }
  }

  if (!messageText) {
    messageText = formatFallbackCheckIn({
      slotLabel,
      activeProjects,
      openTasks,
      pendingProposalsCount: pendingProposals.length,
    });
  }

  const sentVia: string[] = [];
  let lastError: string | undefined;

  if (tgStatus.configured) {
    const tgRes = await sendTelegramMessage({ text: messageText });
    if (tgRes.ok) {
      sentVia.push("telegram");
    } else {
      lastError = tgRes.error;
    }
  }

  if (waStatus.configured) {
    const waRes = await sendWhatsAppMessage({ text: messageText });
    if (waRes.ok) {
      sentVia.push("whatsapp");
    } else if (!lastError) {
      lastError = waRes.error;
    }
  }

  if (sentVia.length === 0) {
    return {
      ok: false,
      sentVia,
      error: lastError || "Gagal mengirim pesan proaktif ke Telegram/WhatsApp.",
    };
  }

  const nowIso = new Date().toISOString();
  mayaStore.messages.push({
    id: makeId("proactive"),
    sender: "agent",
    text: messageText,
    time: formatWibTime(),
    createdAt: nowIso,
    provider: "Proactive Check-In",
    toolEvents: [`Check-in proaktif terkirim (${sentVia.join(", ")})`],
  });
  await writeMayaStore(mayaStore);

  return {
    ok: true,
    sentVia,
    text: messageText,
  };
}

async function tickProactiveCheckIn() {
  if (!isProactiveEnabled()) return;

  const { dateKey, hour, minute } = getWibClockParts();
  const targetHours = getProactiveHoursWib();

  // Trigger cleanly within the first 25 minutes of each configured WIB slot hour
  if (!targetHours.includes(hour) || minute > 25) return;

  const slotKey = `${dateKey}-${String(hour).padStart(2, "0")}`;
  const state = await readProactiveState();
  if (state.lastSlotKey === slotKey) return;

  const tgStatus = await getTelegramStatus(true);
  const waStatus = getWhatsAppStatus();
  if (!tgStatus.configured && !waStatus.configured) return;

  // Mark slot before sending so transient retries never double-send
  state.lastSlotKey = slotKey;
  state.lastSentAt = new Date().toISOString();
  await writeProactiveState(state);

  const res = await sendProactiveProjectCheckIn({ force: false });
  if (res.ok && res.sentVia.length > 0) {
    console.log(
      `[ProactiveAssistant] Sent scheduled check-in (${slotKey}) via ${res.sentVia.join(", ")}`,
    );
  }
}

async function tickReminders() {
  const state = getSchedulerState();
  if (state.running) return;
  state.running = true;

  try {
    const store = await readMayaStore();
    const nowMs = Date.now();
    let changed = false;

    for (const rem of store.reminders) {
      if (rem.status !== "scheduled") continue;
      const dueMs = Date.parse(rem.triggerAtIso);
      if (!Number.isFinite(dueMs) || dueMs > nowMs) continue;

      const text = `⏰ Pengingat dari Hidayati:\n\n📌 ${rem.title}\n${rem.message}`;

      if (rem.channel === "telegram" || rem.channel === "both") {
        await sendTelegramMessage({ text }).catch(() => {});
      }
      if (rem.channel === "whatsapp" || rem.channel === "both") {
        await sendWhatsAppMessage({ text }).catch(() => {});
      }

      const nowIso = new Date().toISOString();
      rem.lastSentAt = nowIso;

      if (rem.repeat === "daily") {
        rem.triggerAtIso = new Date(dueMs + 24 * 3600_000).toISOString();
      } else if (rem.repeat === "weekly") {
        rem.triggerAtIso = new Date(dueMs + 7 * 24 * 3600_000).toISOString();
      } else {
        rem.status = "sent";
      }

      store.messages.push({
        id: makeId("rem-msg"),
        sender: "agent",
        text,
        time: formatWibTime(),
        createdAt: nowIso,
        provider: "Auto Reminder",
      });
      changed = true;
    }

    if (changed) {
      await writeMayaStore(store);
    }

    await tickProactiveCheckIn();
  } catch (err) {
    console.warn("[ReminderScheduler] tick error:", err);
  } finally {
    state.running = false;
  }
}

export function ensureReminderSchedulerStarted() {
  const state = getSchedulerState();
  if (state.started) return;
  state.started = true;
  console.log(
    `[ReminderScheduler] Started proactive reminder & project check-in engine (20s interval, WIB check-in hours: ${getProactiveHoursWib().join(",")})`,
  );
  void tickReminders();
  state.timer = setInterval(() => {
    void tickReminders();
  }, 20_000);
}
