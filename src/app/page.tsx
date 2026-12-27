import Link from "next/link";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { JoinDrawForm } from "@/components/JoinDrawForm";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const session = await getOrganizerSession();
  const params = await searchParams;

  return (
    <div className="drawly-brand-scope min-h-screen flex flex-col bg-[#FAF9F6] text-[#151515]">
      <Navbar
        organizer={
          session
            ? { displayName: session.displayName, email: session.email }
            : null
        }
      />

      <main className="flex-1 flex items-center justify-center px-6 py-16 sm:px-12">
        <div className="w-full max-w-2xl rounded-2xl border border-[#E4E2DD] bg-white p-8 sm:p-12 space-y-8">
          {params.auth_error && (
            <div
              role="alert"
              className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {params.auth_error}
            </div>
          )}

          <div className="space-y-4">
            <h1 className="text-4xl font-bold tracking-[-0.045em] text-[#151515] sm:text-5xl">
              A simpler way to draw.
            </h1>
            <p className="text-lg text-[#696965]">
              Create a draw. Share a link. Let everyone pick.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {session ? (
              <Link
                href="/create"
                className="inline-flex items-center justify-center rounded-[10px] bg-[#151515] px-5 py-3 text-sm font-medium text-white hover:bg-[#2a2a2a] transition-colors duration-150"
              >
                Create a Draw
              </Link>
            ) : (
              <a
                href="/api/auth/google?next=/create"
                className="inline-flex items-center justify-center rounded-[10px] bg-[#151515] px-5 py-3 text-sm font-medium text-white hover:bg-[#2a2a2a] transition-colors duration-150"
              >
                Create a Draw
              </a>
            )}

            <JoinDrawForm />

            {session ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center px-3 py-3 text-sm font-medium text-[#696965] hover:text-[#151515] transition-colors duration-150"
              >
                Go to Dashboard
              </Link>
            ) : (
              <a
                href="/api/auth/google?next=/dashboard"
                className="inline-flex items-center justify-center px-3 py-3 text-sm font-medium text-[#696965] hover:text-[#151515] transition-colors duration-150"
              >
                Organizer sign-in
              </a>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
