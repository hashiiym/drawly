import type { Metadata } from "next";
import "./globals.css";

function resolveMetadataBase(): URL {
  const raw = process.env.NEXT_PUBLIC_APP_URL;
  if (raw) {
    try {
      return new URL(raw);
    } catch {
      // fall back to localhost
    }
  }
  return new URL("http://localhost:3000");
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: "Drawly — A simpler way to draw",
    template: "%s | Drawly",
  },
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
    images: [
      {
        url: "/brand/social/og-image.png",
        width: 1200,
        height: 630,
        alt: "Drawly — A simpler way to draw",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Drawly — A simpler way to draw",
    description: "Create a draw. Share a link. Let everyone pick.",
    images: ["/brand/social/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Playfair+Display:wght@500;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap"
        />
      </head>
      <body className="min-h-screen bg-[#FAF9F6] text-[#151515] antialiased selection:bg-[#151515] selection:text-white">
        {children}
      </body>
    </html>
  );
}
