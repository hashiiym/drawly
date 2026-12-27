"use client";

import { useState } from "react";
import { Monitor, RotateCcw, Save, Smartphone } from "lucide-react";
import {
  DEFAULT_TEXT_CONFIG,
  DEFAULT_THEME_CONFIG,
  FONT_FAMILY_OPTIONS,
  THEME_PRESETS,
} from "@/lib/constants";
import { getContrastRatio } from "@/lib/validation";
import { ParticipantDrawView } from "@/components/ParticipantDrawView";
import type {
  BorderRadiusOption,
  FontFamilyOption,
  TextConfig,
  ThemeConfig,
  ThemePreset,
} from "@/types/drawly";

interface AppearanceEditorProps {
  eventId: string;
  eventName: string;
  eventSlug: string;
  verificationEnabled: boolean;
  initialPreset: ThemePreset;
  initialTheme: ThemeConfig;
  initialText: TextConfig;
  onSaved?: (next: {
    themePreset: ThemePreset;
    themeConfig: ThemeConfig;
    textConfig: TextConfig;
  }) => void;
  saveLabel?: string;
}

const PRESET_LIST: { id: ThemePreset; label: string; swatch: string }[] = [
  { id: "minimal", label: "Minimal", swatch: "#FFFFFF" },
  { id: "dark", label: "Dark", swatch: "#121212" },
  { id: "modern", label: "Modern", swatch: "#F5F5F4" },
  { id: "elegant", label: "Elegant", swatch: "#FAF7F2" },
  { id: "festive", label: "Festive", swatch: "#0F291E" },
  { id: "custom", label: "Custom", swatch: "#E5E5E5" },
];

