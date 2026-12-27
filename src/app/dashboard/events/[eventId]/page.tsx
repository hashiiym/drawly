import { notFound, redirect } from "next/navigation";
import { appsScriptClient, BackendError } from "@/lib/apps-script";
import { DEFAULT_TEXT_CONFIG, DEFAULT_THEME_CONFIG } from "@/lib/constants";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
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
      <div className="drawly-brand-scope min-h-screen flex flex-col bg-[#FAF9F6] text-[#151515]">
        <Navbar
          organizer={{
            displayName: session.displayName,
            email: session.email,
          }}
        />
        <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-12 sm:px-12">
          <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
            {err instanceof Error ? err.message : "Failed to load event."}
          </div>
        </main>
        <Footer />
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
    <div className="drawly-brand-scope min-h-screen flex flex-col bg-[#FAF9F6] text-[#151515]">
      <Navbar
        organizer={{
          displayName: session.displayName,
          email: session.email,
        }}
      />

      <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-10 sm:px-12">
        <div className="rounded-2xl border border-[#E4E2DD] bg-white p-6 sm:p-8">
          <EventDashboardClient
            initialEvent={data.event}
            initialAppearance={appearance}
            initialParticipants={data.participants}
          />
        </div>
      </main>

      <Footer />
    </div>
  );
}
