import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient, BackendError } from "@/lib/apps-script";
import { handleApiError } from "@/lib/api-helpers";
import { generateId, verifyAccessCodeHash } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  attachParticipantRecoveryCookie,
  clearParticipantRecoveryCookie,
  getParticipantRecoverySession,
} from "@/lib/session";
import { normalizeText } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const ip = getClientIp(req.headers);
  const ipLimit = checkRateLimit(`public-draw-ip:${ip}`, 25, 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: "Too many draw attempts. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
      }
    );
  }

  const { slug } = await context.params;

  try {
    const body = (await req.json()) as {
      participantId?: unknown;
      participantName?: unknown;
      accessCode?: unknown;
      drawRequestId?: unknown;
      useRecoveryToken?: unknown;
    };

    const participantId = normalizeText(body.participantId, 64);
    if (!participantId) {
      return NextResponse.json(
        { error: "Please select your registered name first." },
        { status: 400 }
      );
    }

    const bodyParticipantName = normalizeText(body.participantName ?? "", 120);
    const accessCode = normalizeText(body.accessCode ?? "", 32);
    const drawRequestId =
      normalizeText(body.drawRequestId ?? "", 80) || generateId("req");
    const requestedRecovery = body.useRecoveryToken === true;

    // Brute-force guard per (slug, participantId)
    const lockoutKey = `draw-fail:${slug}:${participantId}`;
    const participantRecord = await appsScriptClient.getParticipantForDraw({
      slug,
      participantId,
    });

    if (participantRecord.status !== "active") {
      return NextResponse.json(
        {
          error:
            participantRecord.status === "closed"
              ? "This draw event has been closed by the organizer."
              : "This draw event is not active yet.",
        },
        { status: 409 }
      );
    }

    const recoverySession = await getParticipantRecoverySession(slug);
    const hasMatchingRecoveryCookie = Boolean(
      recoverySession &&
        recoverySession.eventId === participantRecord.eventId &&
        recoverySession.participantId === participantId &&
        participantRecord.hasDrawn &&
        (!participantRecord.drawnAt ||
          participantRecord.drawnAt === recoverySession.drawnAt) &&
        (!participantRecord.assignmentId ||
          !recoverySession.assignmentId ||
          participantRecord.assignmentId === recoverySession.assignmentId)
    );

    if (requestedRecovery && !hasMatchingRecoveryCookie) {
      const staleRes = NextResponse.json(
        {
          error: participantRecord.verificationEnabled
            ? "Your saved draw session is no longer valid. Please enter your private access code."
            : "Your saved draw session is no longer valid. Please contact the organizer or perform a fresh draw if the event was reset.",
          code: "RECOVERY_TOKEN_INVALID",
        },
        { status: 403 }
      );
      clearParticipantRecoveryCookie(staleRes, slug);
      return staleRes;
    }

    if (hasMatchingRecoveryCookie && recoverySession) {
      const result = await appsScriptClient.completeDraw({
        slug,
        participantId,
        drawRequestId,
        allowExistingRetrieval: true,
        expectedAssignmentId: recoverySession.assignmentId,
        expectedDrawnAt: recoverySession.drawnAt,
      });

      const response = NextResponse.json(result);
      attachParticipantRecoveryCookie(response, {
        eventId: participantRecord.eventId,
        eventSlug: slug,
        participantId,
        participantName:
          participantRecord.participantName ||
          recoverySession.participantName ||
          bodyParticipantName,
        participantIdentifier:
          participantRecord.participantIdentifier ??
          recoverySession.participantIdentifier ??
          "",
        assignmentId:
          result.assignmentId ||
          participantRecord.assignmentId ||
          recoverySession.assignmentId,
        drawnAt: result.drawnAt || recoverySession.drawnAt,
      });
      return response;
    }

    if (participantRecord.verificationEnabled) {
      if (participantRecord.lockedOut) {
        return NextResponse.json(
          {
            error:
              "Too many invalid access code attempts for this participant. Please wait 15 minutes or contact the organizer.",
          },
          {
            status: 429,
            headers: {
              "Retry-After": String(participantRecord.retryAfterSeconds || 900),
            },
          }
        );
      }

      if (!accessCode) {
        return NextResponse.json(
          { error: "Please enter your private access code." },
          { status: 400 }
        );
      }

      const valid = verifyAccessCodeHash(
        participantRecord.eventId,
        participantId,
        accessCode,
        participantRecord.accessCodeHash
      );

      if (!valid) {
        const attemptLimit = checkRateLimit(lockoutKey, 8, 15 * 60_000);
        const distributedLock = await appsScriptClient.recordFailedDrawAttempt({
          eventId: participantRecord.eventId,
          participantId,
        });
        if (!attemptLimit.allowed || distributedLock.lockedOut) {
          return NextResponse.json(
            {
              error:
                "Too many invalid access code attempts for this participant. Please wait 15 minutes or contact the organizer.",
            },
            {
              status: 429,
              headers: {
                "Retry-After": String(
                  Math.max(attemptLimit.retryAfterSeconds, 900)
                ),
              },
            }
          );
        }
        return NextResponse.json(
          { error: "Invalid access code. Please check your code and try again." },
          { status: 403 }
        );
      }

      await appsScriptClient.clearFailedDrawAttempts({
        eventId: participantRecord.eventId,
        participantId,
      });
    } else if (participantRecord.hasDrawn) {
      return NextResponse.json(
        {
          error:
            "You have already completed your draw. To view your result again, open this link in the same browser you originally used, or ask the organizer for a one-time recovery link.",
          code: "ALREADY_DRAWN",
        },
        { status: 403 }
      );
    }

    // Verified participants may retrieve their existing result; unverified groups cannot recover by name alone from another browser.
    const result = await appsScriptClient.completeDraw({
      slug,
      participantId,
      drawRequestId,
      allowExistingRetrieval: participantRecord.verificationEnabled,
    });

    const response = NextResponse.json(result);
    if (result.drawnAt) {
      attachParticipantRecoveryCookie(response, {
        eventId: participantRecord.eventId,
        eventSlug: slug,
        participantId,
        participantName:
          participantRecord.participantName || bodyParticipantName,
        participantIdentifier: participantRecord.participantIdentifier || "",
        assignmentId: result.assignmentId || participantRecord.assignmentId,
        drawnAt: result.drawnAt,
      });
    }
    return response;
  } catch (err) {
    if (err instanceof BackendError && err.code === "ALREADY_DRAWN") {
      return NextResponse.json(
        {
          error:
            "You have already completed your draw. To view your result again, open this link in the same browser you originally used, or ask the organizer for a one-time recovery link.",
          code: "ALREADY_DRAWN",
        },
        { status: 403 }
      );
    }
    if (
      err instanceof BackendError &&
      (err.code === "RECOVERY_TOKEN_INVALID" || err.status === 404)
    ) {
      const errRes = handleApiError(err);
      clearParticipantRecoveryCookie(errRes, slug);
      return errRes;
    }
    return handleApiError(err);
  }
}