export function AppearanceEditor({
  eventId,
  eventName,
  eventSlug,
  verificationEnabled,
  initialPreset,
  initialTheme,
  initialText,
  onSaved,
  saveLabel = "Save appearance",
}: AppearanceEditorProps) {
  const [themePreset, setThemePreset] = useState<ThemePreset>(initialPreset);
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(initialTheme);
  const [textConfig, setTextConfig] = useState<TextConfig>(initialText);

  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewScreen, setPreviewScreen] = useState<"draw" | "result">("draw");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  function selectPreset(preset: ThemePreset) {
    setThemePreset(preset);
    if (preset !== "custom" && preset in THEME_PRESETS) {
      setThemeConfig({
        ...THEME_PRESETS[preset].theme,
        logoUrl: themeConfig.logoUrl,
        showDrawlyPromotion: themeConfig.showDrawlyPromotion !== false,
      });
    }
  }

  function updateThemeField<K extends keyof ThemeConfig>(
    key: K,
    value: ThemeConfig[K]
  ) {
    setThemePreset("custom");
    setThemeConfig((prev) => ({ ...prev, [key]: value }));
  }

  function handleReset() {
    setThemePreset("minimal");
    setThemeConfig({ ...DEFAULT_THEME_CONFIG });
    setTextConfig({
      ...DEFAULT_TEXT_CONFIG,
      eventTitle: eventName || DEFAULT_TEXT_CONFIG.eventTitle,
    });
    setSavedMessage("");
    setError("");
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    setSavedMessage("");
    try {
      const res = await fetch(`/api/events/${eventId}/appearance`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          themePreset,
          themeConfig,
          textConfig,
        }),
      });
      const data = (await res.json()) as {
        appearance?: {
          themePreset: ThemePreset;
          themeConfig: ThemeConfig;
          textConfig: TextConfig;
        };
        error?: string;
      };
      if (!res.ok || !data.appearance) {
        throw new Error(data.error || "Failed to save appearance.");
      }
      setSavedMessage("Appearance updates published without changing assignments.");
      onSaved?.({
        themePreset: data.appearance.themePreset,
        themeConfig: data.appearance.themeConfig,
        textConfig: data.appearance.textConfig,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save appearance."
      );
    } finally {
      setSaving(false);
    }
  }

  const contrastRatio = getContrastRatio(
    themeConfig.backgroundColor,
    themeConfig.textColor
  );

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Settings Column */}
      <div className="lg:col-span-5 space-y-6">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-neutral-950">
            Theme Preset
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {PRESET_LIST.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset.id)}
                className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors ${
                  themePreset === preset.id
                    ? "border-neutral-950 bg-neutral-950 text-white"
                    : "border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50"
                }`}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-neutral-300 shrink-0"
                  style={{ backgroundColor: preset.swatch }}
                />
                <span className="truncate">{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Visual Customization */}
        <div className="space-y-3 border-t border-neutral-200 pt-5">
          <h3 className="text-sm font-semibold text-neutral-950">
            Visual Style
          </h3>

          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["backgroundColor", "Background"],
                ["primaryColor", "Primary / Heading"],
                ["textColor", "Body Text"],
                ["accentColor", "Accent"],
                ["buttonColor", "Button Fill"],
                ["buttonTextColor", "Button Text"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block space-y-1">
                <span className="text-xs text-neutral-600">{label}</span>
                <div className="flex items-center gap-2 rounded-md border border-neutral-300 px-2 py-1 bg-white">
                  <input
                    type="color"
                    value={themeConfig[key]}
                    onChange={(e) =>
                      updateThemeField(key, e.target.value.toUpperCase())
                    }
                    className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <input
                    type="text"
                    value={themeConfig[key]}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (/^#[0-9a-fA-F]{0,6}$/.test(v)) {
                        updateThemeField(key, v.toUpperCase());
                      }
                    }}
                    className="w-full font-mono text-xs text-neutral-800 focus:outline-none"
                  />
                </div>
              </label>
            ))}
          </div>

          {contrastRatio < 4.5 && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
              Low colour contrast ({contrastRatio.toFixed(1)}:1). Drawly will
              automatically enforce readable text contrast on the participant page.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Font Family
              </label>
              <select
                value={themeConfig.fontFamily}
                onChange={(e) =>
                  updateThemeField(
                    "fontFamily",
                    e.target.value as FontFamilyOption
                  )
                }
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {FONT_FAMILY_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Border Radius
              </label>
              <select
                value={themeConfig.borderRadius}
                onChange={(e) =>
                  updateThemeField(
                    "borderRadius",
                    e.target.value as BorderRadiusOption
                  )
                }
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="none">Square (0px)</option>
                <option value="sm">Subtle (4px)</option>
                <option value="md">Rounded (8px)</option>
                <option value="lg">Soft (14px)</option>
                <option value="full">Pill</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Appearance Mode
              </label>
              <select
                value={themeConfig.appearance}
                onChange={(e) =>
                  updateThemeField(
                    "appearance",
                    e.target.value as "light" | "dark"
                  )
                }
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Text Alignment
              </label>
              <select
                value={themeConfig.textAlign}
                onChange={(e) =>
                  updateThemeField(
                    "textAlign",
                    e.target.value as "left" | "center"
                  )
                }
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-neutral-600 mb-1">
              Optional Event Logo URL (HTTPS only)
            </label>
            <input
              type="url"
              value={themeConfig.logoUrl}
              onChange={(e) =>
                setThemeConfig((prev) => ({ ...prev, logoUrl: e.target.value }))
              }
              placeholder="https://example.com/logo.png"
              className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs focus:border-neutral-900 focus:outline-none"
            />
          </div>

          <label className="flex items-start justify-between gap-3 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2.5 cursor-pointer">
            <span className="space-y-0.5">
              <span className="block text-xs font-medium text-neutral-900">
                Show Drawly promotion on result screen
              </span>
              <span className="block text-[11px] text-neutral-500">
                Displays a minimal Drawly invitation below the Done button.
              </span>
            </span>
            <input
              type="checkbox"
              checked={themeConfig.showDrawlyPromotion !== false}
              onChange={(e) =>
                setThemeConfig((prev) => ({
                  ...prev,
                  showDrawlyPromotion: e.target.checked,
                }))
              }
              className="mt-0.5 h-4 w-4 accent-neutral-950"
            />
          </label>
        </div>

        {/* Text Customization */}
        <div className="space-y-3 border-t border-neutral-200 pt-5">
          <h3 className="text-sm font-semibold text-neutral-950">
            Page Text
          </h3>

          <div className="space-y-2.5">
            {(
              [
                ["eventTitle", "Event title", "Name Draw"],
                ["heading", "Main page heading", "Find your name to draw"],
                ["searchPlaceholder", "Search placeholder", "Search your name..."],
                ["drawButtonText", "Draw button text", "Draw Name"],
                ["resultHeading", "Result page heading", "Your assigned name"],
                ["doneButtonText", "Done button text", "Done"],
                ["footerText", "Optional footer text", "Keep your pick private."],
              ] as const
            ).map(([key, label, placeholder]) => (
              <div key={key}>
                <label className="block text-xs text-neutral-600 mb-1">
                  {label}
                </label>
                <input
                  type="text"
                  value={textConfig[key]}
                  onChange={(e) =>
                    setTextConfig((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  placeholder={placeholder}
                  className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs focus:border-neutral-900 focus:outline-none"
                />
              </div>
            ))}

            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Optional description
              </label>
              <textarea
                rows={2}
                value={textConfig.description}
                onChange={(e) =>
                  setTextConfig((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                placeholder="Short instructions for participants..."
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs focus:border-neutral-900 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {savedMessage && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {savedMessage}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : saveLabel}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to default
          </button>
        </div>
      </div>

      {/* Live Preview Column */}
      <div className="lg:col-span-7 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Live Participant Preview
          </span>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-neutral-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setPreviewScreen("draw")}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  previewScreen === "draw"
                    ? "bg-neutral-950 text-white"
                    : "text-neutral-600"
                }`}
              >
                Draw screen
              </button>
              <button
                type="button"
                onClick={() => setPreviewScreen("result")}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  previewScreen === "result"
                    ? "bg-neutral-950 text-white"
                    : "text-neutral-600"
                }`}
              >
                Result screen
              </button>
            </div>

            <div className="inline-flex rounded-md border border-neutral-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                title="Desktop preview"
                className={`rounded p-1.5 ${
                  viewport === "desktop"
                    ? "bg-neutral-950 text-white"
                    : "text-neutral-600"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                title="Mobile preview"
                className={`rounded p-1.5 ${
                  viewport === "mobile"
                    ? "bg-neutral-950 text-white"
                    : "text-neutral-600"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-center rounded-xl border border-neutral-200 bg-neutral-100 p-4 sm:p-6">
          <div
            className={`overflow-hidden rounded-lg border border-neutral-300 shadow-sm transition-all duration-200 ${
              viewport === "mobile"
                ? "w-[360px] min-h-[560px]"
                : "w-full min-h-[520px]"
            }`}
          >
            <ParticipantDrawView
              eventSlug={eventSlug}
              status="active"
              verificationEnabled={verificationEnabled}
              themeConfig={themeConfig}
              textConfig={textConfig}
              isPreview
              previewScreen={previewScreen}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
