import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";
import {
  generateOneTimeRecoverySecret,
  hashOneTimeRecoverySecret,
  sealOneTimeRecoveryLinkToken,
} from "@/lib/crypto";

const RECOVERY_LINK_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

function getAppUrl(req: NextRequest): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  }
  return req.nextUrl.origin;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ eventId: string; participantId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId, participantId } = await context.params;
    const data = await appsScriptClient.getOrganizerEvent(
      auth.session.organizerId,
      eventId
    );

    if (data.event.status !== "active") {
      return NextResponse.json(
        {
          error:
            "Recovery links can only be generated while the event is active.",
        },
        { status: 409 }
      );
    }

    const participant = data.participants.find(
      (p) => p.participantId === participantId
    );
    if (!participant) {
      return NextResponse.json(
        { error: "Participant not found in this event." },
        { status: 404 }
      );
    }

    if (!participant.hasDrawn) {
      return NextResponse.json(
        {
          error:
            "This participant has not completed their draw yet and does not need a recovery link.",
        },
        { status: 400 }
      );
    }

    const oneTimeSecret = generateOneTimeRecoverySecret();
    const accessCodeHash = hashOneTimeRecoverySecret(
      eventId,
      participantId,
      oneTimeSecret
    );

    await appsScriptClient.updateParticipantAccessCode({
      organizerId: auth.session.organizerId,
      eventId,
      participantId,
      accessCodeHash,
    });

    const exp = Date.now() + RECOVERY_LINK_TTL_MS;
    const token = sealOneTimeRecoveryLinkToken({
      eventId,
      eventSlug: data.event.eventSlug,
      participantId,
      participantName: participant.name,
      participantIdentifier: participant.identifier,
      ownerRef: auth.session.organizerId,
      oneTimeSecret,
      exp,
    });

    const recoveryUrl = `${getAppUrl(req)}/draw/${encodeURIComponent(
      data.event.eventSlug
    )}?recovery=${encodeURIComponent(token)}`;

    return NextResponse.json({
      recoveryUrl,
      expiresAt: new Date(exp).toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
