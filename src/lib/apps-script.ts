import { generateNonce, signAppsScriptPayload } from "@/lib/crypto";
import type {
  AssignmentResultRow,
  DrawEvent,
  EventAppearance,
  EventStatus,
  ParticipantRecord,
  PublicEventData,
  PublicParticipantMatch,
  TextConfig,
  ThemeConfig,
  ThemePreset,
} from "@/types/drawly";

export class BackendError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = "BACKEND_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface AppsScriptResponse<T> {
  ok: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    status?: number;
  };
}

interface PublicCacheEntry {
  data: PublicEventData;
  expiresAt: number;
}

const publicEventCache = new Map<string, PublicCacheEntry>();
const PUBLIC_CACHE_TTL_MS = 5_000;

export function invalidatePublicEventCache(slug?: string): void {
  if (slug) {
    publicEventCache.delete(slug);
  } else {
    publicEventCache.clear();
  }
}

function getAppsScriptUrl(): string {
  const url = process.env.APPS_SCRIPT_URL;
  if (!url) {
    throw new BackendError(
      "APPS_SCRIPT_URL is not configured on the server.",
      500,
      "MISSING_CONFIG"
    );
  }
  return url;
}

async function callAppsScript<T>(
  action: string,
  payload: Record<string, unknown>,
  retries = 1
): Promise<T> {
  const url = getAppsScriptUrl();
  const timestamp = String(Date.now());
  const nonce = generateNonce();
  const dataJson = JSON.stringify(payload);
  const signature = signAppsScriptPayload(action, timestamp, nonce, dataJson);

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action,
          timestamp,
          nonce,
          data: payload,
          signature,
        }),
        redirect: "follow",
        cache: "no-store",
      });

      if (response.status === 429) {
        throw new BackendError(
          "The spreadsheet backend is temporarily busy due to quota limits. Please retry in a few seconds.",
          503,
          "QUOTA_EXCEEDED"
        );
      }

      const rawText = await response.text();
      let parsed: AppsScriptResponse<T>;
      try {
        parsed = JSON.parse(rawText) as AppsScriptResponse<T>;
      } catch {
        throw new BackendError(
          "Unexpected response from Google Apps Script backend. Verify deployment permissions and Script Properties.",
          502,
          "INVALID_BACKEND_RESPONSE"
        );
      }

      if (!parsed.ok) {
        const code = parsed.error?.code || "BACKEND_ERROR";
        const status = parsed.error?.status || 400;
        const message =
          parsed.error?.message || "Apps Script backend rejected the request.";
        if (
          (code === "LOCK_TIMEOUT" || code === "QUOTA_EXCEEDED") &&
          attempt < retries
        ) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          continue;
        }
        throw new BackendError(message, status, code);
      }

      return parsed.data as T;
    } catch (err) {
      lastError = err;
      if (err instanceof BackendError && err.status < 500) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }
    }
  }

  if (lastError instanceof BackendError) {
    throw lastError;
  }
  throw new BackendError(
    "Unable to reach Google Apps Script backend. Please try again shortly.",
    502,
    "BACKEND_UNREACHABLE"
  );
}

