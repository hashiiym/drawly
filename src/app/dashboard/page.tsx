import { redirect } from "next/navigation";
import { appsScriptClient } from "@/lib/apps-script";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { DashboardClient } from "@/components/DashboardClient";
import type { DrawEvent } from "@/types/drawly";

export default async function DashboardPage() {
  const session = await getOrganizerSession();
  if (!session) {
    redirect("/api/auth/google?next=/dashboard");
  }

  let events: DrawEvent[] = [];
  let loadError = "";

  try {
    const res = await appsScriptClient.listOrganizerEvents(session.organizerId);
    events = res.events;
  } catch (err) {
    loadError =
      err instanceof Error ? err.message : "Unable to load events right now.";
  }

  return (
    <div className="min-h-screen bg-white text-neutral-950">
      <Navbar
        organizer={{
          displayName: session.displayName,
          email: session.email,
        }}
      />

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <DashboardClient initialEvents={events} initialError={loadError} />
      </main>
    </div>
  );
}
