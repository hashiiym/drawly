import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-[#E4E2DD] bg-[#FAF9F6]">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-8 sm:px-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              aria-label="Drawly home"
              className="opacity-95 hover:opacity-100 transition-opacity duration-150"
            >
              <BrandLogo variant="lockup" surface="light" width={112} />
            </Link>
            <span className="text-xs font-medium text-[#696965]">
              Simple. Random. Fair.
            </span>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex items-center gap-5 text-xs font-medium text-[#696965]"
          >
            <a
              href="https://github.com/hashiiym/drawly"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#151515] transition-colors duration-150"
            >
              GitHub Repository
            </a>
            <a
              href="https://github.com/hashiiym/drawly/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#151515] transition-colors duration-150"
            >
              Feedback
            </a>
          </nav>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E2DD] pt-4 text-xs text-[#696965]">
          <p>&copy; {currentYear} Drawly</p>
          <p>Built by Muhammed Hashim C H.</p>
        </div>
      </div>
    </footer>
  );
}
