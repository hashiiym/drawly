"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { DEFAULT_TEXT_CONFIG, DEFAULT_THEME_CONFIG } from "@/lib/constants";
import { exportAccessCodesToCsv } from "@/lib/csv";
import { CsvParticipantImporter } from "@/components/CsvParticipantImporter";
import { AppearanceEditor } from "@/components/AppearanceEditor";
import type {
  DrawEvent,
  GeneratedAccessCode,
  ParticipantInput,
  TextConfig,
  ThemeConfig,
  ThemePreset,
} from "@/types/drawly";

const STEPS = [
  "Event details",
  "Import participants",
  "Customize appearance",
  "Publish",
] as const;

export function CreateEventWizard() {
  const [step, setStep] = useState<number>(0);

  // Step 1
  const [eventId, setEventId] = useState<string | null>(null);
  const [eventRecord, setEventRecord] = useState<DrawEvent | null>(null);
  const [eventName, setEventName] = useState("");
  const [description, setDescription] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [verificationEnabled, setVerificationEnabled] = useState(true);
  const [disableAck, setDisableAck] = useState(false);

  // Step 2
  const [participants, setParticipants] = useState<ParticipantInput[]>([]);
  const [generatedCodes, setGeneratedCodes] = useState<GeneratedAccessCode[]>(
    []
  );

  // Step 3
  const [themePreset, setThemePreset] = useState<ThemePreset>("minimal");
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>({
    ...DEFAULT_THEME_CONFIG,
  });
  const [textConfig, setTextConfig] = useState<TextConfig>({
    ...DEFAULT_TEXT_CONFIG,
  });

  // Step 4
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (eventName.trim().length < 2) {
      setError("Event name must be at least 2 characters.");
      return;
    }
    if (!verificationEnabled && !disableAck) {
      setError(
        "Please acknowledge the security notice before disabling participant access codes."
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = eventId ? `/api/events/${eventId}` : "/api/events";
      const method = eventId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName: eventName.trim(),
          description: description.trim(),
          eventDate,
          verificationEnabled,
        }),
      });
      const data = (await res.json()) as {
        event?: DrawEvent;
        appearance?: {
          themePreset: ThemePreset;
          themeConfig: ThemeConfig;
          textConfig: TextConfig;
        };
        error?: string;
      };

      if (!res.ok || !data.event) {
        throw new Error(data.error || "Failed to save event details.");
      }

      setEventId(data.event.eventId);
      setEventRecord(data.event);
      if (data.appearance) {
        setThemePreset(data.appearance.themePreset);
        setThemeConfig(data.appearance.themeConfig);
        setTextConfig(data.appearance.textConfig);
      } else {
        setTextConfig((prev) => ({
          ...prev,
          eventTitle: data.event!.eventName,
          description: data.event!.description,
        }));
      }
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create event.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStep2Save() {
    if (!eventId) return;
    setError("");
    if (participants.length < 2) {
      setError("At least 2 participants are required to continue.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/events/${eventId}/participants`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participants }),
      });
      const data = (await res.json()) as {
        participants?: {
          participantId: string;
          name: string;
          identifier: string;
        }[];
        participantCount?: number;
        accessCodes?: GeneratedAccessCode[];
        error?: string;
      };
      if (!res.ok || !data.participants) {
        throw new Error(data.error || "Failed to save participants.");
      }

      setParticipants(
        data.participants.map((p) => ({
          participantId: p.participantId,
          name: p.name,
          identifier: p.identifier,
        }))
      );
      setGeneratedCodes(data.accessCodes ?? []);
      setEventRecord((prev) =>
        prev
          ? { ...prev, participantCount: data.participantCount ?? prev.participantCount }
          : prev
      );
      setStep(2);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save participants."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePublish() {
    if (!eventId) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`/api/events/${eventId}/publish`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        event?: DrawEvent;
        error?: string;
      };
      if (!res.ok || !data.event) {
        throw new Error(data.error || "Failed to publish event.");
      }
      setEventRecord(data.event);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish event.");
    } finally {
      setSubmitting(false);
    }
  }

  function downloadAccessCodesCsv() {
    if (generatedCodes.length === 0) return;
    const csv = exportAccessCodesToCsv(generatedCodes);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${eventRecord?.eventSlug || "drawly"}-access-codes.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const shareUrl =
    typeof window !== "undefined" && eventRecord
      ? `${window.location.origin}/draw/${eventRecord.eventSlug}`
      : eventRecord
        ? `/draw/${eventRecord.eventSlug}`
        : "";

  async function handleCopyLink() {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-8">
      {/* Step Indicator */}
      <nav aria-label="Creation steps" className="border-b border-neutral-200 pb-4">
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STEPS.map((label, idx) => {
            const active = idx === step;
            const completed = idx < step || (idx === 3 && eventRecord?.status === "active");
            return (
              <li
                key={label}
                className={`flex items-center gap-2.5 text-xs font-medium ${
                  active
                    ? "text-neutral-950"
                    : completed
                      ? "text-neutral-700"
                      : "text-neutral-400"
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                    active
                      ? "border-neutral-950 bg-neutral-950 text-white"
                      : completed
                        ? "border-neutral-950 bg-white text-neutral-950"
                        : "border-neutral-300 bg-white text-neutral-400"
                  }`}
                >
                  {completed && !active ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Step 1: Event details */}
      {step === 0 && (
        <form onSubmit={handleStep1Submit} className="max-w-xl space-y-5">
          <div>
            <label className="block text-sm font-medium text-neutral-900 mb-1.5">
              Event name *
            </label>
            <input
              type="text"
              required
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="e.g. CS Class Gift Exchange"
              className="w-full rounded-md border border-neutral-300 px-3.5 py-2.5 text-sm focus:border-neutral-950 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-900 mb-1.5">
              Optional description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief instructions or context for participants..."
              className="w-full rounded-md border border-neutral-300 px-3.5 py-2.5 text-sm focus:border-neutral-950 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-900 mb-1.5">
              Optional event date
            </label>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="rounded-md border border-neutral-300 px-3.5 py-2 text-sm focus:border-neutral-950 focus:outline-none"
            />
          </div>

          <div className="rounded-lg border border-neutral-200 p-4 space-y-3 bg-neutral-50">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-sm font-medium text-neutral-950">
                  <ShieldCheck className="h-4 w-4" />
                  Private participant access codes
                </div>
                <p className="text-xs text-neutral-600">
                  Enabled by default to prevent participants from drawing or
                  viewing someone else&apos;s result.
                </p>
              </div>
              <input
                type="checkbox"
                checked={verificationEnabled}
                onChange={(e) => {
                  setVerificationEnabled(e.target.checked);
                  if (e.target.checked) setDisableAck(false);
                }}
                aria-label="Enable private participant access codes"
                className="h-4 w-4 mt-1 accent-neutral-950"
              />
            </div>

            {!verificationEnabled && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Without access codes, anyone with the event link could select
                    another participant&apos;s name if they have not drawn yet.
                    Result recovery after refresh is also disabled.
                  </span>
                </div>
                <label className="flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={disableAck}
                    onChange={(e) => setDisableAck(e.target.checked)}
                    className="accent-neutral-950"
                  />
                  I understand and trust all participants in this group.
                </label>
              </div>
            )}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Continue to Participants</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      )}

      {/* Step 2: Import participants */}
      {step === 1 && (
        <div className="space-y-6">
          <CsvParticipantImporter
            participants={participants}
            onChange={setParticipants}
          />

          <div className="flex items-center justify-between border-t border-neutral-200 pt-5">
            <button
              type="button"
              onClick={() => setStep(0)}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>

            <button
              type="button"
              onClick={handleStep2Save}
              disabled={submitting || participants.length < 2}
              className="inline-flex items-center gap-2 rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Save &amp; Customize Appearance</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Customize appearance */}
      {step === 2 && eventId && eventRecord && (
        <div className="space-y-6">
          {verificationEnabled && generatedCodes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
              <div className="text-xs text-neutral-700">
                <strong>Access codes generated.</strong> Download the CSV now so
                you can share each participant&apos;s private code.
              </div>
              <button
                type="button"
                onClick={downloadAccessCodesCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-900 hover:bg-neutral-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download Access Codes CSV
              </button>
            </div>
          )}

          <AppearanceEditor
            eventId={eventId}
            eventName={eventRecord.eventName}
            eventSlug={eventRecord.eventSlug}
            verificationEnabled={verificationEnabled}
            initialPreset={themePreset}
            initialTheme={themeConfig}
            initialText={textConfig}
            onSaved={(next) => {
              setThemePreset(next.themePreset);
              setThemeConfig(next.themeConfig);
              setTextConfig(next.textConfig);
            }}
          />

          <div className="flex items-center justify-between border-t border-neutral-200 pt-5">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>

            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
            >
              <span>Continue to Publish</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Publish */}
      {step === 3 && eventId && eventRecord && (
        <div className="max-w-xl space-y-6">
          <div className="rounded-lg border border-neutral-200 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-neutral-950">
              Event Summary
            </h2>
            <dl className="grid grid-cols-2 gap-y-3 text-sm">
              <dt className="text-neutral-500">Event name</dt>
              <dd className="font-medium text-neutral-950">
                {eventRecord.eventName}
              </dd>

              <dt className="text-neutral-500">Participants</dt>
              <dd className="font-medium text-neutral-950">
                {participants.length}
              </dd>

              <dt className="text-neutral-500">Access codes</dt>
              <dd className="font-medium text-neutral-950">
                {verificationEnabled ? "Enabled (Private)" : "Disabled"}
              </dd>

              <dt className="text-neutral-500">Theme preset</dt>
              <dd className="font-medium capitalize text-neutral-950">
                {themePreset}
              </dd>

              <dt className="text-neutral-500">Status</dt>
              <dd className="font-medium capitalize text-neutral-950">
                {eventRecord.status}
              </dd>
            </dl>
          </div>

          {verificationEnabled && generatedCodes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
              <p className="text-xs text-neutral-700">
                Only hashed access codes are saved in Google Sheets. Keep your
                downloaded CSV safe to distribute codes.
              </p>
              <button
                type="button"
                onClick={downloadAccessCodesCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-900 hover:bg-neutral-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download Access Codes CSV
              </button>
            </div>
          )}

          {eventRecord.status === "draft" ? (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>

              <button
                type="button"
                onClick={handlePublish}
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-md bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Finalize &amp; Publish Event</span>
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-5 space-y-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-emerald-950">
                  Event published and assignments locked
                </p>
                <p className="text-xs text-emerald-800">
                  Share this unique link with your participants.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 rounded-md border border-emerald-300 bg-white px-3 py-2 font-mono text-xs text-neutral-900"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Link
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={`/draw/${eventRecord.eventSlug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-900 underline underline-offset-4"
                >
                  Open participant page
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href={`/dashboard/events/${eventRecord.eventId}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-900 hover:bg-neutral-50"
                >
                  Manage in Event Dashboard
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
