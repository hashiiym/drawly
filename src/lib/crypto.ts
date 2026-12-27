import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "crypto";
import type {
  OneTimeRecoveryLinkPayload,
  OrganizerSession,
  ParticipantRecoverySession,
} from "../types/drawly";

const ACCESS_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const ACCESS_CODE_LENGTH = 6;

function getRequiredSecret(envKey: string): string {
  const val = process.env[envKey];
  if (!val || val.length < 16) {
    throw new Error(
      `Missing or insecure environment variable: ${envKey}. Must be at least 16 characters.`
    );
  }
  return val;
}

function deriveAesKey(secret: string): Buffer {
  return createHash("sha256").update(secret, "utf8").digest();
}

export function generateId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString("hex")}`;
}

export function generateNonce(): string {
  return randomBytes(16).toString("hex");
}

/**
 * Creates a non-guessable URL slug combining a clean event name prefix and 10 random chars.
 */
export function generateEventSlug(eventName: string): string {
  const base = eventName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

  const token = randomBytes(6).toString("base64url").toLowerCase().slice(0, 8);
  return base ? `${base}-${token}` : `draw-${token}`;
}

/**
 * Generates an unambiguous 6-character uppercase access code for a participant.
 */
export function generateAccessCode(): string {
  let code = "";
  for (let i = 0; i < ACCESS_CODE_LENGTH; i++) {
    code += ACCESS_CODE_ALPHABET[randomInt(0, ACCESS_CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * Normalizes a participant access code before hashing/comparing.
 */
export function normalizeAccessCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Computes a keyed HMAC-SHA256 hash of a participant's access code scoped to event & participant.
 */
export function hashAccessCode(
  eventId: string,
  participantId: string,
  code: string
): string {
  const secret = getRequiredSecret("ACCESS_CODE_HASH_SECRET");
  const normalized = normalizeAccessCode(code);
  return createHmac("sha256", secret)
    .update(`${eventId}:${participantId}:${normalized}`, "utf8")
    .digest("hex");
}

export function verifyAccessCodeHash(
  eventId: string,
  participantId: string,
  candidateCode: string,
  expectedHash: string
): boolean {
  if (!candidateCode || !expectedHash) return false;
  const candidateHash = hashAccessCode(eventId, participantId, candidateCode);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Encrypts and authenticates an organizer session payload into an opaque AES-256-GCM token.
 */
export function sealSessionToken(session: OrganizerSession): string {
  const key = deriveAesKey(getRequiredSecret("SESSION_SECRET"));
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(session), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function unsealSessionToken(token: string): OrganizerSession | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveAesKey(getRequiredSecret("SESSION_SECRET"));
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString("utf8")) as OrganizerSession;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    if (!parsed.organizerId || !parsed.googleSubjectId || !parsed.email) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getParticipantRecoveryCookieName(slug: string): string {
  const hash = createHash("sha256").update(slug, "utf8").digest("hex").slice(0, 12);
  return `drawly_rec_${hash}`;
}

/**
 * Encrypts and authenticates an event-scoped participant result recovery token.
 */
export function sealParticipantRecoveryToken(
  payload: ParticipantRecoverySession
): string {
  const key = deriveAesKey(
    `${getRequiredSecret("SESSION_SECRET")}:participant-recovery`
  );
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function unsealParticipantRecoveryToken(
  token: string,
  expectedSlug: string
): ParticipantRecoverySession | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveAesKey(
      `${getRequiredSecret("SESSION_SECRET")}:participant-recovery`
    );
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    const parsed = JSON.parse(
      decrypted.toString("utf8")
    ) as ParticipantRecoverySession;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    if (
      !parsed.eventId ||
      !parsed.eventSlug ||
      parsed.eventSlug !== expectedSlug ||
      !parsed.participantId ||
      !parsed.drawnAt
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function generateOneTimeRecoverySecret(): string {
  return randomBytes(18).toString("base64url");
}

export function hashOneTimeRecoverySecret(
  eventId: string,
  participantId: string,
  secretToken: string
): string {
  const secret = getRequiredSecret("ACCESS_CODE_HASH_SECRET");
  return createHmac("sha256", secret)
    .update(`REC1:${eventId}:${participantId}:${secretToken}`, "utf8")
    .digest("hex");
}

export function verifyOneTimeRecoverySecret(
  eventId: string,
  participantId: string,
  candidateSecret: string,
  expectedHash: string
): boolean {
  if (!candidateSecret || !expectedHash) return false;
  const candidateHash = hashOneTimeRecoverySecret(
    eventId,
    participantId,
    candidateSecret
  );
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function sealOneTimeRecoveryLinkToken(
  payload: OneTimeRecoveryLinkPayload
): string {
  const key = deriveAesKey(
    `${getRequiredSecret("SESSION_SECRET")}:one-time-recovery-link`
  );
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function unsealOneTimeRecoveryLinkToken(
  token: string,
  expectedSlug: string
): OneTimeRecoveryLinkPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveAesKey(
      `${getRequiredSecret("SESSION_SECRET")}:one-time-recovery-link`
    );
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const encrypted = Buffer.from(dataB64, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    const parsed = JSON.parse(
      decrypted.toString("utf8")
    ) as OneTimeRecoveryLinkPayload;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    if (
      !parsed.eventId ||
      !parsed.eventSlug ||
      parsed.eventSlug !== expectedSlug ||
      !parsed.participantId ||
      !parsed.ownerRef ||
      !parsed.oneTimeSecret
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Signs a server-to-server request payload destined for the Google Apps Script backend.
 */
export function signAppsScriptPayload(
  action: string,
  timestamp: string,
  nonce: string,
  dataJson: string
): string {
  const secret = getRequiredSecret("APPS_SCRIPT_HMAC_SECRET");
  const message = `${action}.${timestamp}.${nonce}.${dataJson}`;
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}
