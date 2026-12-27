"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

export function JoinDrawForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");

  function extractSlug(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const drawMatch = trimmed.match(/\/draw\/([a-zA-Z0-9_-]+)/);
    if (drawMatch) return drawMatch[1];
    return trimmed.replace(/^\/+/, "");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const slug = extractSlug(input);
    if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
      setError("Enter a valid event link or event code.");
      return;
    }
    router.push(`/draw/${encodeURIComponent(slug)}`);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center rounded-md border border-neutral-300 bg-white px-5 py-3 text-sm font-medium text-neutral-900 hover:bg-neutral-50 transition-colors"
      >
        Join a Draw
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-md space-y-2">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (error) setError("");
          }}
          placeholder="Paste event link or code (e.g. team-draw-a1b2)"
          autoFocus
          className="flex-1 rounded-md border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
        >
          <span>Join</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </form>
  );
}
