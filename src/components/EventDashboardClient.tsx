"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Unlock,
} from "lucide-react";
import { DEFAULT_TEXT_CONFIG, DEFAULT_THEME_CONFIG } from "@/lib/constants";
import { exportAccessCodesToCsv, exportResultsToCsv } from "@/lib/csv";
import { AppearanceEditor } from "@/components/AppearanceEditor";
import { CsvParticipantImporter } from "@/components/CsvParticipantImporter";
import type {
  AssignmentResultRow,
  DrawEvent,
  EventAppearance,
  GeneratedAccessCode,
  ParticipantInput,
  ParticipantRecord,
} from "@/types/drawly";

interface EventDashboardClientProps {
  initialEvent: DrawEvent;
  initialAppearance: EventAppearance;
  initialParticipants: ParticipantRecord[];
}

type TabId = "overview" | "participants" | "results" | "appearance";
const PAGE_SIZE = 20;

export function EventDashboardClient({
  initialEvent,
  initialAppearance,
  initialParticipants,
}: EventDashboardClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("overview");
  const [event, setEvent] = useState<DrawEvent>(initialEvent);
  const [appearance, setAppearance] = useState<EventAppearance>(initialAppearance);
  const [participants, setParticipants] =
    useState<ParticipantRecord[]>(initialParticipants);

  const [results, setResults] = useState<AssignmentResultRow[]>([]);
  const [resultsLoading, setResultsLoading] = useState(false);

  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Participant editing / re-import in Draft
  const [editingImport, setEditingImport] = useState(false);
  const [draftInputs, setDraftInputs] = useState<ParticipantInput[]>(() =>
    initialParticipants.map((p) => ({
      participantId: p.participantId,
      name: p.name,
      identifier: p.identifier,
    }))
  );
  const [generatedCodes, setGeneratedCodes] = useState<GeneratedAccessCode[]>(
    []
  );
  const [regeneratedSingle, setRegeneratedSingle] = useState<{
    name: string;
    code: string;
  } | null>(null);
  const [recoveryLinkBanner, setRecoveryLinkBanner] = useState<{
    name: string;
    url: string;
    expiresAt: string;
  } | null>(null);
  const [copiedRecoveryUrl, setCopiedRecoveryUrl] = useState(false);

  // Filters & pagination
  const [participantSearch, setParticipantSearch] = useState("");
  const [participantPage, setParticipantPage] = useState(1);
  const [resultSearch, setResultSearch] = useState("");
  const [resultPage, setResultPage] = useState(1);

  // Confirmation modals
  const [confirmModal, setConfirmModal] = useState<
    null | "reset" | "delete" | "disable-verification"
  >(null);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/draw/${event.eventSlug}`
      : `/draw/${event.eventSlug}`;

  const fetchResults = useCallback(async () => {
    setResultsLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/events/${event.eventId}/results`);
      const data = (await res.json()) as {
        event?: DrawEvent;
        results?: AssignmentResultRow[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to load results.");
      }
      if (data.event) setEvent(data.event);
      setResults(data.results ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load results.");
    } finally {
      setResultsLoading(false);
    }
  }, [event.eventId]);

  useEffect(() => {
    if (tab === "results" && event.status !== "draft") {
      fetchResults();
    }
  }, [tab, event.status, fetchResults]);

  async function refreshOrganizerEvent() {
    const res = await fetch(`/api/events/${event.eventId}`);
    const data = (await res.json()) as {
      event?: DrawEvent;
      appearance?: EventAppearance;
      participants?: ParticipantRecord[];
    };
    if (res.ok && data.event) {
      setEvent(data.event);
      if (data.appearance) setAppearance(data.appearance);
      if (data.participants) {
        setParticipants(data.participants);
        setDraftInputs(
          data.participants.map((p) => ({
            participantId: p.participantId,
            name: p.name,
            identifier: p.identifier,
          }))
        );
      }
    }
  }

  async function handleCopyLink() {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handlePublish() {
    setBusyAction("publish");
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/events/${event.eventId}/publish`, {
        method: "POST",
      });
      const data = (await res.json()) as { event?: DrawEvent; error?: string };
      if (!res.ok || !data.event) {
        throw new Error(data.error || "Failed to publish event.");
      }
      setEvent(data.event);
      setEditingImport(false);
      setNotice("Event published. Assignments are locked and ready.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish event.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleStatusChange(nextStatus: "active" | "closed") {
    setBusyAction("status");
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/events/${event.eventId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { event?: DrawEvent; error?: string };
      if (!res.ok || !data.event) {
        throw new Error(data.error || "Failed to update event status.");
      }
      setEvent(data.event);
      setNotice(
        nextStatus === "closed"
          ? "Event closed. No new draws will be accepted."
          : "Event reopened without changing assignments."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not change event status."
      );
    } finally {
      setBusyAction("");
    }
  }

  async function handleVerificationToggle(enable: boolean) {
    setBusyAction("verification");
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/events/${event.eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName: event.eventName,
          description: event.description,
          eventDate: event.eventDate,
          verificationEnabled: enable,
        }),
      });
      const data = (await res.json()) as { event?: DrawEvent; error?: string };
      if (!res.ok || !data.event) {
        throw new Error(data.error || "Failed to update verification setting.");
      }
      setEvent(data.event);
      setConfirmModal(null);
      setNotice(
        enable
          ? "Private participant access codes enabled."
          : "Participant access codes disabled."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update setting."
      );
    } finally {
      setBusyAction("");
    }
  }

  async function handleResetEvent() {
    setBusyAction("reset");
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/events/${event.eventId}/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const data = (await res.json()) as { event?: DrawEvent; error?: string };
      if (!res.ok || !data.event) {
        throw new Error(data.error || "Failed to reset event.");
      }
      setEvent(data.event);
      setResults([]);
      await refreshOrganizerEvent();
      setConfirmModal(null);
      setNotice(
        "Event reset to Draft. All previous assignments and draw records were cleared."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset event.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleDeleteEvent() {
    setBusyAction("delete");
    setError("");
    try {
      const res = await fetch(`/api/events/${event.eventId}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete event.");
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete event.");
      setBusyAction("");
    }
  }

  async function handleSaveDraftParticipants() {
    setBusyAction("save-participants");
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/events/${event.eventId}/participants`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participants: draftInputs }),
      });
      const data = (await res.json()) as {
        participants?: ParticipantRecord[];
        participantCount?: number;
        accessCodes?: GeneratedAccessCode[];
        error?: string;
      };
      if (!res.ok || !data.participants) {
        throw new Error(data.error || "Failed to save participants.");
      }
      setParticipants(data.participants);
      setDraftInputs(
        data.participants.map((p) => ({
          participantId: p.participantId,
          name: p.name,
          identifier: p.identifier,
        }))
      );
      setGeneratedCodes(data.accessCodes ?? []);
      setEvent((prev) => ({
        ...prev,
        participantCount: data.participantCount ?? prev.participantCount,
      }));
      setEditingImport(false);
      setNotice("Participant list updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save participants."
      );
    } finally {
      setBusyAction("");
    }
  }

  async function handleRegenerateCode(p: ParticipantRecord) {
    setBusyAction(`code-${p.participantId}`);
    setError("");
    try {
      const res = await fetch(
        `/api/events/${event.eventId}/participants/${p.participantId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ regenerateCode: true }),
        }
      );
      const data = (await res.json()) as { accessCode?: string; error?: string };
      if (!res.ok || !data.accessCode) {
        throw new Error(data.error || "Failed to regenerate access code.");
      }
      setRegeneratedSingle({ name: p.name, code: data.accessCode });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not regenerate code."
      );
    } finally {
      setBusyAction("");
    }
  }

  async function handleGenerateRecoveryLink(p: ParticipantRecord) {
    setBusyAction(`rec-${p.participantId}`);
    setError("");
    setCopiedRecoveryUrl(false);
    try {
      const res = await fetch(
        `/api/events/${event.eventId}/participants/${p.participantId}/recovery-link`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        recoveryUrl?: string;
        expiresAt?: string;
        error?: string;
      };
      if (!res.ok || !data.recoveryUrl) {
        throw new Error(data.error || "Failed to generate recovery link.");
      }
      setRecoveryLinkBanner({
        name: p.name,
        url: data.recoveryUrl,
        expiresAt: data.expiresAt || "",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate recovery link."
      );
    } finally {
      setBusyAction("");
    }
  }

  function handleExportResults() {
    const csv = exportResultsToCsv(results);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.eventSlug}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadAccessCodes() {
    if (generatedCodes.length === 0) return;
    const csv = exportAccessCodesToCsv(generatedCodes);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.eventSlug}-access-codes.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const pendingDraws = Math.max(
    0,
    event.participantCount - event.completedDrawCount
  );
  const participationPct =
    event.participantCount > 0
      ? Math.round((event.completedDrawCount / event.participantCount) * 100)
      : 0;

  const filteredParticipants = useMemo(() => {
    const q = participantSearch.trim().toLocaleLowerCase();
    return participants.filter(
      (p) =>
        !q ||
        p.name.toLocaleLowerCase().includes(q) ||
        p.identifier.toLocaleLowerCase().includes(q)
    );
  }, [participants, participantSearch]);

  const participantTotalPages = Math.max(
    1,
    Math.ceil(filteredParticipants.length / PAGE_SIZE)
  );
  const safeParticipantPage = Math.min(participantPage, participantTotalPages);
  const pagedParticipants = filteredParticipants.slice(
    (safeParticipantPage - 1) * PAGE_SIZE,
    safeParticipantPage * PAGE_SIZE
  );

  const filteredResults = useMemo(() => {
    const q = resultSearch.trim().toLocaleLowerCase();
    return results.filter(
      (r) =>
        !q ||
        r.giverName.toLocaleLowerCase().includes(q) ||
        r.giverIdentifier.toLocaleLowerCase().includes(q)
    );
  }, [results, resultSearch]);

  const resultTotalPages = Math.max(
    1,
    Math.ceil(filteredResults.length / PAGE_SIZE)
  );
  const safeResultPage = Math.min(resultPage, resultTotalPages);
  const pagedResults = filteredResults.slice(
    (safeResultPage - 1) * PAGE_SIZE,
    safeResultPage * PAGE_SIZE
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All events
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-950">
              {event.eventName}
            </h1>
            <span className="rounded-full border border-neutral-300 bg-neutral-100 px-2.5 py-0.5 text-xs font-medium capitalize text-neutral-800">
              {event.status}
            </span>
          </div>
          {event.description && (
            <p className="text-sm text-neutral-600">{event.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-900 hover:bg-neutral-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied Link
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Event Link
              </>
            )}
          </button>

          <Link
            href={`/draw/${event.eventSlug}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-900 hover:bg-neutral-50"
          >
            Open Page
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-neutral-200">
        <nav role="tablist" aria-label="Event sections" className="flex gap-6 overflow-x-auto">
          {(
            [
              ["overview", "Overview"],
              ["participants", `Participants (${event.participantCount})`],
              ["results", "Results"],
              ["appearance", "Appearance"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`border-b-2 pb-3 text-sm font-medium whitespace-nowrap transition-colors ${
                tab === id
                  ? "border-neutral-950 text-neutral-950"
                  : "border-transparent text-neutral-500 hover:text-neutral-900"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500">Total Participants</p>
              <p className="mt-1 text-2xl font-semibold text-neutral-950">
                {event.participantCount}
              </p>
            </div>
            <div className="rounded-lg border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500">Completed Draws</p>
              <p className="mt-1 text-2xl font-semibold text-neutral-950">
                {event.completedDrawCount}
              </p>
            </div>
            <div className="rounded-lg border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500">Pending Draws</p>
              <p className="mt-1 text-2xl font-semibold text-neutral-950">
                {event.status === "draft" ? event.participantCount : pendingDraws}
              </p>
            </div>
            <div className="rounded-lg border border-neutral-200 p-4">
              <p className="text-xs text-neutral-500">Participation</p>
              <p className="mt-1 text-2xl font-semibold text-neutral-950">
                {event.status === "draft" ? "0%" : `${participationPct}%`}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-neutral-200 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-neutral-950">
              Event Link &amp; Access Control
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 min-w-[240px] rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-800"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied" : "Copy Link"}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-4">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-neutral-900">
                  Private participant access codes:{" "}
                  <span className="font-semibold">
                    {event.verificationEnabled ? "Enabled" : "Disabled"}
                  </span>
                </p>
                <p className="text-xs text-neutral-500">
                  {event.verificationEnabled
                    ? "Participants must enter their assigned access code to draw or recover their result."
                    : "Anyone with the link can select a pending participant name without a code."}
                </p>
              </div>
              {event.verificationEnabled ? (
                <button
                  type="button"
                  onClick={() => setConfirmModal("disable-verification")}
                  disabled={busyAction !== ""}
                  className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  Disable access codes
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleVerificationToggle(true)}
                  disabled={busyAction !== ""}
                  className="rounded-md border border-neutral-900 bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
                >
                  Enable access codes
                </button>
              )}
            </div>
          </div>

          {/* Lifecycle controls */}
          <div className="rounded-lg border border-neutral-200 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-neutral-950">
              Event Management
            </h2>

            <div className="flex flex-wrap items-center gap-3">
              {event.status === "draft" && (
                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={busyAction !== "" || event.participantCount < 2}
                  className="inline-flex items-center gap-2 rounded-md bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
                >
                  {busyAction === "publish" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Publish Event &amp; Generate Assignments
                </button>
              )}

              {event.status === "active" && (
                <button
                  type="button"
                  onClick={() => handleStatusChange("closed")}
                  disabled={busyAction !== ""}
                  className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-medium text-neutral-900 hover:bg-neutral-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Close Event
                </button>
              )}

              {event.status === "closed" && (
                <button
                  type="button"
                  onClick={() => handleStatusChange("active")}
                  disabled={busyAction !== ""}
                  className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Reopen Event
                </button>
              )}

              {event.status !== "draft" && (
                <button
                  type="button"
                  onClick={() => setConfirmModal("reset")}
                  disabled={busyAction !== ""}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Event
                </button>
              )}

              <button
                type="button"
                onClick={() => setConfirmModal("delete")}
                disabled={busyAction !== ""}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Event
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PARTICIPANTS */}
      {tab === "participants" && (
        <div className="space-y-5">
          {generatedCodes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
              <span className="text-xs text-neutral-700">
                New access codes were generated when you saved the participant
                list.
              </span>
              <button
                type="button"
                onClick={handleDownloadAccessCodes}
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-900 hover:bg-neutral-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download Access Codes CSV
              </button>
            </div>
          )}

          {regeneratedSingle && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950">
              <span>
                New private access code for{" "}
                <strong>{regeneratedSingle.name}</strong>:{" "}
                <code className="rounded bg-white px-2 py-0.5 font-mono font-bold border border-emerald-300">
                  {regeneratedSingle.code}
                </code>
              </span>
              <button
                type="button"
                onClick={() => setRegeneratedSingle(null)}
                className="underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {recoveryLinkBanner && (
            <div className="rounded-lg border border-neutral-300 bg-neutral-50 p-4 space-y-2.5 text-xs text-neutral-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Single-use recovery link for{" "}
                  <strong>{recoveryLinkBanner.name}</strong> (valid for 24 hours,
                  expires after one use):
                </span>
                <button
                  type="button"
                  onClick={() => setRecoveryLinkBanner(null)}
                  className="text-neutral-500 underline"
                >
                  Dismiss
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={recoveryLinkBanner.url}
                  className="flex-1 min-w-[220px] rounded border border-neutral-300 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(recoveryLinkBanner.url);
                    setCopiedRecoveryUrl(true);
                    setTimeout(() => setCopiedRecoveryUrl(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded bg-neutral-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800"
                >
                  {copiedRecoveryUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Recovery Link
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {event.status === "draft" && editingImport ? (
            <div className="space-y-4">
              <CsvParticipantImporter
                participants={draftInputs}
                onChange={setDraftInputs}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveDraftParticipants}
                  disabled={busyAction !== "" || draftInputs.length < 2}
                  className="inline-flex items-center gap-2 rounded-md bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
                >
                  {busyAction === "save-participants" && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Save Participant List
                </button>
                <button
                  type="button"
                  onClick={() => setEditingImport(false)}
                  className="rounded-md border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-neutral-400" />
                  <input
                    type="text"
                    value={participantSearch}
                    onChange={(e) => {
                      setParticipantSearch(e.target.value);
                      setParticipantPage(1);
                    }}
                    placeholder="Search participants..."
                    className="w-full rounded-md border border-neutral-300 pl-8 pr-3 py-1.5 text-xs focus:border-neutral-900 focus:outline-none"
                  />
                </div>

                {event.status === "draft" ? (
                  <button
                    type="button"
                    onClick={() => setEditingImport(true)}
                    className="rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800"
                  >
                    Edit / Re-import Participants
                  </button>
                ) : (
                  <span className="text-xs text-neutral-500">
                    Participant list is locked while the event is {event.status}.
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-neutral-200">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-600">
                    <tr>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Identifier</th>
                      <th className="px-4 py-2.5">Draw Status</th>
                      <th className="px-4 py-2.5 text-right">Access Code</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 bg-white">
                    {pagedParticipants.map((p) => (
                      <tr key={p.participantId}>
                        <td className="px-4 py-2.5 font-medium text-neutral-900">
                          {p.name}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-neutral-600">
                          {p.identifier || "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          {p.hasDrawn ? (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                              Completed
                            </span>
                          ) : (
                            <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-neutral-600">
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {event.status === "active" && p.hasDrawn && (
                              <button
                                type="button"
                                onClick={() => handleGenerateRecoveryLink(p)}
                                disabled={busyAction !== ""}
                                className="inline-flex items-center gap-1 rounded border border-neutral-900 bg-neutral-950 px-2.5 py-1 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Recovery link
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRegenerateCode(p)}
                              disabled={busyAction !== ""}
                              className="inline-flex items-center gap-1 rounded border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                            >
                              <KeyRound className="h-3 w-3" />
                              Regenerate code
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {pagedParticipants.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-8 text-center text-xs text-neutral-500"
                        >
                          No participants match your filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {participantTotalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-neutral-600">
                  <span>
                    Page {safeParticipantPage} of {participantTotalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={safeParticipantPage <= 1}
                      onClick={() =>
                        setParticipantPage((p) => Math.max(1, p - 1))
                      }
                      className="rounded border border-neutral-300 px-2.5 py-1 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safeParticipantPage >= participantTotalPages}
                      onClick={() =>
                        setParticipantPage((p) =>
                          Math.min(participantTotalPages, p + 1)
                        )
                      }
                      className="rounded border border-neutral-300 px-2.5 py-1 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RESULTS */}
      {tab === "results" && (
        <div className="space-y-4">
          {event.status === "draft" ? (
            <div className="rounded-lg border border-neutral-200 px-6 py-12 text-center text-sm text-neutral-500">
              Publish this event to generate assignments and monitor draw
              results.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-neutral-400" />
                  <input
                    type="text"
                    value={resultSearch}
                    onChange={(e) => {
                      setResultSearch(e.target.value);
                      setResultPage(1);
                    }}
                    placeholder="Filter by participant..."
                    className="w-full rounded-md border border-neutral-300 pl-8 pr-3 py-1.5 text-xs focus:border-neutral-900 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={fetchResults}
                    disabled={resultsLoading}
                    className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        resultsLoading ? "animate-spin" : ""
                      }`}
                    />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={handleExportResults}
                    disabled={results.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Results CSV
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-neutral-200">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-600">
                    <tr>
                      <th className="px-4 py-2.5">Participant</th>
                      <th className="px-4 py-2.5">Assigned Name</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Completed At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 bg-white">
                    {resultsLoading && results.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-10 text-center text-xs text-neutral-500"
                        >
                          Loading results...
                        </td>
                      </tr>
                    ) : (
                      pagedResults.map((row) => (
                        <tr key={row.assignmentId}>
                          <td className="px-4 py-2.5">
                            <span className="font-medium text-neutral-900">
                              {row.giverName}
                            </span>
                            {row.giverIdentifier && (
                              <span className="ml-2 font-mono text-xs text-neutral-500">
                                ({row.giverIdentifier})
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            {row.status === "completed" && row.recipientName ? (
                              <span className="font-medium text-neutral-950">
                                {row.recipientName}
                                {row.recipientIdentifier ? (
                                  <span className="ml-2 font-mono text-xs text-neutral-500">
                                    ({row.recipientIdentifier})
                                  </span>
                                ) : null}
                              </span>
                            ) : (
                              <span className="text-xs italic text-neutral-400">
                                Hidden until drawn
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs">
                            {row.status === "completed" ? (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-800">
                                Completed
                              </span>
                            ) : (
                              <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-neutral-600">
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-neutral-500">
                            {row.drawnAt
                              ? new Date(row.drawnAt).toLocaleString()
                              : "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {resultTotalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-neutral-600">
                  <span>
                    Page {safeResultPage} of {resultTotalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={safeResultPage <= 1}
                      onClick={() => setResultPage((p) => Math.max(1, p - 1))}
                      className="rounded border border-neutral-300 px-2.5 py-1 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safeResultPage >= resultTotalPages}
                      onClick={() =>
                        setResultPage((p) => Math.min(resultTotalPages, p + 1))
                      }
                      className="rounded border border-neutral-300 px-2.5 py-1 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: APPEARANCE */}
      {tab === "appearance" && (
        <AppearanceEditor
          eventId={event.eventId}
          eventName={event.eventName}
          eventSlug={event.eventSlug}
          verificationEnabled={event.verificationEnabled}
          initialPreset={appearance.themePreset || "minimal"}
          initialTheme={appearance.themeConfig || DEFAULT_THEME_CONFIG}
          initialText={appearance.textConfig || DEFAULT_TEXT_CONFIG}
          saveLabel="Publish appearance updates"
          onSaved={(next) =>
            setAppearance((prev) => ({
              ...prev,
              ...next,
            }))
          }
        />
      )}

      {/* Confirmation Modal */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-neutral-200 bg-white p-6 space-y-4 shadow-lg">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-neutral-950">
                  {confirmModal === "reset"
                    ? "Reset event assignments?"
                    : confirmModal === "delete"
                      ? "Delete this event permanently?"
                      : "Disable private access codes?"}
                </h3>
                <p className="text-xs leading-relaxed text-neutral-600">
                  {confirmModal === "reset"
                    ? "This will permanently invalidate all generated assignments and clear every completed draw record, returning the event to Draft state."
                    : confirmModal === "delete"
                      ? "This will permanently delete the event, participants, appearance settings, and all draw assignments from Google Sheets."
                      : "Disabling access codes allows anyone with the event link to pick a pending name without verification, and disables result recovery after refresh. Only do this for trusted groups."}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                disabled={busyAction !== ""}
                className="rounded-md border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>

              {confirmModal === "reset" && (
                <button
                  type="button"
                  onClick={handleResetEvent}
                  disabled={busyAction !== ""}
                  className="rounded-md bg-amber-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700"
                >
                  {busyAction === "reset" ? "Resetting..." : "Confirm Reset"}
                </button>
              )}

              {confirmModal === "delete" && (
                <button
                  type="button"
                  onClick={handleDeleteEvent}
                  disabled={busyAction !== ""}
                  className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700"
                >
                  {busyAction === "delete" ? "Deleting..." : "Delete Forever"}
                </button>
              )}

              {confirmModal === "disable-verification" && (
                <button
                  type="button"
                  onClick={() => handleVerificationToggle(false)}
                  disabled={busyAction !== ""}
                  className="rounded-md bg-neutral-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-neutral-800"
                >
                  {busyAction === "verification"
                    ? "Updating..."
                    : "I understand, disable"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
