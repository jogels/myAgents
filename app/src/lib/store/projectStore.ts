import { promises as fs } from "node:fs";
import path from "node:path";
import {
  isPostgresConfigured,
  readPgProjects,
  syncPgProjects,
} from "@/lib/db/postgres";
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
  return {
    version: 1,
    projects: [],
    updatedAt: new Date().toISOString(),
  };
}

async function readLocalProjectsFile(): Promise<ProjectStoreData | null> {
  try {
    const raw = await fs.readFile(PROJECTS_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ProjectStoreData>;
    if (!parsed || !Array.isArray(parsed.projects)) return null;
    return {
      version: 1,
      projects: parsed.projects,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function writeLocalProjectsFile(payload: ProjectStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${PROJECTS_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmpPath, PROJECTS_PATH);
}

export async function readProjectStore(): Promise<ProjectStoreData> {
  if (isPostgresConfigured()) {
    try {
      const rows = await readPgProjects();
      if (rows && rows.length > 0) {
        return {
          version: 1,
          projects: rows as ProjectItem[],
          updatedAt: new Date().toISOString(),
        };
      }
      // First-time migration: if cloud DB is empty but local JSON has projects, sync them up
      const local = await readLocalProjectsFile();
      if (local && local.projects.length > 0) {
        await syncPgProjects(local.projects).catch(() => {});
        return local;
      }
      return createSeedProjects();
    } catch (err) {
      console.warn("[ProjectStore] PostgreSQL read fallback to local JSON:", err);
    }
  }

  const local = await readLocalProjectsFile();
  if (local) return local;
  const seed = createSeedProjects();
  await writeLocalProjectsFile(seed).catch(() => {});
  return seed;
}

export async function writeProjectStore(data: ProjectStoreData): Promise<void> {
  const payload: ProjectStoreData = {
    ...data,
    version: 1,
    updatedAt: new Date().toISOString(),
  };

  if (isPostgresConfigured()) {
    try {
      await syncPgProjects(payload.projects);
    } catch (err) {
      console.warn("[ProjectStore] PostgreSQL write failed, saving local copy:", err);
    }
  }

  await writeLocalProjectsFile(payload).catch(() => {});
}

export function makeProjectId(): string {
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
