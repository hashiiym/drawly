import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError } from "@/lib/api-helpers";
import { generateId, verifyAccessCodeHash } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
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

  try {
    const { slug } = await context.params;
    const body = (await req.json()) as {
      participantId?: unknown;
      accessCode?: unknown;
      drawRequestId?: unknown;
    };

    const participantId = normalizeText(body.participantId, 64);
    if (!participantId) {
      return NextResponse.json(
        { error: "Please select your registered name first." },
        { status: 400 }
      );
    }

    const accessCode = normalizeText(body.accessCode ?? "", 32);
    const drawRequestId =
      normalizeText(body.drawRequestId ?? "", 80) || generateId("req");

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
    }

    // Verified participants may retrieve their existing result; unverified groups cannot recover by name alone.
    const result = await appsScriptClient.completeDraw({
      slug,
      participantId,
      drawRequestId,
      allowExistingRetrieval: participantRecord.verificationEnabled,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
