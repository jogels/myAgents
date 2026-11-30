import { sendTelegramMessage } from "@/lib/integrations/telegram";
import { sendWhatsAppMessage } from "@/lib/integrations/whatsapp";
import {
  formatWibTime,
  makeId,
  readMayaStore,
  writeMayaStore,
} from "@/lib/store/mayaStore";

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
  console.log("[ReminderScheduler] Started proactive reminder engine (20s interval)");
  void tickReminders();
  state.timer = setInterval(() => {
    void tickReminders();
  }, 20_000);
}
