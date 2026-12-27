interface BrandLogoProps {
  variant?: "lockup" | "mark";
  surface?: "light" | "dark" | "auto";
  width?: number;
  className?: string;
}

export function BrandLogo({
  variant = "lockup",
  surface = "auto",
  width,
  className = "",
}: BrandLogoProps) {
  const isMark = variant === "mark";
  const resolvedWidth = width ?? (isMark ? 28 : 118);
  const resolvedHeight = isMark
    ? resolvedWidth
    : Math.round((resolvedWidth * 110) / 360);

  const lightSrc = isMark
    ? "/brand/logos/mark-black.svg"
    : "/brand/logos/logo-black.svg";
  const darkSrc = isMark
    ? "/brand/logos/mark-white.svg"
    : "/brand/logos/logo-white.svg";

  if (surface === "light") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={lightSrc}
        alt="Drawly"
        width={resolvedWidth}
        height={resolvedHeight}
        className={`block h-auto shrink-0 ${className}`}
      />
    );
  }

  if (surface === "dark") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={darkSrc}
        alt="Drawly"
        width={resolvedWidth}
        height={resolvedHeight}
        className={`block h-auto shrink-0 ${className}`}
      />
    );
  }

  return (
    <span className={`inline-flex items-center shrink-0 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={lightSrc}
        alt="Drawly"
        width={resolvedWidth}
        height={resolvedHeight}
        className="drawly-logo-light block h-auto"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={darkSrc}
        alt="Drawly"
        width={resolvedWidth}
        height={resolvedHeight}
        className="drawly-logo-dark block h-auto"
      />
    </span>
  );
}
