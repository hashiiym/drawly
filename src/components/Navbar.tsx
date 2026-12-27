"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

interface NavbarProps {
  organizer?: {
    displayName: string;
    email: string;
  } | null;
}

export function DrawlyWordmark() {
  return <BrandLogo variant="lockup" surface="light" width={116} />;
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
    <header className="border-b border-[#E4E2DD] bg-white/90 backdrop-blur-sm">
      <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-4 px-6 sm:px-12">
        <Link
          href="/"
          aria-label="Drawly home"
          className="py-1.5 pr-2 hover:opacity-80 transition-opacity duration-150"
        >
          <BrandLogo variant="lockup" surface="light" width={116} />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-2.5 sm:gap-3.5"
        >
          {organizer ? (
            <>
              <Link
                href="/dashboard"
                className="rounded-[10px] px-2.5 py-2 text-sm font-medium text-[#696965] hover:text-[#151515] transition-colors duration-150"
              >
                Dashboard
              </Link>
              <Link
                href="/create"
                className="rounded-[10px] bg-[#151515] px-4 py-2 text-sm font-medium text-white hover:bg-[#2a2a2a] transition-colors duration-150"
              >
                Create Event
              </Link>
              <span className="hidden text-xs font-medium text-[#696965] md:inline">
                {organizer.displayName}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E4E2DD] bg-white px-3 py-2 text-xs font-medium text-[#151515] hover:bg-[#FAF9F6] transition-colors duration-150 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <a
              href="/api/auth/google?next=/dashboard"
              className="rounded-[10px] border border-[#E4E2DD] bg-white px-4 py-2 text-sm font-medium text-[#151515] hover:border-[#151515]/40 hover:bg-[#FAF9F6] transition-colors duration-150"
            >
              Organizer sign-in
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}
