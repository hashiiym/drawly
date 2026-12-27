import { notFound, redirect } from "next/navigation";
import { appsScriptClient, BackendError } from "@/lib/apps-script";
import { DEFAULT_TEXT_CONFIG, DEFAULT_THEME_CONFIG } from "@/lib/constants";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { EventDashboardClient } from "@/components/EventDashboardClient";

export const dynamic = "force-dynamic";

export default async function EventDashboardPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const session = await getOrganizerSession();
  const { eventId } = await params;

  if (!session) {
    redirect(`/api/auth/google?next=${encodeURIComponent(`/dashboard/events/${eventId}`)}`);
  }

  let data;
  try {
    data = await appsScriptClient.getOrganizerEvent(session.organizerId, eventId);
  } catch (err) {
    if (err instanceof BackendError && (err.status === 404 || err.status === 403)) {
      notFound();
    }
    return (
      <div className="min-h-screen bg-white text-neutral-950">
        <Navbar
          organizer={{
            displayName: session.displayName,
            email: session.email,
          }}
        />
        <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <p className="text-sm text-red-600">
            {err instanceof Error ? err.message : "Failed to load event."}
          </p>
        </main>
      </div>
    );
  }

  const appearance = data.appearance ?? {
    appearanceId: "",
    eventId: data.event.eventId,
    themePreset: "minimal" as const,
    themeConfig: { ...DEFAULT_THEME_CONFIG },
    textConfig: {
      ...DEFAULT_TEXT_CONFIG,
      eventTitle: data.event.eventName,
      description: data.event.description,
    },
    updatedAt: data.event.updatedAt,
  };

  return (
    <div className="min-h-screen bg-white text-neutral-950">
      <Navbar
        organizer={{
          displayName: session.displayName,
          email: session.email,
        }}
      />

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <EventDashboardClient
          initialEvent={data.event}
          initialAppearance={appearance}
          initialParticipants={data.participants}
        />
      </main>
    </div>
  );
}
