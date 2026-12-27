import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";
import { DEFAULT_TEXT_CONFIG, DEFAULT_THEME_CONFIG } from "@/lib/constants";
import { generateEventSlug, generateId } from "@/lib/crypto";
import { validateEventDetails } from "@/lib/validation";

export async function GET() {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const data = await appsScriptClient.listOrganizerEvents(
      auth.session.organizerId
    );
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const details = validateEventDetails(body);
    const eventId = generateId("evt");
    const appearanceId = generateId("app");
    const eventSlug = generateEventSlug(details.eventName);

    const created = await appsScriptClient.createEvent({
      eventId,
      organizerId: auth.session.organizerId,
      eventName: details.eventName,
      eventSlug,
      description: details.description,
      eventDate: details.eventDate,
      verificationEnabled: details.verificationEnabled,
      appearanceId,
      themePreset: "minimal",
      themeConfig: { ...DEFAULT_THEME_CONFIG },
      textConfig: {
        ...DEFAULT_TEXT_CONFIG,
        eventTitle: details.eventName,
        description: details.description,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
