import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { appsScriptClient, BackendError } from "@/lib/apps-script";
import { DEFAULT_TEXT_CONFIG, DEFAULT_THEME_CONFIG } from "@/lib/constants";
import {
  unsealOneTimeRecoveryLinkToken,
  verifyOneTimeRecoverySecret,
} from "@/lib/crypto";
import { getParticipantRecoverySession } from "@/lib/session";
import { validateTextConfig, validateThemeConfig } from "@/lib/validation";
import { ParticipantDrawView } from "@/components/ParticipantDrawView";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const event = await appsScriptClient.getPublicEventBySlug(slug);
    return {
      title: `${event.appearance.textConfig.eventTitle || event.eventName} — Drawly`,
      description:
        event.appearance.textConfig.description ||
        event.description ||
        undefined,
    };
  } catch {
    return { title: "Drawly Event" };
  }
}

export default async function PublicDrawPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ recovery?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;

  let publicEvent;
  try {
    publicEvent = await appsScriptClient.getPublicEventBySlug(slug);
  } catch (err) {
    if (err instanceof BackendError && err.status === 404) {
      notFound();
    }
    return (
      <main className="min-h-screen flex items-center justify-center bg-white px-4 text-neutral-950">
        <div className="max-w-md space-y-2 text-center">
          <h1 className="text-xl font-semibold">Unable to load event</h1>
          <p className="text-sm text-neutral-600">
            {err instanceof Error
              ? err.message
              : "Please try refreshing the page."}
          </p>
        </div>
      </main>
    );
  }

  let recognizedParticipant: {
    participantId: string;
    name: string;
    identifier: string;
  } | null = null;

  let recoveryLinkInfo: {
    status: "valid" | "used_or_expired";
    token?: string;
    participant?: {
      participantId: string;
      name: string;
      identifier: string;
    };
  } | null = null;

  if (publicEvent.status === "active") {
    const recovery = await getParticipantRecoverySession(slug);
    if (recovery && recovery.eventId === publicEvent.eventId) {
      try {
        const record = await appsScriptClient.getParticipantForDraw({
          slug,
          participantId: recovery.participantId,
        });
        const stillValid =
          record.status === "active" &&
          record.hasDrawn &&
          (!record.drawnAt || record.drawnAt === recovery.drawnAt) &&
          (!record.assignmentId ||
            !recovery.assignmentId ||
            record.assignmentId === recovery.assignmentId);

        if (stillValid) {
          recognizedParticipant = {
            participantId: recovery.participantId,
            name: record.participantName || recovery.participantName,
            identifier:
              record.participantIdentifier ?? recovery.participantIdentifier ?? "",
          };
        }
      } catch {
        recognizedParticipant = null;
      }
    }

    const rawRecoveryParam =
      typeof query.recovery === "string" ? query.recovery.trim() : "";
    if (rawRecoveryParam) {
      const link = unsealOneTimeRecoveryLinkToken(rawRecoveryParam, slug);
      if (!link || link.eventId !== publicEvent.eventId) {
        if (!recognizedParticipant) {
          recoveryLinkInfo = { status: "used_or_expired" };
        }
      } else {
        try {
          const record = await appsScriptClient.getParticipantForDraw({
            slug,
            participantId: link.participantId,
          });
          const validLink =
            record.status === "active" &&
            record.hasDrawn &&
            verifyOneTimeRecoverySecret(
              link.eventId,
              link.participantId,
              link.oneTimeSecret,
              record.accessCodeHash
            );

          if (validLink) {
            recoveryLinkInfo = {
              status: "valid",
              token: rawRecoveryParam,
              participant: {
                participantId: link.participantId,
                name: record.participantName || link.participantName,
                identifier:
                  record.participantIdentifier ??
                  link.participantIdentifier ??
                  "",
              },
            };
          } else if (
            !recognizedParticipant ||
            recognizedParticipant.participantId !== link.participantId
          ) {
            recoveryLinkInfo = { status: "used_or_expired" };
          }
        } catch {
          recoveryLinkInfo = { status: "used_or_expired" };
        }
      }
    }
  }

  let safeTheme = DEFAULT_THEME_CONFIG;
  try {
    safeTheme = validateThemeConfig(publicEvent.appearance?.themeConfig);
  } catch {
    safeTheme = DEFAULT_THEME_CONFIG;
  }

  const safeText = validateTextConfig(
    publicEvent.appearance?.textConfig ?? DEFAULT_TEXT_CONFIG,
    publicEvent.eventName
  );

  return (
    <main className="min-h-screen flex flex-col">
      <div className="flex-1 flex">
        <ParticipantDrawView
          eventSlug={publicEvent.eventSlug}
          status={publicEvent.status}
          verificationEnabled={publicEvent.verificationEnabled}
          themeConfig={safeTheme}
          textConfig={safeText}
          recognizedParticipant={recognizedParticipant}
          recoveryLinkInfo={recoveryLinkInfo}
        />
      </div>
    </main>
  );
}
