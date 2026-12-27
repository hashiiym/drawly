import {
  BORDER_RADIUS_MAP,
  DEFAULT_TEXT_CONFIG,
  DEFAULT_THEME_CONFIG,
  FONT_FAMILY_OPTIONS,
  MAX_PARTICIPANTS_PER_EVENT,
  MIN_PARTICIPANTS_PER_EVENT,
  THEME_PRESETS,
} from "./constants";
import type {
  BorderRadiusOption,
  FontFamilyOption,
  ParticipantInput,
  TextAlignment,
  TextConfig,
  ThemeConfig,
  ThemeMode,
  ThemePreset,
} from "../types/drawly";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_FONT_SET = new Set<FontFamilyOption>(
  FONT_FAMILY_OPTIONS.map((f) => f.value)
);
const VALID_RADIUS_SET = new Set<BorderRadiusOption>(
  Object.keys(BORDER_RADIUS_MAP) as BorderRadiusOption[]
);
const VALID_PRESET_SET = new Set<ThemePreset>([
  "minimal",
  "dark",
  "modern",
  "elegant",
  "festive",
  "custom",
]);

/**
 * Normalizes Unicode (NFC), trims ends, and collapses internal whitespace runs.
 */
export function normalizeText(value: unknown, maxLength = 200): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Escapes spreadsheet formula injection characters for CSV exports and cell safety.
 */
export function sanitizeCsvCell(value: string): string {
  const str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Validates that a URL is strictly HTTPS (or empty) and safe to render as an image.
 */
export function validateHttpsImageUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length > 500) {
    throw new Error("Logo URL must be 500 characters or fewer.");
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Logo URL must be a valid HTTPS URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Logo URL must use the HTTPS protocol.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Logo URL must not contain credentials.");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local")
  ) {
    throw new Error("Logo URL must point to a public HTTPS host.");
  }
  return parsed.toString();
}

export function validateHexColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!HEX_COLOR_RE.test(trimmed)) {
    throw new Error(`Invalid hex color value: ${trimmed}`);
  }
  return trimmed.toUpperCase();
}

export function validateThemePreset(preset: unknown): ThemePreset {
  if (typeof preset === "string" && VALID_PRESET_SET.has(preset as ThemePreset)) {
    return preset as ThemePreset;
  }
  return "minimal";
}

export function validateThemeConfig(raw: unknown): ThemeConfig {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;

  const appearance: ThemeMode =
    input.appearance === "dark" ? "dark" : "light";
  const textAlign: TextAlignment =
    input.textAlign === "center" ? "center" : "left";

  const borderRadius: BorderRadiusOption = VALID_RADIUS_SET.has(
    input.borderRadius as BorderRadiusOption
  )
    ? (input.borderRadius as BorderRadiusOption)
    : DEFAULT_THEME_CONFIG.borderRadius;

  const fontFamily: FontFamilyOption = VALID_FONT_SET.has(
    input.fontFamily as FontFamilyOption
  )
    ? (input.fontFamily as FontFamilyOption)
    : DEFAULT_THEME_CONFIG.fontFamily;

  const logoUrl = validateHttpsImageUrl(input.logoUrl ?? "");

  return {
    backgroundColor: validateHexColor(
      input.backgroundColor,
      DEFAULT_THEME_CONFIG.backgroundColor
    ),
    primaryColor: validateHexColor(
      input.primaryColor,
      DEFAULT_THEME_CONFIG.primaryColor
    ),
    textColor: validateHexColor(
      input.textColor,
      DEFAULT_THEME_CONFIG.textColor
    ),
    accentColor: validateHexColor(
      input.accentColor,
      DEFAULT_THEME_CONFIG.accentColor
    ),
    buttonColor: validateHexColor(
      input.buttonColor,
      DEFAULT_THEME_CONFIG.buttonColor
    ),
    buttonTextColor: validateHexColor(
      input.buttonTextColor,
      DEFAULT_THEME_CONFIG.buttonTextColor
    ),
    borderRadius,
    fontFamily,
    appearance,
    textAlign,
    logoUrl,
    showDrawlyPromotion: input.showDrawlyPromotion !== false,
  };
}

