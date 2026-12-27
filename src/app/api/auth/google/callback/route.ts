import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appsScriptClient } from "@/lib/apps-script";
import {
  OAUTH_STATE_COOKIE_NAME,
  setOrganizerSessionCookie,
} from "@/lib/session";

function getAppUrl(req: NextRequest): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  }
  return req.nextUrl.origin;
}

export async function GET(req: NextRequest) {
  const appUrl = getAppUrl(req);
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE_NAME);

  const errorParam = req.nextUrl.searchParams.get("error");
  if (errorParam) {
    return NextResponse.redirect(
      `${appUrl}/?auth_error=${encodeURIComponent("Google sign-in was cancelled.")}`
    );
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");

  if (!code || !state || !stateCookie) {
    return NextResponse.redirect(
      `${appUrl}/?auth_error=${encodeURIComponent("Invalid OAuth state. Please try again.")}`
    );
  }

  let parsedCookie: {
    state: string;
    codeVerifier: string;
    nextPath: string;
  };
  try {
    parsedCookie = JSON.parse(stateCookie);
  } catch {
    return NextResponse.redirect(
      `${appUrl}/?auth_error=${encodeURIComponent("Corrupted OAuth state.")}`
    );
  }

  if (parsedCookie.state !== state) {
    return NextResponse.redirect(
      `${appUrl}/?auth_error=${encodeURIComponent("OAuth state mismatch.")}`
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      `${appUrl}/?auth_error=${encodeURIComponent("Google OAuth is not configured on the server.")}`
    );
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${appUrl}/api/auth/google/callback`,
        grant_type: "authorization_code",
        code_verifier: parsedCookie.codeVerifier,
      }),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      throw new Error("Failed to exchange authorization code.");
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
    };

    if (!tokenData.access_token) {
      throw new Error("Missing access token from Google.");
    }

    const userRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
        cache: "no-store",
      }
    );

    if (!userRes.ok) {
      throw new Error("Failed to fetch Google user profile.");
    }

    const profile = (await userRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.sub || !profile.email || !profile.email_verified) {
      throw new Error("A verified Google account email is required.");
    }

    const organizer = await appsScriptClient.upsertOrganizer({
      googleSubjectId: profile.sub,
      email: profile.email,
      displayName: profile.name || profile.email.split("@")[0],
    });

    await setOrganizerSessionCookie({
      organizerId: organizer.organizerId,
      googleSubjectId: organizer.googleSubjectId,
      email: organizer.email,
      displayName: organizer.displayName,
    });

    const nextPath =
      parsedCookie.nextPath &&
      parsedCookie.nextPath.startsWith("/") &&
      !parsedCookie.nextPath.startsWith("//")
        ? parsedCookie.nextPath
        : "/dashboard";

    return NextResponse.redirect(`${appUrl}${nextPath}`);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Authentication failed.";
    return NextResponse.redirect(
      `${appUrl}/?auth_error=${encodeURIComponent(message)}`
    );
  }
}
