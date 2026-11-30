import { NextResponse } from "next/server";
import { exchangeGoogleCode } from "@/lib/integrations/googleCalendar";

export async function GET(req: Request) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.redirect(
      `${origin}/?integration_error=${encodeURIComponent(error)}`,
    );
  }
  if (!code) {
    return NextResponse.redirect(`${origin}/?integration_error=missing_code`);
  }

  const result = await exchangeGoogleCode(code);
  if (!result.ok) {
    return NextResponse.redirect(
      `${origin}/?integration_error=${encodeURIComponent(result.error || "oauth_failed")}`,
    );
  }

  return NextResponse.redirect(`${origin}/?connected=google_calendar`);
}
