import { NextResponse } from "next/server";
import { buildGoogleAuthUrl } from "@/lib/integrations/googleCalendar";

export async function GET() {
  const res = buildGoogleAuthUrl();
  if (!res.ok || !res.url) {
    return NextResponse.json(
      {
        ok: false,
        error: res.error || "Google OAuth belum dikonfigurasi",
      },
      { status: 400 },
    );
  }
  return NextResponse.redirect(res.url);
}
