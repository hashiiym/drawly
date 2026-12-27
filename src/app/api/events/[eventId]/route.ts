import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";
import { validateEventDetails } from "@/lib/validation";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId } = await context.params;
    const data = await appsScriptClient.getOrganizerEvent(
      auth.session.organizerId,
      eventId
    );
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;
    const details = validateEventDetails(body);

    const updated = await appsScriptClient.updateEventDetails({
      organizerId: auth.session.organizerId,
      eventId,
      ...details,
    });
    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId } = await context.params;
    const res = await appsScriptClient.deleteEvent({
      organizerId: auth.session.organizerId,
      eventId,
    });
    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(err);
  }
}
