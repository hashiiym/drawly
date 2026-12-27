import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId } = await context.params;
    const data = await appsScriptClient.getEventResults(
      auth.session.organizerId,
      eventId
    );
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
