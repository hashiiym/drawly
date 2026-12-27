import { NextRequest, NextResponse } from "next/server";
import { appsScriptClient } from "@/lib/apps-script";
import { handleApiError, requireOrganizer } from "@/lib/api-helpers";
import {
  validateTextConfig,
  validateThemeConfig,
  validateThemePreset,
} from "@/lib/validation";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await requireOrganizer();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { eventId } = await context.params;
    const body = (await req.json()) as {
      themePreset?: unknown;
      themeConfig?: unknown;
      textConfig?: unknown;
    };

    const themePreset = validateThemePreset(body.themePreset);
    const themeConfig = validateThemeConfig(body.themeConfig);
    const textConfig = validateTextConfig(body.textConfig);

    const updated = await appsScriptClient.updateAppearance({
      organizerId: auth.session.organizerId,
      eventId,
      themePreset,
      themeConfig,
      textConfig,
    });

    return NextResponse.json({ appearance: updated.appearance });
  } catch (err) {
    return handleApiError(err);
  }
}
