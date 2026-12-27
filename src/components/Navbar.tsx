"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";

interface NavbarProps {
  organizer?: {
    displayName: string;
    email: string;
  } | null;
}

export function DrawlyWordmark() {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight text-neutral-950">
      <span
        aria-hidden="true"
        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-neutral-900 bg-neutral-950 text-xs font-bold text-white"
      >
        D
      </span>
      <span className="text-base">Drawly</span>
    </span>
  );
}

export function Navbar({ organizer }: NavbarProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="hover:opacity-80 transition-opacity">
          <DrawlyWordmark />
        </Link>

        <nav className="flex items-center gap-3 sm:gap-4">
          {organizer ? (
            <>
              <Link
                href="/dashboard"
                className="text-sm font-medium text-neutral-700 hover:text-neutral-950 transition-colors"
              >
                Dashboard
              </Link>
              <Link
                href="/create"
                className="rounded-md bg-neutral-950 px-3.5 py-2 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
              >
                Create Event
              </Link>
              <span className="hidden text-xs text-neutral-500 sm:inline">
                {organizer.displayName}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <a
              href="/api/auth/google?next=/dashboard"
              className="rounded-md border border-neutral-300 px-3.5 py-2 text-sm font-medium text-neutral-900 hover:bg-neutral-50 transition-colors"
            >
              Organizer sign-in
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}
