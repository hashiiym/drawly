import { NextResponse } from "next/server";
import { getOrganizerSession } from "@/lib/session";

export async function GET() {
  const session = await getOrganizerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, organizer: null });
  }
  return NextResponse.json({
    authenticated: true,
    organizer: {
      organizerId: session.organizerId,
      email: session.email,
      displayName: session.displayName,
    },
  });
}
