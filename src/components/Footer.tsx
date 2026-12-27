import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export function Footer() {
  return (
    <footer className="border-t border-[#E4E2DD] bg-[#FAF9F6]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 sm:px-12">
        <Link
          href="/"
          aria-label="Drawly home"
          className="inline-flex items-center gap-2.5 opacity-90 hover:opacity-100 transition-opacity duration-150"
        >
          <BrandLogo variant="mark" surface="light" width={24} />
          <span className="text-xs font-medium text-[#696965]">
            A simpler way to draw.
          </span>
        </Link>
        <p className="text-xs text-[#696965]">
          Private, fair random name allocation.
        </p>
      </div>
    </footer>
  );
}
