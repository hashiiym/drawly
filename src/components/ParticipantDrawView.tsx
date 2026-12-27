"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Lock, Search, X } from "lucide-react";
import { BORDER_RADIUS_MAP, FONT_FAMILY_OPTIONS } from "@/lib/constants";
import { getReadableForeground } from "@/lib/validation";
import { BrandLogo } from "@/components/BrandLogo";
import type {
  EventStatus,
  PublicParticipantMatch,
  TextConfig,
  ThemeConfig,
} from "@/types/drawly";

interface ParticipantDrawViewProps {
  eventSlug: string;
  status: EventStatus;
  verificationEnabled: boolean;
  themeConfig: ThemeConfig;
  textConfig: TextConfig;
  recognizedParticipant?: {
    participantId: string;
    name: string;
    identifier: string;
  } | null;
  recoveryLinkInfo?: {
    status: "valid" | "used_or_expired";
    token?: string;
    participant?: {
      participantId: string;
      name: string;
      identifier: string;
    };
  } | null;
  isPreview?: boolean;
  previewScreen?: "draw" | "result";
  previewSampleName?: string;
}

export function ParticipantDrawView({
  eventSlug,
  status,
  verificationEnabled,
  themeConfig,
  textConfig,
  recognizedParticipant = null,
  recoveryLinkInfo = null,
  isPreview = false,
  previewScreen = "draw",
  previewSampleName = "Fathima",
}: ParticipantDrawViewProps) {
  const initialPreselected =
    !isPreview && status === "active"
      ? recognizedParticipant ??
        (recoveryLinkInfo?.status === "valid"
          ? recoveryLinkInfo.participant ?? null
          : null)
      : null;

  const [recognized, setRecognized] = useState(recognizedParticipant);
  const [activeRecoveryLink, setActiveRecoveryLink] = useState(
    !isPreview && status === "active" && recoveryLinkInfo?.status === "valid"
      ? recoveryLinkInfo
      : null
  );
  const [recoveryLinkNotice, setRecoveryLinkNotice] = useState(
    !isPreview &&
      status === "active" &&
      recoveryLinkInfo?.status === "used_or_expired"
      ? "This one-time recovery link has already been used or expired. Ask the organizer for a new recovery link if you still need your result."
      : ""
  );
  const [query, setQuery] = useState(() =>
    initialPreselected ? initialPreselected.name : ""
  );
  const [matches, setMatches] = useState<PublicParticipantMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<PublicParticipantMatch | null>(() =>
    initialPreselected
      ? {
          participantId: initialPreselected.participantId,
          name: initialPreselected.name,
          identifier: initialPreselected.identifier,
          hasDrawn: true,
        }
      : null
  );
  const [accessCode, setAccessCode] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    recipientName: string;
    recipientIdentifier: string;
    alreadyDrawn: boolean;
  } | null>(null);

  const drawRequestIdRef = useRef<string>("");

  const fontCss = useMemo(() => {
    return (
      FONT_FAMILY_OPTIONS.find((f) => f.value === themeConfig.fontFamily)
        ?.cssValue || FONT_FAMILY_OPTIONS[0].cssValue
    );
  }, [themeConfig.fontFamily]);

  const borderRadius = BORDER_RADIUS_MAP[themeConfig.borderRadius] || "8px";

  const safeTextColor = getReadableForeground(
    themeConfig.backgroundColor,
    themeConfig.textColor
  );
  const safeButtonTextColor = getReadableForeground(
    themeConfig.buttonColor,
    themeConfig.buttonTextColor
  );
  const isDarkSurface =
    themeConfig.appearance === "dark" ||
    getReadableForeground(themeConfig.backgroundColor, "#151515") === "#FFFFFF";
  const showPromotion = themeConfig.showDrawlyPromotion !== false;
  const subtleBorder = isDarkSurface
    ? "rgba(255,255,255,0.16)"
    : "rgba(17,17,17,0.14)";
  const mutedText = isDarkSurface
    ? "rgba(255,255,255,0.68)"
    : "rgba(17,17,17,0.62)";
  const inputBg = isDarkSurface
    ? "rgba(255,255,255,0.06)"
    : "rgba(255,255,255,0.92)";

  useEffect(() => {
    if (isPreview || status !== "active") return;

    const trimmed = query.trim();
    if (!trimmed || (selected && trimmed === selected.name)) {
      setMatches([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError("");
      try {
        const res = await fetch(
          `/api/public/events/${encodeURIComponent(eventSlug)}/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        const data = (await res.json()) as {
          participants?: PublicParticipantMatch[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Unable to search participants.");
        }
        setMatches(data.participants ?? []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(
            err instanceof Error ? err.message : "Failed to search names."
          );
        }
      } finally {
        setSearching(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, eventSlug, isPreview, status, selected]);

  function handleSelectParticipant(p: PublicParticipantMatch) {
    setSelected(p);
    setQuery(p.name);
    setMatches([]);
    setError("");
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      drawRequestIdRef.current = crypto.randomUUID();
    } else if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      drawRequestIdRef.current = Array.from(bytes, (b) =>
        b.toString(16).padStart(2, "0")
      ).join("");
    } else {
      drawRequestIdRef.current = `${Date.now()}-${performance.now()}`;
    }
  }

  function handleClearSelection() {
    setSelected(null);
    setQuery("");
    setMatches([]);
    setAccessCode("");
    setError("");
    setRecoveryLinkNotice("");
  }

  const isRecognizedSelection =
    !isPreview &&
    Boolean(
      recognized && selected && selected.participantId === recognized.participantId
    );

  const isLinkRecoverySelection =
    !isPreview &&
    Boolean(
      activeRecoveryLink?.token &&
        activeRecoveryLink.participant &&
        selected &&
        selected.participantId === activeRecoveryLink.participant.participantId
    );

  const isViewResultAction =
    isRecognizedSelection ||
    isLinkRecoverySelection ||
    (!isPreview && verificationEnabled && Boolean(selected?.hasDrawn));

  async function handleDraw(e: React.FormEvent) {
    e.preventDefault();
    if (isPreview) return;

    if (!selected) {
      setError("Please search and select your registered name.");
      return;
    }

    if (isLinkRecoverySelection && activeRecoveryLink?.token) {
      setDrawing(true);
      setError("");
      setRecoveryLinkNotice("");
      try {
        const res = await fetch(
          `/api/public/events/${encodeURIComponent(eventSlug)}/recover`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              recoveryToken: activeRecoveryLink.token,
              drawRequestId: drawRequestIdRef.current,
            }),
          }
        );
        const data = (await res.json()) as {
          recipientName?: string;
          recipientIdentifier?: string;
          alreadyDrawn?: boolean;
          code?: string;
          error?: string;
        };
        if (!res.ok || !data.recipientName) {
          if (
            data.code === "RECOVERY_LINK_USED" ||
            data.code === "RECOVERY_LINK_INVALID"
          ) {
            setActiveRecoveryLink(null);
          }
          throw new Error(
            data.error || "Unable to recover your assigned name."
          );
        }

        setActiveRecoveryLink(null);
        setRecognized({
          participantId: selected.participantId,
          name: selected.name,
          identifier: selected.identifier,
        });
        setResult({
          recipientName: data.recipientName,
          recipientIdentifier: data.recipientIdentifier || "",
          alreadyDrawn: Boolean(data.alreadyDrawn),
        });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not recover your draw result."
        );
      } finally {
        setDrawing(false);
      }
      return;
    }

    if (!isRecognizedSelection && verificationEnabled && !accessCode.trim()) {
      setError("Please enter your private access code.");
      return;
    }

    setDrawing(true);
    setError("");
    setRecoveryLinkNotice("");
    try {
      const res = await fetch(
        `/api/public/events/${encodeURIComponent(eventSlug)}/draw`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            participantId: selected.participantId,
            participantName: selected.name,
            accessCode: isRecognizedSelection ? "" : accessCode.trim(),
            drawRequestId: drawRequestIdRef.current,
            useRecoveryToken: isRecognizedSelection,
          }),
        }
      );
      const data = (await res.json()) as {
        recipientName?: string;
        recipientIdentifier?: string;
        alreadyDrawn?: boolean;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.recipientName) {
        if (data.code === "RECOVERY_TOKEN_INVALID") {
          setRecognized(null);
        }
        throw new Error(data.error || "Unable to complete draw.");
      }

      setRecognized({
        participantId: selected.participantId,
        name: selected.name,
        identifier: selected.identifier,
      });
      setResult({
        recipientName: data.recipientName,
        recipientIdentifier: data.recipientIdentifier || "",
        alreadyDrawn: Boolean(data.alreadyDrawn),
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not complete your draw."
      );
    } finally {
      setDrawing(false);
    }
  }

  function handleDone() {
    if (isPreview) return;
    setResult(null);
    setSelected(null);
    setQuery("");
    setMatches([]);
    setAccessCode("");
    setError("");
  }

  const showResultScreen =
    (isPreview && previewScreen === "result") || (!isPreview && result !== null);

  const displayAssignedName = isPreview
    ? previewSampleName
    : result?.recipientName || "";
  const displayAssignedIdentifier = isPreview
    ? ""
    : result?.recipientIdentifier || "";

  const alignClass =
    themeConfig.textAlign === "center" ? "text-center items-center" : "text-left items-start";

  return (
    <div
      style={{
        backgroundColor: themeConfig.backgroundColor,
        color: safeTextColor,
        fontFamily: fontCss,
      }}
      className="min-h-full w-full flex flex-col justify-between px-5 py-10 sm:px-8 sm:py-14 transition-colors duration-200"
    >
      <div className="mx-auto w-full max-w-md flex-1 flex flex-col justify-center">
        <div className={`flex flex-col ${alignClass} mb-8 space-y-2`}>
          {themeConfig.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={themeConfig.logoUrl}
              alt={textConfig.eventTitle}
              referrerPolicy="no-referrer"
              className="h-12 w-auto object-contain mb-2"
              style={{ borderRadius }}
            />
          )}
          <p
            className="text-xs font-semibold uppercase tracking-[0.16em]"
            style={{ color: themeConfig.accentColor || mutedText }}
          >
            {textConfig.eventTitle}
          </p>

          {!showResultScreen && (
            <>
              <h1
                className="text-2xl sm:text-3xl font-bold tracking-tight"
                style={{ color: themeConfig.primaryColor || safeTextColor }}
              >
                {textConfig.heading}
              </h1>
              {textConfig.description && (
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: mutedText }}
                >
                  {textConfig.description}
                </p>
              )}
            </>
          )}
        </div>

        {!isPreview && status === "draft" && (
          <div
            className="p-5 border text-sm"
            style={{
              borderColor: subtleBorder,
              borderRadius,
              color: mutedText,
            }}
          >
            This draw event has not been published yet. Please check back once
            the organizer opens it.
          </div>
        )}

        {!isPreview && status === "closed" && !showResultScreen && (
          <div
            className="p-5 border text-sm"
            style={{
              borderColor: subtleBorder,
              borderRadius,
              color: mutedText,
            }}
          >
            This draw event is now closed and no longer accepting new draws.
          </div>
        )}

        {showResultScreen ? (
          <div
            aria-live="polite"
            className={`animate-drawly-reveal flex flex-col ${alignClass} space-y-6 py-4`}
          >
            <div className="space-y-2 w-full">
              <p className="text-sm font-medium" style={{ color: mutedText }}>
                {textConfig.resultHeading || "Your assigned name"}
              </p>
              <div
                className="p-6 border w-full"
                style={{
                  borderColor: subtleBorder,
                  borderRadius,
                  backgroundColor: inputBg,
                }}
              >
                <p
                  className="text-3xl sm:text-4xl font-bold tracking-tight break-words"
                  style={{ color: themeConfig.primaryColor || safeTextColor }}
                >
                  {displayAssignedName}
                </p>
                {displayAssignedIdentifier && (
                  <p
                    className="mt-1.5 text-sm font-mono"
                    style={{ color: mutedText }}
                  >
                    {displayAssignedIdentifier}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleDone}
              style={{
                backgroundColor: themeConfig.buttonColor,
                color: safeButtonTextColor,
                borderRadius,
              }}
              className="w-full px-5 py-3 text-sm font-medium transition-opacity hover:opacity-90 cursor-pointer"
            >
              {textConfig.doneButtonText || "Done"}
            </button>

            {showPromotion && (
              <aside
                aria-label="About Drawly"
                className={`w-full mt-4 pt-6 border-t flex flex-col ${alignClass}`}
                style={{ borderColor: subtleBorder }}
              >
                <div
                  className={`w-full border p-5 space-y-3 transition-colors duration-150 flex flex-col ${alignClass}`}
                  style={{
                    borderColor: subtleBorder,
                    borderRadius,
                    backgroundColor: inputBg,
                  }}
                >
                  <BrandLogo
                    variant="lockup"
                    surface={isDarkSurface ? "dark" : "light"}
                    width={112}
                  />

                  <div className="space-y-1.5">
                    <h2
                      className="text-sm font-semibold tracking-tight"
                      style={{ color: themeConfig.primaryColor || safeTextColor }}
                    >
                      Your event. Your people. Your draw.
                    </h2>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: mutedText }}
                    >
                      Host fair, random name draws for any occasion. Create an
                      event, share a link and let Drawly handle the rest.
                    </p>
                  </div>

                  <div
                    className={`w-full flex flex-wrap items-center gap-3 pt-1 ${
                      themeConfig.textAlign === "center"
                        ? "justify-center"
                        : "justify-between"
                    }`}
                  >
                    <a
                      href="/create"
                      onClick={(e) => {
                        if (isPreview) e.preventDefault();
                      }}
                      style={{
                        color: themeConfig.primaryColor || safeTextColor,
                        borderColor: subtleBorder,
                        borderRadius,
                      }}
                      className="group inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-all duration-150 hover:opacity-80"
                    >
                      <span>Create your own draw</span>
                      <span
                        aria-hidden="true"
                        className="inline-block transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      >
                        ↗
                      </span>
                    </a>

                    <span
                      className="text-[11px] font-medium tracking-wide"
                      style={{ color: mutedText }}
                    >
                      Simple. Random. Fair.
                    </span>
                  </div>
                </div>
              </aside>
            )}
          </div>
        ) : (
          (isPreview || status === "active") && (
            <form onSubmit={handleDraw} className="space-y-4 w-full">
              <div className="space-y-1.5">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4"
                    style={{ color: mutedText }}
                  />
                  <input
                    type="text"
                    aria-label={textConfig.searchPlaceholder || "Search your name"}
                    value={isPreview ? "Muhammed Hashim" : query}
                    readOnly={isPreview}
                    onChange={(e) => {
                      const val = e.target.value;
                      setQuery(val);
                      if (selected && val !== selected.name) {
                        setSelected(null);
                      }
                    }}
                    placeholder={textConfig.searchPlaceholder}
                    style={{
                      backgroundColor: inputBg,
                      color: safeTextColor,
                      borderColor: subtleBorder,
                      borderRadius,
                    }}
                    className="w-full border pl-10 pr-10 py-3 text-sm focus:outline-none"
                  />
                  {!isPreview && (query || selected) && (
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      aria-label="Clear search"
                      className="absolute right-3 top-3 p-0.5 opacity-60 hover:opacity-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {!isPreview && searching && (
                  <p
                    className="inline-flex items-center gap-1.5 text-xs pt-1"
                    style={{ color: mutedText }}
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Searching...
                  </p>
                )}

                {!isPreview && !selected && matches.length > 0 && (
                  <ul
                    className="border divide-y overflow-hidden"
                    style={{
                      borderColor: subtleBorder,
                      borderRadius,
                      backgroundColor: inputBg,
                    }}
                  >
                    {matches.map((m) => (
                      <li
                        key={m.participantId}
                        style={{ borderColor: subtleBorder }}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectParticipant(m)}
                          className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-sm hover:opacity-80 transition-opacity cursor-pointer"
                        >
                          <span className="font-medium">
                            {m.name}
                            {m.identifier ? (
                              <span
                                className="ml-2 text-xs font-mono"
                                style={{ color: mutedText }}
                              >
                                ({m.identifier})
                              </span>
                            ) : null}
                          </span>
                          {m.hasDrawn && (
                            <span
                              className="text-xs"
                              style={{ color: mutedText }}
                            >
                              Drawn
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {!isPreview &&
                  !selected &&
                  !searching &&
                  query.trim().length > 0 &&
                  matches.length === 0 && (
                    <p className="text-xs pt-1" style={{ color: mutedText }}>
                      No registered participant found matching &ldquo;
                      {query.trim()}&rdquo;.
                    </p>
                  )}

                {!isPreview && selected && (
                  <div className="space-y-1.5">
                    <div
                      className="flex items-center justify-between px-3 py-2 border text-xs"
                      style={{
                        borderColor: subtleBorder,
                        borderRadius,
                        color: mutedText,
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5" />
                        Selected:{" "}
                        <strong style={{ color: safeTextColor }}>
                          {selected.name}
                          {selected.identifier ? ` (${selected.identifier})` : ""}
                        </strong>
                      </span>
                    </div>

                    {selected.hasDrawn &&
                      !isRecognizedSelection &&
                      !isLinkRecoverySelection &&
                      !verificationEnabled && (
                        <p className="text-xs" style={{ color: mutedText }}>
                          You have already completed your draw. To view your
                          result again, open this link in the browser you
                          originally used, or ask the organizer for a one-time
                          recovery link.
                        </p>
                      )}
                  </div>
                )}
              </div>

              {verificationEnabled &&
                (isPreview ||
                  (selected &&
                    !isRecognizedSelection &&
                    !isLinkRecoverySelection)) && (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4"
                      style={{ color: mutedText }}
                    />
                    <input
                      type="text"
                      aria-label="Private access code"
                      value={isPreview ? "A7K9M2" : accessCode}
                      readOnly={isPreview}
                      onChange={(e) => setAccessCode(e.target.value)}
                      placeholder="Enter your private access code"
                      autoComplete="off"
                      style={{
                        backgroundColor: inputBg,
                        color: safeTextColor,
                        borderColor: subtleBorder,
                        borderRadius,
                      }}
                      className="w-full border pl-10 pr-4 py-3 text-sm font-mono uppercase tracking-wider focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {recoveryLinkNotice && !error && (
                <p role="alert" className="text-xs font-medium text-amber-600">
                  {recoveryLinkNotice}
                </p>
              )}

              {error && (
                <p role="alert" className="text-xs text-red-500 font-medium">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={drawing || (!isPreview && !selected)}
                style={{
                  backgroundColor: themeConfig.buttonColor,
                  color: safeButtonTextColor,
                  borderRadius,
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-45 cursor-pointer"
              >
                {drawing && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {isViewResultAction
                    ? "View My Result"
                    : textConfig.drawButtonText || "Draw Name"}
                </span>
              </button>
            </form>
          )
        )}
      </div>

      {textConfig.footerText && (
        <footer
          className={`mx-auto w-full max-w-md pt-8 text-xs ${
            themeConfig.textAlign === "center" ? "text-center" : "text-left"
          }`}
          style={{ color: mutedText }}
        >
          {textConfig.footerText}
        </footer>
      )}
    </div>
  );
}
