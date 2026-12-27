import { redirect } from "next/navigation";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { CreateEventWizard } from "@/components/CreateEventWizard";

export default async function CreateEventPage() {
  const session = await getOrganizerSession();
  if (!session) {
    redirect("/api/auth/google?next=/create");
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
        <div className="mb-8 space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950">
            Create a Draw Event
          </h1>
          <p className="text-sm text-neutral-600">
            Configure your event, import participants, customize appearance, and
            publish.
          </p>
        </div>

        <CreateEventWizard />
      </main>
    </div>
  );
}