export function validateTextConfig(
  raw: unknown,
  fallbackEventTitle?: string
): TextConfig {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;

  const eventTitle =
    normalizeText(input.eventTitle, 100) ||
    normalizeText(fallbackEventTitle, 100) ||
    DEFAULT_TEXT_CONFIG.eventTitle;

  return {
    eventTitle,
    heading:
      normalizeText(input.heading, 140) || DEFAULT_TEXT_CONFIG.heading,
    description: normalizeText(input.description, 400),
    searchPlaceholder:
      normalizeText(input.searchPlaceholder, 80) ||
      DEFAULT_TEXT_CONFIG.searchPlaceholder,
    drawButtonText:
      normalizeText(input.drawButtonText, 40) ||
      DEFAULT_TEXT_CONFIG.drawButtonText,
    resultHeading:
      normalizeText(input.resultHeading, 100) ||
      DEFAULT_TEXT_CONFIG.resultHeading,
    doneButtonText:
      normalizeText(input.doneButtonText, 40) ||
      DEFAULT_TEXT_CONFIG.doneButtonText,
    footerText: normalizeText(input.footerText, 160),
  };
}

export function validateEventDetails(raw: unknown): {
  eventName: string;
  description: string;
  eventDate: string;
  verificationEnabled: boolean;
} {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const eventName = normalizeText(input.eventName, 100);
  if (eventName.length < 2) {
    throw new Error("Event name must be at least 2 characters.");
  }

  const description = normalizeText(input.description, 500);
  const rawDate = normalizeText(input.eventDate, 32);
  let eventDate = "";
  if (rawDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      throw new Error("Event date must be in YYYY-MM-DD format.");
    }
    eventDate = rawDate;
  }

  const verificationEnabled =
    typeof input.verificationEnabled === "boolean"
      ? input.verificationEnabled
      : true;

  return { eventName, description, eventDate, verificationEnabled };
}

export function validateParticipantsList(
  rawList: unknown
): ParticipantInput[] {
  if (!Array.isArray(rawList)) {
    throw new Error("Participants must be an array.");
  }
  if (rawList.length < MIN_PARTICIPANTS_PER_EVENT) {
    throw new Error(
      `At least ${MIN_PARTICIPANTS_PER_EVENT} participants are required.`
    );
  }
  if (rawList.length > MAX_PARTICIPANTS_PER_EVENT) {
    throw new Error(
      `Maximum ${MAX_PARTICIPANTS_PER_EVENT} participants allowed per event.`
    );
  }

  const seenExact = new Set<string>();
  const cleaned: ParticipantInput[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as Record<string, unknown>;
    const name = normalizeText(item?.name, 120);
    if (!name) {
      throw new Error(`Participant at row ${i + 1} has an empty name.`);
    }
    if (/^[=+\-@\t\r]/.test(name)) {
      throw new Error(
        `Participant name "${name}" cannot begin with a formula character (=, +, -, @).`
      );
    }

    const identifier = normalizeText(item?.identifier ?? "", 64);
    if (/^[=+\-@\t\r]/.test(identifier)) {
      throw new Error(
        `Identifier "${identifier}" cannot begin with a formula character (=, +, -, @).`
      );
    }

    const key = `${name.toLocaleLowerCase()}::${identifier.toLocaleLowerCase()}`;
    if (seenExact.has(key)) {
      throw new Error(
        identifier
          ? `Duplicate participant found: "${name}" (${identifier}).`
          : `Duplicate participant found: "${name}". Add a unique identifier to distinguish identical names.`
      );
    }
    seenExact.add(key);

    const participantId = normalizeText(item?.participantId ?? "", 64);
    const accessCode = normalizeText(item?.accessCode ?? "", 32);

    cleaned.push({
      ...(participantId ? { participantId } : {}),
      name,
      identifier,
      ...(accessCode ? { accessCode } : {}),
    });
  }

  return cleaned;
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors (1 to 21).
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string): number => {
    const clean = HEX_COLOR_RE.test(hex) ? hex.slice(1) : "000000";
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const toLinear = (c: number) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  };
  const l1 = lum(hexA);
  const l2 = lum(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Ensures readable contrast even if an organizer enters low-contrast custom colors.
 */
export function getReadableForeground(
  bgHex: string,
  preferredHex: string
): string {
  if (getContrastRatio(bgHex, preferredHex) >= 4.5) {
    return preferredHex;
  }
  const whiteContrast = getContrastRatio(bgHex, "#FFFFFF");
  const blackContrast = getContrastRatio(bgHex, "#111111");
  return whiteContrast >= blackContrast ? "#FFFFFF" : "#111111";
}

export function resolvePresetTheme(preset: ThemePreset): ThemeConfig {
  if (preset !== "custom" && preset in THEME_PRESETS) {
    return { ...THEME_PRESETS[preset].theme };
  }
  return { ...DEFAULT_THEME_CONFIG };
}
