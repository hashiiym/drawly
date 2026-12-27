import { redirect } from "next/navigation";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CreateEventWizard } from "@/components/CreateEventWizard";

export default async function CreateEventPage() {
  const session = await getOrganizerSession();
  if (!session) {
    redirect("/api/auth/google?next=/create");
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
        <div className="mb-8 space-y-1.5">
          <h1 className="text-2xl font-bold tracking-[-0.045em] text-[#151515] sm:text-3xl">
            Create a Draw Event
          </h1>
          <p className="text-sm text-[#696965]">
            Configure your event, import participants, customize appearance, and
            publish.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E2DD] bg-white p-6 sm:p-8">
          <CreateEventWizard />
        </div>
      </main>

      <Footer />
    </div>
  );
}
