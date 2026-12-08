import { DatabaseStatus, getDatabaseStatus } from "@/lib/db/postgres";
import {
  BrowserAutomationStatus,
  getBrowserAutomationStatus,
} from "@/lib/tools/browserAutomation";
import {
  getGoogleCalendarStatus,
  GoogleCalendarStatus,
} from "./googleCalendar";
import { getTelegramStatus, TelegramStatus } from "./telegram";
import { getThreadsStatus, ThreadsStatus } from "./threads";
import { getWhatsAppStatus, WhatsAppStatus } from "./whatsapp";

export type AllIntegrationsStatus = {
  database: DatabaseStatus;
  googleCalendar: GoogleCalendarStatus;
  telegram: TelegramStatus;
  whatsapp: WhatsAppStatus;
  threads: ThreadsStatus;
  browserAutomation: BrowserAutomationStatus;
  webhook: {
    configured: boolean;
  };
};

export async function getAllIntegrationsStatus(): Promise<AllIntegrationsStatus> {
  const pollerStarted = Boolean(
    (
      globalThis as typeof globalThis & {
        __myagentsTelegramPoller?: { started?: boolean };
      }
    ).__myagentsTelegramPoller?.started,
  );
  const [database, googleCalendar, telegram, threads] = await Promise.all([
    getDatabaseStatus(),
    getGoogleCalendarStatus(),
    getTelegramStatus(pollerStarted),
    getThreadsStatus(),
  ]);
  const whatsapp = getWhatsAppStatus();
  const browserAutomation = getBrowserAutomationStatus();
  const webhook = {
    configured: Boolean(process.env.CUSTOM_WEBHOOK_URL?.trim()),
  };

  return {
    database,
    googleCalendar,
    telegram,
    whatsapp,
    threads,
    browserAutomation,
    webhook,
  };
}
