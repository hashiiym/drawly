import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError } from "@/lib/api-helpers";
import { SEARCH_RESULTS_LIMIT } from "@/lib/constants";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { normalizeText } from "@/lib/validation";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const ip = getClientIp(req.headers);
  const limit = checkRateLimit(`public-search:${ip}`, 45, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Search rate limit reached. Please wait a few seconds." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  try {
    const { slug } = await context.params;
    const query = normalizeText(req.nextUrl.searchParams.get("q") ?? "", 80);
    if (query.length < 1) {
      return NextResponse.json({ participants: [] });
    }

    const res = await appsScriptClient.searchParticipants({
      slug,
      query,
      limit: SEARCH_RESULTS_LIMIT,
    });

    return NextResponse.json({ participants: res.participants });
  } catch (err) {
    return handleApiError(err);
  }
}
