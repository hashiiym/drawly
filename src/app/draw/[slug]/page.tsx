import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { appsScriptClient, BackendError } from "@/lib/apps-script";
import { DEFAULT_TEXT_CONFIG, DEFAULT_THEME_CONFIG } from "@/lib/constants";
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
      description: event.appearance.textConfig.description || event.description || undefined,
    };
  } catch {
    return { title: "Drawly Event" };
  }
}

export default async function PublicDrawPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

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
        />
      </div>
    </main>
  );
}
