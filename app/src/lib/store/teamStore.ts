import { promises as fs } from "node:fs";
import path from "node:path";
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

export type TeamStoreData = {
  version: 1;
  chats: Record<SpecialistId, MayaChatMessage[]>;
  lastDelegation?: {
    agentId: SpecialistId;
    instruction: string;
    at: string;
  };
  updatedAt: string;
};

const DATA_DIR = path.join(process.cwd(), "data");
const TEAM_STORE_PATH = path.join(DATA_DIR, "team-store.json");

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
            id: `init-${id}`,
            sender: "agent" as const,
            text: emp.updateSummaryId,
            time: nowTime,
            createdAt: nowIso,
            proposal: {
              id: `prop-init-${id}`,
              actionType: "general" as const,
              actionText: emp.proposalId,
              status: "pending" as const,
            },
          },
        ],
      ];
    }),
  ) as Record<SpecialistId, MayaChatMessage[]>;

  return {
    version: 1,
    chats,
    updatedAt: nowIso,
  };
}

export async function readTeamStore(): Promise<TeamStoreData> {
  try {
    const raw = await fs.readFile(TEAM_STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<TeamStoreData>;
    const seed = createSeedTeamStore();
    if (!parsed || !parsed.chats) return seed;

    const chats = Object.fromEntries(
      SPECIALIST_IDS.map((id) => [
        id,
        Array.isArray(parsed.chats?.[id]) && parsed.chats![id].length > 0
          ? parsed.chats![id]
          : seed.chats[id],
      ]),
    ) as Record<SpecialistId, MayaChatMessage[]>;

    return {
      version: 1,
      chats,
      lastDelegation: parsed.lastDelegation,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    const seed = createSeedTeamStore();
    await writeTeamStore(seed).catch(() => {});
    return seed;
  }
}

export async function writeTeamStore(data: TeamStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const payload: TeamStoreData = {
    ...data,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  const tmpPath = `${TEAM_STORE_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmpPath, TEAM_STORE_PATH);
}
