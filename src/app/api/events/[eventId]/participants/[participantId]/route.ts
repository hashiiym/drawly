import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";
import { generateAccessCode, hashAccessCode } from "@/lib/crypto";
import { normalizeText } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ eventId: string; participantId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId, participantId } = await context.params;
    const body = (await req.json()) as {
      name?: unknown;
      identifier?: unknown;
      regenerateCode?: boolean;
    };

    if (body.regenerateCode) {
      const newCode = generateAccessCode();
      const accessCodeHash = hashAccessCode(eventId, participantId, newCode);
      await appsScriptClient.updateParticipantAccessCode({
        organizerId: auth.session.organizerId,
        eventId,
        participantId,
        accessCodeHash,
      });
      return NextResponse.json({ accessCode: newCode });
    }

    const name = normalizeText(body.name, 120);
    if (!name) {
      return NextResponse.json(
        { error: "Participant name is required." },
        { status: 400 }
      );
    }
    if (/^[=+\-@\t\r]/.test(name)) {
      return NextResponse.json(
        { error: "Name cannot start with a formula character." },
        { status: 400 }
      );
    }
    const identifier = normalizeText(body.identifier ?? "", 64);
    if (/^[=+\-@\t\r]/.test(identifier)) {
      return NextResponse.json(
        { error: "Identifier cannot start with a formula character." },
        { status: 400 }
      );
    }

    const updated = await appsScriptClient.updateParticipant({
      organizerId: auth.session.organizerId,
      eventId,
      participantId,
      name,
      identifier,
    });
    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ eventId: string; participantId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId, participantId } = await context.params;
    const res = await appsScriptClient.deleteParticipant({
      organizerId: auth.session.organizerId,
      eventId,
      participantId,
    });
    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(err);
  }
}
