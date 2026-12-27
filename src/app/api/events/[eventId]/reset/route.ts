import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId } = await context.params;
    const body = (await req.json()) as { confirm?: unknown };
    if (body.confirm !== true) {
      return NextResponse.json(
        { error: "Explicit confirmation is required to reset an event." },
        { status: 400 }
      );
    }

    const reset = await appsScriptClient.resetEvent({
      organizerId: auth.session.organizerId,
      eventId,
    });

    return NextResponse.json(reset);
  } catch (err) {
    return handleApiError(err);
  }
}