export const appsScriptClient = {
  upsertOrganizer(input: {
    googleSubjectId: string;
    email: string;
    displayName: string;
  }) {
    return callAppsScript<{
      organizerId: string;
      googleSubjectId: string;
      email: string;
      displayName: string;
    }>("upsertOrganizer", input);
  },

  listOrganizerEvents(organizerId: string) {
    return callAppsScript<{ events: DrawEvent[] }>("listOrganizerEvents", {
      organizerId,
    });
  },

  createEvent(input: {
    eventId: string;
    organizerId: string;
    eventName: string;
    eventSlug: string;
    description: string;
    eventDate: string;
    verificationEnabled: boolean;
    appearanceId: string;
    themePreset: ThemePreset;
    themeConfig: ThemeConfig;
    textConfig: TextConfig;
  }) {
    return callAppsScript<{
      event: DrawEvent;
      appearance: EventAppearance;
    }>("createEvent", input);
  },

  getOrganizerEvent(organizerId: string, eventId: string) {
    return callAppsScript<{
      event: DrawEvent;
      appearance: EventAppearance;
      participants: ParticipantRecord[];
    }>("getOrganizerEvent", { organizerId, eventId });
  },

  updateEventDetails(input: {
    organizerId: string;
    eventId: string;
    eventName: string;
    description: string;
    eventDate: string;
    verificationEnabled: boolean;
  }) {
    return callAppsScript<{ event: DrawEvent }>("updateEventDetails", input).then(
      (res) => {
        invalidatePublicEventCache(res.event.eventSlug);
        return res;
      }
    );
  },

  replaceParticipants(input: {
    organizerId: string;
    eventId: string;
    participants: {
      participantId: string;
      name: string;
      identifier: string;
      accessCodeHash: string;
    }[];
  }) {
    return callAppsScript<{
      participants: ParticipantRecord[];
      participantCount: number;
    }>("replaceParticipants", input);
  },

  updateParticipant(input: {
    organizerId: string;
    eventId: string;
    participantId: string;
    name: string;
    identifier: string;
    accessCodeHash?: string;
  }) {
    return callAppsScript<{ participant: ParticipantRecord }>(
      "updateParticipant",
      input
    );
  },

  deleteParticipant(input: {
    organizerId: string;
    eventId: string;
    participantId: string;
  }) {
    return callAppsScript<{ participantCount: number }>(
      "deleteParticipant",
      input
    );
  },

  updateParticipantAccessCode(input: {
    organizerId: string;
    eventId: string;
    participantId: string;
    accessCodeHash: string;
  }) {
    return callAppsScript<{ updated: boolean }>(
      "updateParticipantAccessCode",
      input
    );
  },

  updateAppearance(input: {
    organizerId: string;
    eventId: string;
    themePreset: ThemePreset;
    themeConfig: ThemeConfig;
    textConfig: TextConfig;
  }) {
    return callAppsScript<{
      appearance: EventAppearance;
      eventSlug: string;
    }>("updateAppearance", input).then((res) => {
      invalidatePublicEventCache(res.eventSlug);
      return res;
    });
  },

  publishEvent(input: {
    organizerId: string;
    eventId: string;
    assignments: {
      assignmentId: string;
      giverId: string;
      recipientId: string;
    }[];
  }) {
    return callAppsScript<{ event: DrawEvent }>("publishEvent", input).then(
      (res) => {
        invalidatePublicEventCache(res.event.eventSlug);
        return res;
      }
    );
  },

  setEventStatus(input: {
    organizerId: string;
    eventId: string;
    status: Extract<EventStatus, "active" | "closed">;
  }) {
    return callAppsScript<{ event: DrawEvent }>("setEventStatus", input).then(
      (res) => {
        invalidatePublicEventCache(res.event.eventSlug);
        return res;
      }
    );
  },

  resetEvent(input: { organizerId: string; eventId: string }) {
    return callAppsScript<{ event: DrawEvent }>("resetEvent", input).then(
      (res) => {
        invalidatePublicEventCache(res.event.eventSlug);
        return res;
      }
    );
  },

  deleteEvent(input: { organizerId: string; eventId: string }) {
    return callAppsScript<{ deleted: boolean; eventSlug: string }>(
      "deleteEvent",
      input
    ).then((res) => {
      invalidatePublicEventCache(res.eventSlug);
      return res;
    });
  },

  getEventResults(organizerId: string, eventId: string) {
    return callAppsScript<{
      event: DrawEvent;
      results: AssignmentResultRow[];
    }>("getEventResults", { organizerId, eventId });
  },

  async getPublicEventBySlug(slug: string): Promise<PublicEventData> {
    const cached = publicEventCache.get(slug);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    const data = await callAppsScript<PublicEventData>("getPublicEventBySlug", {
      slug,
    });
    publicEventCache.set(slug, {
      data,
      expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
    });
    return data;
  },

  searchParticipants(input: { slug: string; query: string; limit: number }) {
    return callAppsScript<{
      eventId: string;
      participants: PublicParticipantMatch[];
    }>("searchParticipants", input);
  },

  getParticipantForDraw(input: { slug: string; participantId: string }) {
    return callAppsScript<{
      eventId: string;
      status: EventStatus;
      verificationEnabled: boolean;
      participantId: string;
      participantName?: string;
      participantIdentifier?: string;
      accessCodeHash: string;
      hasDrawn: boolean;
      assignmentId?: string;
      drawnAt?: string;
      lockedOut?: boolean;
      retryAfterSeconds?: number;
    }>("getParticipantForDraw", input);
  },

  async recordFailedDrawAttempt(input: {
    eventId: string;
    participantId: string;
  }): Promise<{ failedAttempts: number; lockedOut: boolean }> {
    try {
      return await callAppsScript<{
        failedAttempts: number;
        lockedOut: boolean;
      }>("recordFailedDrawAttempt", input, 0);
    } catch {
      return { failedAttempts: 0, lockedOut: false };
    }
  },

  async clearFailedDrawAttempts(input: {
    eventId: string;
    participantId: string;
  }): Promise<void> {
    try {
      await callAppsScript<{ cleared: boolean }>(
        "clearFailedDrawAttempts",
        input,
        0
      );
    } catch {
      // ignore non-critical cleanup failure
    }
  },

  completeDraw(input: {
    slug: string;
    participantId: string;
    drawRequestId: string;
    allowExistingRetrieval: boolean;
    expectedAssignmentId?: string;
    expectedDrawnAt?: string;
  }) {
    return callAppsScript<{
      assignmentId?: string;
      recipientName: string;
      recipientIdentifier: string;
      drawnAt: string;
      alreadyDrawn: boolean;
    }>("completeDraw", input);
  },
};
