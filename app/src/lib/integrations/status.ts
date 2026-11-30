import {
  BrowserAutomationStatus,
  getBrowserAutomationStatus,
} from "@/lib/tools/browserAutomation";
import {
  getGoogleCalendarStatus,
  GoogleCalendarStatus,
} from "./googleCalendar";
import { getTelegramStatus, TelegramStatus } from "./telegram";
import { getWhatsAppStatus, WhatsAppStatus } from "./whatsapp";

export type AllIntegrationsStatus = {
  googleCalendar: GoogleCalendarStatus;
  telegram: TelegramStatus;
  whatsapp: WhatsAppStatus;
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
  const [googleCalendar, telegram] = await Promise.all([
    getGoogleCalendarStatus(),
    getTelegramStatus(pollerStarted),
  ]);
  const whatsapp = getWhatsAppStatus();
  const browserAutomation = getBrowserAutomationStatus();
  const webhook = {
    configured: Boolean(process.env.CUSTOM_WEBHOOK_URL?.trim()),
  };

  return {
    googleCalendar,
    telegram,
    whatsapp,
    browserAutomation,
    webhook,
  };
}
