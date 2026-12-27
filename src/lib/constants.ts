import type {
  BorderRadiusOption,
  FontFamilyOption,
  TextConfig,
  ThemeConfig,
  ThemePreset,
} from "../types/drawly";

export const DEFAULT_TEXT_CONFIG: TextConfig = {
  eventTitle: "Name Draw",
  heading: "Find your name to draw",
  description: "",
  searchPlaceholder: "Search your name...",
  drawButtonText: "Draw Name",
  resultHeading: "Your assigned name",
  doneButtonText: "Done",
  footerText: "",
};

export const THEME_PRESETS: Record<
  Exclude<ThemePreset, "custom">,
  { label: string; description: string; theme: ThemeConfig }
> = {
  minimal: {
    label: "Minimal",
    description: "Crisp black and white",
    theme: {
      backgroundColor: "#FFFFFF",
      primaryColor: "#111111",
      textColor: "#111111",
      accentColor: "#525252",
      buttonColor: "#111111",
      buttonTextColor: "#FFFFFF",
      borderRadius: "md",
      fontFamily: "inter",
      appearance: "light",
      textAlign: "left",
      logoUrl: "",
    },
  },
  dark: {
    label: "Dark",
    description: "Charcoal and crisp white",
    theme: {
      backgroundColor: "#121212",
      primaryColor: "#F5F5F5",
      textColor: "#F5F5F5",
      accentColor: "#A3A3A3",
      buttonColor: "#FFFFFF",
      buttonTextColor: "#121212",
      borderRadius: "md",
      fontFamily: "geist",
      appearance: "dark",
      textAlign: "left",
      logoUrl: "",
    },
  },
  modern: {
    label: "Modern",
    description: "Soft neutral slate tones",
    theme: {
      backgroundColor: "#F5F5F4",
      primaryColor: "#1C1917",
      textColor: "#292524",
      accentColor: "#57534E",
      buttonColor: "#292524",
      buttonTextColor: "#FAFAF9",
      borderRadius: "lg",
      fontFamily: "plus-jakarta",
      appearance: "light",
      textAlign: "center",
      logoUrl: "",
    },
  },
  elegant: {
    label: "Elegant",
    description: "Warm ivory and muted gold",
    theme: {
      backgroundColor: "#FAF7F2",
      primaryColor: "#2C2416",
      textColor: "#2C2416",
      accentColor: "#9A7B3E",
      buttonColor: "#8C6D32",
      buttonTextColor: "#FFFDF9",
      borderRadius: "sm",
      fontFamily: "playfair",
      appearance: "light",
      textAlign: "center",
      logoUrl: "",
    },
  },
  festive: {
    label: "Festive",
    description: "Deep pine green and crimson",
    theme: {
      backgroundColor: "#0F291E",
      primaryColor: "#F4F1EA",
      textColor: "#F4F1EA",
      accentColor: "#D1495B",
      buttonColor: "#B83343",
      buttonTextColor: "#FFFFFF",
      borderRadius: "md",
      fontFamily: "plus-jakarta",
      appearance: "dark",
      textAlign: "center",
      logoUrl: "",
    },
  },
};

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  ...THEME_PRESETS.minimal.theme,
};

export const FONT_FAMILY_OPTIONS: {
  value: FontFamilyOption;
  label: string;
  cssValue: string;
}[] = [
  {
    value: "inter",
    label: "Inter",
    cssValue: "'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    value: "geist",
    label: "Geist Sans",
    cssValue: "'Geist', 'Inter', system-ui, sans-serif",
  },
  {
    value: "plus-jakarta",
    label: "Plus Jakarta Sans",
    cssValue: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    value: "playfair",
    label: "Playfair Display",
    cssValue: "'Playfair Display', Georgia, serif",
  },
  {
    value: "jetbrains-mono",
    label: "JetBrains Mono",
    cssValue: "'JetBrains Mono', ui-monospace, monospace",
  },
  {
    value: "system",
    label: "System Sans",
    cssValue: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
  },
];

export const BORDER_RADIUS_MAP: Record<BorderRadiusOption, string> = {
  none: "0px",
  sm: "4px",
  md: "8px",
  lg: "14px",
  full: "9999px",
};

export const MAX_PARTICIPANTS_PER_EVENT = 500;
export const MIN_PARTICIPANTS_PER_EVENT = 2;
export const SEARCH_RESULTS_LIMIT = 10;
