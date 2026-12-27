import { cookies } from "next/headers";
import { sealSessionToken, unsealSessionToken } from "@/lib/crypto";
import type { OrganizerSession } from "@/types/drawly";

export const SESSION_COOKIE_NAME = "drawly_session";
export const OAUTH_STATE_COOKIE_NAME = "drawly_oauth_state";

const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export async function getOrganizerSession(): Promise<OrganizerSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return unsealSessionToken(token);
}

export async function setOrganizerSessionCookie(
  session: Omit<OrganizerSession, "exp">
): Promise<OrganizerSession> {
  const fullSession: OrganizerSession = {
    ...session,
    exp: Date.now() + SESSION_DURATION_MS,
  };
  const sealed = sealSessionToken(fullSession);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_DURATION_MS / 1000),
  });
  return fullSession;
}

export async function clearOrganizerSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}
