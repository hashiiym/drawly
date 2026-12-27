import { redirect } from "next/navigation";
import { appsScriptClient } from "@/lib/apps-script";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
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
    <div className="drawly-brand-scope min-h-screen flex flex-col bg-[#FAF9F6] text-[#151515]">
      <Navbar
        organizer={{
          displayName: session.displayName,
          email: session.email,
        }}
      />

      <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-10 sm:px-12">
        <DashboardClient initialEvents={events} initialError={loadError} />
      </main>

      <Footer />
    </div>
  );
}
