import { promises as fs } from "node:fs";
import path from "node:path";
import {
  isPostgresConfigured,
  readPgDocument,
  writePgDocument,
} from "@/lib/db/postgres";

export type GoogleCalendarTokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // epoch ms
  scope?: string;
  email?: string;
  connectedAt: string;
};

export type IntegrationStoreData = {
  version: 1;
  googleCalendar?: GoogleCalendarTokens;
  telegramChatId?: string;
  telegramUsername?: string;
  telegramLastUpdateId?: number;
  updatedAt: string;
};

const DATA_DIR = path.join(process.cwd(), "data");
const INTEGRATIONS_PATH = path.join(DATA_DIR, "integrations.json");

function normalizeIntegrations(parsed: Partial<IntegrationStoreData>): IntegrationStoreData {
  return {
    version: 1,
    googleCalendar: parsed.googleCalendar,
    telegramChatId: parsed.telegramChatId,
    telegramUsername: parsed.telegramUsername,
    telegramLastUpdateId: parsed.telegramLastUpdateId,
    updatedAt: parsed.updatedAt || new Date().toISOString(),
  };
}

async function readLocalIntegrationFile(): Promise<IntegrationStoreData | null> {
  try {
    const raw = await fs.readFile(INTEGRATIONS_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<IntegrationStoreData>;
    return normalizeIntegrations(parsed);
  } catch {
    return null;
  }
}

async function writeLocalIntegrationFile(payload: IntegrationStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${INTEGRATIONS_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmpPath, INTEGRATIONS_PATH);
}

export async function readIntegrationStore(): Promise<IntegrationStoreData> {
  if (isPostgresConfigured()) {
    try {
      const pgDoc = await readPgDocument<Partial<IntegrationStoreData>>(
        "integrations_store",
      );
      if (pgDoc) {
        return normalizeIntegrations(pgDoc);
      }
      const local = await readLocalIntegrationFile();
      if (local) {
        await writePgDocument("integrations_store", local).catch(() => {});
        return local;
      }
      return {
        version: 1,
        updatedAt: new Date().toISOString(),
      };
    } catch (err) {
      console.warn("[IntegrationStore] PostgreSQL read fallback to local JSON:", err);
    }
  }

  const local = await readLocalIntegrationFile();
  return (
    local ?? {
      version: 1,
      updatedAt: new Date().toISOString(),
    }
  );
}

export async function writeIntegrationStore(
  data: IntegrationStoreData,
): Promise<void> {
  const payload: IntegrationStoreData = {
    ...data,
    version: 1,
    updatedAt: new Date().toISOString(),
  };

  if (isPostgresConfigured()) {
    try {
      await writePgDocument("integrations_store", payload);
    } catch (err) {
      console.warn("[IntegrationStore] PostgreSQL write failed, saving local copy:", err);
    }
  }

  await writeLocalIntegrationFile(payload).catch(() => {});
}
