import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Code2,
  GitPullRequest,
  Link2,
  MessageSquarePlus,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { getOrganizerSession } from "@/lib/session";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { JoinDrawForm } from "@/components/JoinDrawForm";

const STEPS = [
  {
    number: "01",
    title: "Create",
    description: "Upload your participant list.",
    icon: Upload,
  },
  {
    number: "02",
    title: "Customize",
    description: "Personalize your event's appearance and content.",
    icon: SlidersHorizontal,
  },
  {
    number: "03",
    title: "Draw",
    description: "Share a link and let everyone discover their assigned name.",
    icon: Link2,
  },
] as const;

const FEATURES = [
  "Fair and randomized name allocation.",
  "Customizable event pages.",
  "CSV participant importing.",
  "Permanent participant assignments.",
  "No participant registration required.",
  "Private organizer dashboard.",
] as const;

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

      <main className="flex-1 mx-auto w-full max-w-5xl px-6 py-12 sm:px-12 sm:py-16 space-y-16">
        {/* Hero */}
        <section className="rounded-2xl border border-[#E4E2DD] bg-white p-8 sm:p-12 space-y-7">
          {params.auth_error && (
            <div
              role="alert"
              className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {params.auth_error}
            </div>
          )}

          <div className="space-y-4 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#696965]">
              The open-source draw platform
            </p>
            <h1 className="text-4xl font-bold tracking-[-0.045em] text-[#151515] sm:text-5xl">
              A simpler way to draw.
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-[#696965]">
              Create fair, randomized name draws for any occasion. Upload your
              participants, personalize your event and share a single link.
              Drawly takes care of the rest.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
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

              {session && (
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center px-3 py-3 text-sm font-medium text-[#696965] hover:text-[#151515] transition-colors duration-150"
                >
                  Go to Dashboard
                </Link>
              )}
            </div>

            <p className="text-xs text-[#696965]">
              No participant accounts required.
            </p>
          </div>
        </section>

        {/* How it works */}
        <section aria-labelledby="how-it-works-heading" className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#696965]">
              Workflow
            </p>
            <h2
              id="how-it-works-heading"
              className="text-2xl font-bold tracking-[-0.03em] text-[#151515]"
            >
              How it works
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="rounded-2xl border border-[#E4E2DD] bg-white p-6 space-y-3"
                >
                  <div className="flex items-center justify-between text-[#696965]">
                    <Icon className="h-4 w-4 text-[#151515]" />
                    <span className="font-mono text-xs">{step.number}</span>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-[#151515]">
                      {step.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#696965]">
                      {step.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Core features */}
        <section aria-labelledby="features-heading" className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#696965]">
              Capabilities
            </p>
            <h2
              id="features-heading"
              className="text-2xl font-bold tracking-[-0.03em] text-[#151515]"
            >
              Core features
            </h2>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <li
                key={feature}
                className="flex items-start gap-3 rounded-xl border border-[#E4E2DD] bg-white px-4 py-3.5 text-sm text-[#151515]"
              >
                <Check className="h-4 w-4 shrink-0 mt-0.5 text-[#151515]" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Open-source community */}
        <section
          aria-labelledby="open-source-heading"
          className="rounded-2xl border border-[#E4E2DD] bg-white p-8 sm:p-10 space-y-6"
        >
          <div className="space-y-2.5 max-w-2xl">
            <h2
              id="open-source-heading"
              className="text-2xl font-bold tracking-[-0.03em] text-[#151515]"
            >
              Open source. Open to ideas.
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-[#696965]">
              Drawly is an open-source project built to make random name
              selection simpler for everyone. Have an idea, found a bug or want
              to contribute? We&apos;d love to hear from you.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://github.com/hashiiym/drawly"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-[10px] bg-[#151515] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#2a2a2a] transition-colors duration-150"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>View Source Code</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>

            <a
              href="https://github.com/hashiiym/drawly/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-[10px] border border-[#E4E2DD] bg-white px-4 py-2.5 text-xs font-medium text-[#151515] hover:border-[#151515]/40 hover:bg-[#FAF9F6] transition-colors duration-150"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Suggest an Improvement</span>
            </a>

            <a
              href="https://github.com/hashiiym/drawly/pulls"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-[10px] border border-[#E4E2DD] bg-white px-4 py-2.5 text-xs font-medium text-[#151515] hover:border-[#151515]/40 hover:bg-[#FAF9F6] transition-colors duration-150"
            >
              <GitPullRequest className="h-3.5 w-3.5" />
              <span>Contribute to Drawly</span>
            </a>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
