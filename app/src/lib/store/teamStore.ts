import { promises as fs } from "node:fs";
import path from "node:path";
import {
  isPostgresConfigured,
  readPgDocument,
  writePgDocument,
} from "@/lib/db/postgres";
import { EMPLOYEES, EmployeeId } from "@/lib/officeLayout";
import { formatWibTime, MayaChatMessage } from "@/lib/store/mayaStore";

export type SpecialistId = Exclude<EmployeeId, "assistant">;

export const SPECIALIST_IDS: SpecialistId[] = [
  "threads",
  "instagram",
  "reddit",
  "facebook",
  "tiktok",
  "youtube",
];

export type SpecialistStats = {
  tasksCompleted: number;
  evidencesCaptured: number;
  leadsFound: number;
  postsPublished: number;
  lastActiveAt?: string;
};

export type TeamStoreData = {
  version: 2;
  chats: Record<SpecialistId, MayaChatMessage[]>;
  stats: Record<SpecialistId, SpecialistStats>;
  lastDelegation?: {
    agentId: SpecialistId;
    instruction: string;
    at: string;
  };
  updatedAt: string;
};

const DATA_DIR = path.join(process.cwd(), "data");
const TEAM_STORE_PATH = path.join(DATA_DIR, "team-store.json");

function createEmptyStats(): Record<SpecialistId, SpecialistStats> {
  return Object.fromEntries(
    SPECIALIST_IDS.map((id) => [
      id,
      {
        tasksCompleted: 0,
        evidencesCaptured: 0,
        leadsFound: 0,
        postsPublished: 0,
      },
    ]),
  ) as Record<SpecialistId, SpecialistStats>;
}

function createSeedTeamStore(): TeamStoreData {
  const nowIso = new Date().toISOString();
  const nowTime = formatWibTime();

  const chats = Object.fromEntries(
    SPECIALIST_IDS.map((id) => {
      const emp = EMPLOYEES.find((e) => e.id === id)!;
      return [
        id,
        [
          {
            id: `welcome-${id}`,
            sender: "agent" as const,
            text: emp.updateSummaryId,
            time: nowTime,
            createdAt: nowIso,
          },
        ],
      ];
    }),
  ) as Record<SpecialistId, MayaChatMessage[]>;

  return {
    version: 2,
    chats,
    stats: createEmptyStats(),
    updatedAt: nowIso,
  };
}

function isLegacyDummyInitMessage(msg: MayaChatMessage): boolean {
  return (
    msg.id.startsWith("init-") &&
    Boolean(msg.proposal?.id?.startsWith("prop-init-"))
  );
}

function normalizeTeamStore(
  parsed: Partial<TeamStoreData> & { version?: number },
): { data: TeamStoreData; migrated: boolean } {
  const seed = createSeedTeamStore();
  if (!parsed || !parsed.chats) return { data: seed, migrated: true };

  let migrated = parsed.version !== 2;

  const chats = Object.fromEntries(
    SPECIALIST_IDS.map((id) => {
      const list = Array.isArray(parsed.chats?.[id]) ? parsed.chats![id] : [];
      const cleaned = list.filter((m) => !isLegacyDummyInitMessage(m));
      if (cleaned.length !== list.length) migrated = true;
      return [id, cleaned.length > 0 ? cleaned : seed.chats[id]];
    }),
  ) as Record<SpecialistId, MayaChatMessage[]>;

  const stats = Object.fromEntries(
    SPECIALIST_IDS.map((id) => {
      const prev = parsed.stats?.[id];
      return [
        id,
        {
          tasksCompleted: Number(prev?.tasksCompleted ?? 0),
          evidencesCaptured: Number(prev?.evidencesCaptured ?? 0),
          leadsFound: Number(prev?.leadsFound ?? 0),
          postsPublished: Number(prev?.postsPublished ?? 0),
          lastActiveAt: prev?.lastActiveAt,
        },
      ];
    }),
  ) as Record<SpecialistId, SpecialistStats>;

  return {
    migrated,
    data: {
      version: 2,
      chats,
      stats,
      lastDelegation: parsed.lastDelegation,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    },
  };
}

async function readLocalTeamFile(): Promise<TeamStoreData | null> {
  try {
    const raw = await fs.readFile(TEAM_STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<TeamStoreData> & { version?: number };
    const { data, migrated } = normalizeTeamStore(parsed);
    if (migrated) {
      await writeLocalTeamFile(data).catch(() => {});
    }
    return data;
  } catch {
    return null;
  }
}

async function writeLocalTeamFile(payload: TeamStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${TEAM_STORE_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmpPath, TEAM_STORE_PATH);
}

export async function readTeamStore(): Promise<TeamStoreData> {
  if (isPostgresConfigured()) {
    try {
      const pgDoc = await readPgDocument<Partial<TeamStoreData> & { version?: number }>(
        "team_store",
      );
      if (pgDoc && pgDoc.chats) {
        const { data, migrated } = normalizeTeamStore(pgDoc);
        if (migrated) {
          await writePgDocument("team_store", data).catch(() => {});
        }
        return data;
      }
      const local = await readLocalTeamFile();
      if (local) {
        await writePgDocument("team_store", local).catch(() => {});
        return local;
      }
      const seed = createSeedTeamStore();
      await writePgDocument("team_store", seed).catch(() => {});
      return seed;
    } catch (err) {
      console.warn("[TeamStore] PostgreSQL read fallback to local JSON:", err);
    }
  }

  const local = await readLocalTeamFile();
  if (local) return local;
  const seed = createSeedTeamStore();
  await writeLocalTeamFile(seed).catch(() => {});
  return seed;
}

export async function writeTeamStore(data: TeamStoreData): Promise<void> {
  const payload: TeamStoreData = {
    ...data,
    version: 2,
    updatedAt: new Date().toISOString(),
  };

  if (isPostgresConfigured()) {
    try {
      await writePgDocument("team_store", payload);
    } catch (err) {
      console.warn("[TeamStore] PostgreSQL write failed, saving local copy:", err);
    }
  }

  await writeLocalTeamFile(payload).catch(() => {});
}
