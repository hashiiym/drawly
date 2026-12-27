// Merge with existing src/app/layout.tsx metadata. Do not replace unrelated settings.
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: { default: "Drawly — A simpler way to draw", template: "%s | Drawly" },
  description: "Create a draw. Share a link. Let everyone pick.",
  icons: {
    icon: [
      { url: "/brand/icons/favicon.ico", sizes: "any" },
      { url: "/brand/icons/icon.svg", type: "image/svg+xml" },
      { url: "/brand/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/brand/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "Drawly — A simpler way to draw",
    description: "Create a draw. Share a link. Let everyone pick.",
    images: [{ url: "/brand/social/og-image.png", width: 1200, height: 630, alt: "Drawly" }],
  },
  twitter: { card: "summary_large_image", images: ["/brand/social/og-image.png"] },
};
// Set metadataBase in your existing layout from the validated production app URL.
// Do not add private event names, participant identities or results to public metadata.
