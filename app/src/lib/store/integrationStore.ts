import { promises as fs } from "node:fs";
import path from "node:path";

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

export async function readIntegrationStore(): Promise<IntegrationStoreData> {
  try {
    const raw = await fs.readFile(INTEGRATIONS_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<IntegrationStoreData>;
    return {
      version: 1,
      googleCalendar: parsed.googleCalendar,
      telegramChatId: parsed.telegramChatId,
      telegramUsername: parsed.telegramUsername,
      telegramLastUpdateId: parsed.telegramLastUpdateId,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function writeIntegrationStore(
  data: IntegrationStoreData,
): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const payload: IntegrationStoreData = {
    ...data,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  const tmpPath = `${INTEGRATIONS_PATH}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload, null, 2), "utf-8");
  await fs.rename(tmpPath, INTEGRATIONS_PATH);
}
