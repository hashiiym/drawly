import { NextResponse } from "next/server";
import { BackendError } from "@/lib/apps-script";
import { getOrganizerSession } from "@/lib/session";
import type { OrganizerSession } from "@/types/drawly";

export async function requireOrganizer(): Promise<
  | { session: OrganizerSession; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const session = await getOrganizerSession();
  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Authentication required. Please sign in with Google." },
        { status: 401 }
      ),
    };
  }
  return { session, errorResponse: null };
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof BackendError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  if (err instanceof Error) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  return NextResponse.json(
    { error: "An unexpected error occurred." },
    { status: 500 }
  );
}
