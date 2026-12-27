"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import type { DrawEvent } from "@/types/drawly";

interface DashboardClientProps {
  initialEvents: DrawEvent[];
  initialError?: string;
}

const PAGE_SIZE = 10;

const STATUS_STYLES: Record<string, string> = {
  draft: "border-neutral-300 bg-neutral-100 text-neutral-700",
  active: "border-emerald-200 bg-emerald-50 text-emerald-800",
  closed: "border-neutral-300 bg-neutral-900 text-white",
};

export function DashboardClient({
  initialEvents,
  initialError = "",
}: DashboardClientProps) {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(initialEvents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const items = initialEvents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.045em] text-[#151515] sm:text-3xl">
            Your Events
          </h1>
          <p className="text-sm text-[#696965]">
            Manage your draw events, monitor participation, and export results.
          </p>
        </div>

        <Link
          href="/create"
          className="inline-flex items-center gap-2 rounded-[10px] bg-[#151515] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2a2a2a] transition-colors duration-150"
        >
          <Plus className="h-4 w-4" />
          Create Event
        </Link>
      </div>

      {initialError && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {initialError}
        </div>
      )}

      {initialEvents.length === 0 && !initialError ? (
        <div className="rounded-2xl border border-[#E4E2DD] bg-white px-6 py-14 text-center space-y-3">
          <p className="text-sm font-medium text-[#151515]">
            You haven&apos;t created any draw events yet.
          </p>
          <p className="text-xs text-[#696965]">
            Create an event, upload your CSV list, and share the draw link.
          </p>
          <div className="pt-2">
            <Link
              href="/create"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#151515] px-4 py-2 text-xs font-medium text-white hover:bg-[#2a2a2a] transition-colors duration-150"
            >
              Create your first draw
            </Link>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E4E2DD] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E4E2DD] bg-[#FAF9F6] text-xs font-medium text-[#696965]">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Participants</th>
                <th className="px-4 py-3">Completed Draws</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {items.map((ev) => (
                <tr key={ev.eventId} className="hover:bg-neutral-50/60">
                  <td className="px-4 py-3.5">
                    <Link
                      href={`/dashboard/events/${ev.eventId}`}
                      className="font-medium text-neutral-950 hover:underline"
                    >
                      {ev.eventName}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                        STATUS_STYLES[ev.status] || STATUS_STYLES.draft
                      }`}
                    >
                      {ev.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-neutral-700">
                    {ev.participantCount}
                  </td>
                  <td className="px-4 py-3.5 text-neutral-700">
                    {ev.completedDrawCount} / {ev.participantCount}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-neutral-500">
                    {ev.createdAt
                      ? new Date(ev.createdAt).toLocaleDateString()
                      : "—"}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Link
                      href={`/dashboard/events/${ev.eventId}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-neutral-900 hover:underline"
                    >
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-neutral-600">
          <span>
            Page {safePage} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-neutral-300 px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded border border-neutral-300 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
