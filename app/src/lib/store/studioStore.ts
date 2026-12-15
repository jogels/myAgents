import { promises as fs } from "node:fs";
import path from "node:path";
import {
  isPostgresConfigured,
  readPgChannels,
  readPgContentJobs,
  syncPgChannels,
  syncPgContentJobs,
} from "@/lib/db/postgres";

export type WorkspaceId = "personal" | "clipper" | "animation";
export type ChannelPlatform =
  | "tiktok"
  | "youtube"
  | "instagram"
  | "threads"
  | "facebook";
export type ContentEngine = "remotion_code2video" | "clipper_ffmpeg" | "manual";
export type ChannelStatus = "warmup" | "active" | "paused";
export type JobStatus =
  | "idea"
  | "scripted"
  | "rendering"
  | "review"
  | "scheduled"
  | "published";

export type CodeToVideoScene = {
  index: number;
  startSec: number;
  endSec: number;
  onScreenText: string;
  voiceover: string;
  visualDirection: string;
  illustrationPrompt?: string;
  visualType?: string;
  sceneData?: Record<string, unknown>;
  transition?: string;
};

export type CodeToVideoSpec = {
  engine: ContentEngine;
  templateId: string;
  aspectRatio: "9:16" | "16:9";
  fps: 30 | 60;
  durationSec: number;
  brandColor: string;
  captionStyle: "bold_karaoke" | "minimal_clean" | "kinetic_pop";
  scenes: CodeToVideoScene[];
};

export type StudioChannel = {
  id: string;
  workspace: WorkspaceId;
  name: string;
  handle: string;
  platform: ChannelPlatform;
  niche: string;
  engine: ContentEngine;
  templateId: string;
  brandColor: string;
  targetPostsPerDay: number;
  warmupMode: boolean;
  status: ChannelStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

export type ContentJob = {
  id: string;
  channelId: string;
  workspace: WorkspaceId;
  title: string;
  hook: string;
  script: string;
  engine: ContentEngine;
  status: JobStatus;
  sourceUrl?: string;
  videoSpec?: CodeToVideoSpec;
  outputUrl?: string;
  publishedUrl?: string;
  notes: string;
  scheduledFor?: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type StudioStoreData = {
  version: 1;
  channels: StudioChannel[];
  jobs: ContentJob[];
  updatedAt: string;
};

export type ChannelDailyMatrixItem = {
  channelId: string;
  publishedToday: number;
  targetPostsPerDay: number;
  inReview: number;
  inQueue: number;
  needsContentToday: boolean;
};

const DATA_DIR = path.join(process.cwd(), "data");
const STUDIO_PATH = path.join(DATA_DIR, "studio-store.json");

function createEmptyStudio(): StudioStoreData {
  return {
    version: 1,
    channels: [],
    jobs: [],
    updatedAt: new Date().toISOString(),
  };
}

async function readLocalStudioFile(): Promise<StudioStoreData | null> {
  try {
    const raw = await fs.readFile(STUDIO_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<StudioStoreData>;
    return {
      version: 1,
      channels: Array.isArray(parsed.channels) ? parsed.channels : [],
      jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function writeLocalStudioFile(payload: StudioStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${STUDIO_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmp, STUDIO_PATH);
}

export async function readStudioStore(): Promise<StudioStoreData> {
  if (isPostgresConfigured()) {
    try {
      const [channels, jobs] = await Promise.all([
        readPgChannels(),
        readPgContentJobs(),
      ]);
      if (channels && jobs && (channels.length > 0 || jobs.length > 0)) {
        return {
          version: 1,
          channels: channels as StudioChannel[],
          jobs: jobs as ContentJob[],
          updatedAt: new Date().toISOString(),
        };
      }
      const local = await readLocalStudioFile();
      if (local && (local.channels.length > 0 || local.jobs.length > 0)) {
        await Promise.all([
          syncPgChannels(local.channels),
          syncPgContentJobs(local.jobs),
        ]).catch(() => {});
        return local;
      }
      return createEmptyStudio();
    } catch (err) {
      console.warn("[StudioStore] PostgreSQL read fallback to local JSON:", err);
    }
  }

  const local = await readLocalStudioFile();
  if (local) return local;
  const empty = createEmptyStudio();
  await writeLocalStudioFile(empty).catch(() => {});
  return empty;
}

export async function writeStudioStore(data: StudioStoreData): Promise<void> {
  const payload: StudioStoreData = {
    version: 1,
    channels: data.channels,
    jobs: data.jobs,
    updatedAt: new Date().toISOString(),
  };

  if (isPostgresConfigured()) {
    try {
      await Promise.all([
        syncPgChannels(payload.channels),
        syncPgContentJobs(payload.jobs),
      ]);
    } catch (err) {
      console.warn("[StudioStore] PostgreSQL write failed, saving local copy:", err);
    }
  }

  await writeLocalStudioFile(payload).catch(() => {});
}

function getTodayWibDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function computeDailyChannelMatrix(
  store: StudioStoreData,
): Record<string, ChannelDailyMatrixItem> {
  const todayKey = getTodayWibDateKey();
  const out: Record<string, ChannelDailyMatrixItem> = {};

  for (const ch of store.channels) {
    const chJobs = store.jobs.filter((j) => j.channelId === ch.id);
    const publishedToday = chJobs.filter(
      (j) =>
        j.status === "published" &&
        j.publishedAt &&
        getTodayWibDateKey(new Date(j.publishedAt)) === todayKey,
    ).length;
    const inReview = chJobs.filter((j) => j.status === "review").length;
    const inQueue = chJobs.filter(
      (j) =>
        j.status === "idea" ||
        j.status === "scripted" ||
        j.status === "rendering" ||
        j.status === "scheduled",
    ).length;
    const effectiveTarget = ch.warmupMode
      ? Math.min(ch.targetPostsPerDay, 1)
      : ch.targetPostsPerDay;

    out[ch.id] = {
      channelId: ch.id,
      publishedToday,
      targetPostsPerDay: effectiveTarget,
      inReview,
      inQueue,
      needsContentToday:
        ch.status !== "paused" && publishedToday < effectiveTarget,
    };
  }

  return out;
}

export function makeChannelId(): string {
  return `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function makeJobId(): string {
  return `job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}
