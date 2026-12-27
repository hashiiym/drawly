import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError } from "@/lib/api-helpers";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const ip = getClientIp(req.headers);
  const limit = checkRateLimit(`public-event:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  try {
    const { slug } = await context.params;
    const event = await appsScriptClient.getPublicEventBySlug(slug);
    return NextResponse.json(
      { event },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
