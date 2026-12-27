import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";
import {
  generateAccessCode,
  generateId,
  hashAccessCode,
  normalizeAccessCode,
} from "@/lib/crypto";
import { validateParticipantsList } from "@/lib/validation";
import type { GeneratedAccessCode } from "@/types/drawly";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId } = await context.params;
    const body = (await req.json()) as { participants?: unknown };
    const validated = validateParticipantsList(body.participants);

    const accessCodes: GeneratedAccessCode[] = [];
    const payloadParticipants = validated.map((item) => {
      const participantId = item.participantId || generateId("prt");
      const rawCode = item.accessCode
        ? normalizeAccessCode(item.accessCode)
        : generateAccessCode();
      const accessCodeHash = hashAccessCode(eventId, participantId, rawCode);

      accessCodes.push({
        participantId,
        name: item.name,
        identifier: item.identifier,
        accessCode: rawCode,
      });

      return {
        participantId,
        name: item.name,
        identifier: item.identifier,
        accessCodeHash,
      };
    });

    const saved = await appsScriptClient.replaceParticipants({
      organizerId: auth.session.organizerId,
      eventId,
      participants: payloadParticipants,
    });

    return NextResponse.json({
      participants: saved.participants,
      participantCount: saved.participantCount,
      accessCodes,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
