import { promises as fs } from "node:fs";
import path from "node:path";

export type TaskPriority = "low" | "medium" | "high";
export type TaskCategory =
  | "personal"
  | "business"
  | "meeting"
  | "reminder"
  | "marketing"
  | "sales";
export type TaskStatus = "pending" | "in_progress" | "done";
export type PlanStatus = "draft" | "approved" | "in_progress" | "completed";
export type ProposalStatus = "pending" | "executed" | "done";
export type ProposalActionType =
  | "execute_plan"
  | "create_tasks"
  | "schedule_calendar"
  | "send_telegram"
  | "send_whatsapp"
  | "trigger_webhook"
  | "delegate_team"
  | "general";

export type MayaPlan = {
  id: string;
  title: string;
  goal: string;
  timeframe: string;
  steps: string[];
  status: PlanStatus;
  createdAt: string;
  updatedAt: string;
};

export type MayaTask = {
  id: string;
  title: string;
  notes?: string;
  dueDate?: string;
  priority: TaskPriority;
  category: TaskCategory;
  status: TaskStatus;
  planId?: string;
  createdAt: string;
  updatedAt: string;
};

export type MayaProposal = {
  id: string;
  actionType: ProposalActionType;
  actionText: string;
  payload?: Record<string, unknown>;
  status: ProposalStatus;
  resultSummary?: string;
  createdAt: string;
  decidedAt?: string;
};

export type MayaChatMessage = {
  id: string;
  sender: "owner" | "agent";
  text: string;
  time: string;
  createdAt: string;
  provider?: string;
  model?: string;
  toolEvents?: string[];
  proposal?: {
    id: string;
    actionType: ProposalActionType;
    actionText: string;
    status: ProposalStatus;
    resultSummary?: string;
  };
};

export type MayaMemory = {
  id: string;
  key: string;
  value: string;
  category: "preference" | "business" | "contact" | "shopping" | "general";
  updatedAt: string;
};

export type MayaReminder = {
  id: string;
  title: string;
  message: string;
  triggerAtIso: string;
  repeat: "none" | "daily" | "weekly";
  channel: "telegram" | "whatsapp" | "both";
  status: "scheduled" | "sent" | "cancelled";
  lastSentAt?: string;
  createdAt: string;
};

export type MayaStoreData = {
  version: 1;
  plans: MayaPlan[];
  tasks: MayaTask[];
  proposals: MayaProposal[];
  memories: MayaMemory[];
  reminders: MayaReminder[];
  messages: MayaChatMessage[];
  updatedAt: string;
};

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "maya-store.json");

export function formatWibTime(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }
}

export function formatWibDateTime(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function createSeedStore(): MayaStoreData {
  const nowIso = new Date().toISOString();
  const nowTime = formatWibTime();

  return {
    version: 1,
    plans: [],
    tasks: [],
    proposals: [],
    memories: [],
    reminders: [],
    messages: [
      {
        id: "maya-welcome",
        sender: "agent",
        text: "Halo Boss! Saya Hidayati, Owner Assistant kamu. Ceritakan rencana, jadwal, cek harga belanja, atau tugas untuk tim Marketing — saya siap bantu dan selalu minta persetujuan kamu sebelum eksekusi.",
        time: nowTime,
        createdAt: nowIso,
      },
    ],
    updatedAt: nowIso,
  };
}

export async function readMayaStore(): Promise<MayaStoreData> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<MayaStoreData>;
    if (!parsed || !Array.isArray(parsed.messages)) {
      return createSeedStore();
    }
    return {
      version: 1,
      plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      proposals: Array.isArray(parsed.proposals) ? parsed.proposals : [],
      memories: Array.isArray(parsed.memories) ? parsed.memories : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      messages: parsed.messages,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    const seed = createSeedStore();
    await writeMayaStore(seed).catch(() => {});
    return seed;
  }
}

export async function writeMayaStore(data: MayaStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const payload: MayaStoreData = {
    ...data,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  const tmpPath = `${STORE_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmpPath, STORE_PATH);
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
