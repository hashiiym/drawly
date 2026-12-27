# Drawly / Brand kit 1.0

**A simpler way to draw.** Universal random name allocation, independent of any season or event.

The mark represents two paper slips, with a cutout across the front ticket representing a name being drawn. The lowercase wordmark is outlined in SVG and does not need a font file. Brand assets are independent of application code and existing event data.

## Use these assets

| File | Use |
|---|---|
| `logos/logo-black.svg` | Primary horizontal lockup on light surfaces |
| `logos/logo-white.svg` | Reversed lockup on dark surfaces |
| `logos/mark-*.svg` | Compact symbol; currentColor variant is intended for inline SVG |
| `logos/wordmark-*.svg` | Text-only fallback branding |
| `icons/favicon.ico`, `icons/icon.svg` | Browser tabs |
| `icons/apple-touch-icon.png` | iOS home screen |
| `icons/icon-192.png`, `icons/icon-512.png` | Standard app icons |
| `icons/icon-maskable.png` | Optional manifest maskable icon |
| `social/og-image.png` | Social/link preview, 1200 × 630 |
| `social/social-avatar*.png` | Square social profile avatars |
| `design/tokens.json`, `design/drawly-brand.css` | Platform design guidance |
| `preview/brand-board.png` | Reference board, not a website screenshot |
| `integration/ANTIGRAVITY-PROMPT.md` | Coding agent instructions |

All black and white logo variants have transparent backgrounds. PNG alternatives are included for each. The outlined SVGs contain vector paths and no external font dependencies. No font files are distributed.

## Usage rules

Use the primary monochrome identity for platform pages. Keep the logo clear of nearby text and controls by at least one quarter of the symbol height. Suggested minimum display size: 112px width for the full lockup, 24px for the standalone mark. Use the dedicated favicon at smaller sizes. Do not stretch, recolour individual slips, add effects or place a black logo on dark backgrounds. Use the optional lime signal colour on marketing artwork only, not as a required event colour.

Suggested UI font: Geist or Inter, using the project's existing installed font or system fallback. The warm paper base is a platform default only. Custom organizer themes, logos and content take precedence on public draw pages.

## Integrate

Extract the archive. Copy only `logos`, `icons` and `social` into `public/brand/` of the existing Next.js application. Give the agent `integration/ANTIGRAVITY-PROMPT.md`, the design files and the preview board. Metadata and manifest examples are optional integration references, not drop-in replacements. Set metadataBase to the actual deployed origin and keep the existing environment configuration.

This kit does not modify your repository, deploy your app or change the backend. The visual board and social artwork are new proposed designs, not screenshots of your actual site. No trademark clearance or brand-name availability check was performed.
