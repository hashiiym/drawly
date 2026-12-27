import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError } from "@/lib/api-helpers";
import {
  generateId,
  generateOneTimeRecoverySecret,
  hashOneTimeRecoverySecret,
  unsealOneTimeRecoveryLinkToken,
  verifyOneTimeRecoverySecret,
} from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { attachParticipantRecoveryCookie } from "@/lib/session";
import { normalizeText } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const ip = getClientIp(req.headers);
  const ipLimit = checkRateLimit(`public-recover-ip:${ip}`, 20, 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many recovery attempts. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
      }
    );
  }

  try {
    const { slug } = await context.params;
    const body = (await req.json()) as {
      recoveryToken?: unknown;
      drawRequestId?: unknown;
    };

    const rawToken =
      typeof body.recoveryToken === "string" ? body.recoveryToken.trim() : "";
    if (!rawToken) {
      return NextResponse.json(
        { error: "Missing recovery token." },
        { status: 400 }
      );
    }

    const link = unsealOneTimeRecoveryLinkToken(rawToken, slug);
    if (!link) {
      return NextResponse.json(
        {
          error:
            "This recovery link is invalid or has expired. Please ask the organizer for a new recovery link.",
          code: "RECOVERY_LINK_INVALID",
        },
        { status: 403 }
      );
    }

    const participantRecord = await appsScriptClient.getParticipantForDraw({
      slug,
      participantId: link.participantId,
    });

    if (participantRecord.status !== "active") {
      return NextResponse.json(
        {
          error:
            participantRecord.status === "closed"
              ? "This draw event has been closed by the organizer."
              : "This draw event is not active.",
        },
        { status: 409 }
      );
    }

    if (
      participantRecord.eventId !== link.eventId ||
      !participantRecord.hasDrawn
    ) {
      return NextResponse.json(
        {
          error:
            "This recovery link is no longer valid because no completed draw was found for this participant.",
          code: "RECOVERY_LINK_INVALID",
        },
        { status: 403 }
      );
    }

    const validSecret = verifyOneTimeRecoverySecret(
      link.eventId,
      link.participantId,
      link.oneTimeSecret,
      participantRecord.accessCodeHash
    );

    if (!validSecret) {
      return NextResponse.json(
        {
          error:
            "This recovery link has already been used. Ask the organizer for a new recovery link if you still need to view your result.",
          code: "RECOVERY_LINK_USED",
        },
        { status: 403 }
      );
    }

    // Consume single-use token atomically in Google Sheets before returning the result
    const consumedHash = hashOneTimeRecoverySecret(
      link.eventId,
      link.participantId,
      `CONSUMED:${generateOneTimeRecoverySecret()}`
    );
    await appsScriptClient.updateParticipantAccessCode({
      organizerId: link.ownerRef,
      eventId: link.eventId,
      participantId: link.participantId,
      accessCodeHash: consumedHash,
    });

    const drawRequestId =
      normalizeText(body.drawRequestId ?? "", 80) || generateId("req");

    const result = await appsScriptClient.completeDraw({
      slug,
      participantId: link.participantId,
      drawRequestId,
      allowExistingRetrieval: true,
    });

    const participantName =
      participantRecord.participantName || link.participantName;
    const participantIdentifier =
      participantRecord.participantIdentifier ?? link.participantIdentifier ?? "";

    const response = NextResponse.json({
      ...result,
      participantId: link.participantId,
      participantName,
      participantIdentifier,
    });

    attachParticipantRecoveryCookie(response, {
      eventId: link.eventId,
      eventSlug: slug,
      participantId: link.participantId,
      participantName,
      participantIdentifier,
      assignmentId: result.assignmentId || participantRecord.assignmentId,
      drawnAt: result.drawnAt || participantRecord.drawnAt || new Date().toISOString(),
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
