import Link from "next/link";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { JoinDrawForm } from "@/components/JoinDrawForm";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const session = await getOrganizerSession();
  const params = await searchParams;

  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-950">
      <Navbar
        organizer={
          session
            ? { displayName: session.displayName, email: session.email }
            : null
        }
      />

      <main className="flex-1 flex items-center justify-center px-4 py-16 sm:px-6">
        <div className="w-full max-w-2xl space-y-8">
          {params.auth_error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {params.auth_error}
            </div>
          )}

          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-500">
              Drawly
            </p>
            <h1 className="text-4xl font-bold tracking-tight text-neutral-950 sm:text-5xl">
              A simpler way to draw.
            </h1>
            <p className="text-lg text-neutral-600">
              Create a draw. Share a link. Let everyone pick.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {session ? (
              <Link
                href="/create"
                className="inline-flex items-center justify-center rounded-md bg-neutral-950 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
              >
                Create a Draw
              </Link>
            ) : (
              <a
                href="/api/auth/google?next=/create"
                className="inline-flex items-center justify-center rounded-md bg-neutral-950 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
              >
                Create a Draw
              </a>
            )}

            <JoinDrawForm />

            {session ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center px-3 py-3 text-sm font-medium text-neutral-600 hover:text-neutral-950 transition-colors"
              >
                Go to Dashboard
              </Link>
            ) : (
              <a
                href="/api/auth/google?next=/dashboard"
                className="inline-flex items-center justify-center px-3 py-3 text-sm font-medium text-neutral-600 hover:text-neutral-950 transition-colors"
              >
                Organizer sign-in
              </a>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
