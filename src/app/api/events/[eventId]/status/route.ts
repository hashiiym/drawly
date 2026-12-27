import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId } = await context.params;
    const body = (await req.json()) as { status?: unknown };
    if (body.status !== "active" && body.status !== "closed") {
      return NextResponse.json(
        { error: "Status must be 'active' or 'closed'." },
        { status: 400 }
      );
    }

    const updated = await appsScriptClient.setEventStatus({
      organizerId: auth.session.organizerId,
      eventId,
      status: body.status,
    });

    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
