import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";
import { MIN_PARTICIPANTS_PER_EVENT } from "@/lib/constants";
import { generateId } from "@/lib/crypto";
import { generateSecureDerangement } from "@/lib/derangement";

export async function POST(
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

    if (data.event.status !== "draft") {
      return NextResponse.json(
        { error: "This event is already published." },
        { status: 409 }
      );
    }

    if (data.participants.length < MIN_PARTICIPANTS_PER_EVENT) {
      return NextResponse.json(
        {
          error: `At least ${MIN_PARTICIPANTS_PER_EVENT} participants are required to publish an event.`,
        },
        { status: 400 }
      );
    }

    const participantIds = data.participants.map((p) => p.participantId);
    const pairs = generateSecureDerangement(participantIds);
    const assignments = pairs.map((pair) => ({
      assignmentId: generateId("asn"),
      giverId: pair.giverId,
      recipientId: pair.recipientId,
    }));

    const published = await appsScriptClient.publishEvent({
      organizerId: auth.session.organizerId,
      eventId,
      assignments,
    });

    return NextResponse.json(published);
  } catch (err) {
    return handleApiError(err);
  }
}
