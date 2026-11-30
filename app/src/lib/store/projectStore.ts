import { promises as fs } from "node:fs";
import path from "node:path";
import type { EmployeeId } from "@/lib/officeLayout";

export type ProjectStatus = "planning" | "active" | "paused" | "completed";
export type ProjectCategory =
  | "business"
  | "marketing"
  | "product"
  | "research"
  | "personal";

export type ProjectItem = {
  id: string;
  name: string;
  description: string;
  category: ProjectCategory;
  status: ProjectStatus;
  progress: number; // 0..100
  targetDate?: string;
  assignedAgents: EmployeeId[];
  milestones: Array<{ id: string; title: string; done: boolean }>;
  createdAt: string;
  updatedAt: string;
};

export type ProjectStoreData = {
  version: 1;
  projects: ProjectItem[];
  updatedAt: string;
};

const DATA_DIR = path.join(process.cwd(), "data");
const PROJECTS_PATH = path.join(DATA_DIR, "projects-store.json");

function createSeedProjects(): ProjectStoreData {
  const nowIso = new Date().toISOString();
  return {
    version: 1,
    projects: [
      {
        id: "proj-myagents-hq",
        name: "MyAgents HQ — Kantor Virtual AI",
        description:
          "Asisten eksekutif Hidayati + 6 spesialis Marketing otomatis lintas platform.",
        category: "product",
        status: "active",
        progress: 70,
        targetDate: "Desember 2026",
        assignedAgents: ["assistant", "threads", "instagram", "tiktok"],
        milestones: [
          { id: "m1", title: "Kantor 2D Isometrik & Room Chat", done: true },
          { id: "m2", title: "Otak Hidayati + Telegram 2-Arah", done: true },
          { id: "m3", title: "Riset Harga + Delegasi Tim Marketing", done: false },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    updatedAt: nowIso,
  };
}

export async function readProjectStore(): Promise<ProjectStoreData> {
  try {
    const raw = await fs.readFile(PROJECTS_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ProjectStoreData>;
    if (!parsed || !Array.isArray(parsed.projects)) {
      return createSeedProjects();
    }
    return {
      version: 1,
      projects: parsed.projects,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    const seed = createSeedProjects();
    await writeProjectStore(seed).catch(() => {});
    return seed;
  }
}

export async function writeProjectStore(data: ProjectStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const payload: ProjectStoreData = {
    ...data,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  const tmpPath = `${PROJECTS_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmpPath, PROJECTS_PATH);
}

export function makeProjectId(): string {
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
