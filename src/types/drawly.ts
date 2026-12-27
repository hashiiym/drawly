export type EventStatus = "draft" | "active" | "closed";

export type ThemePreset =
  | "minimal"
  | "dark"
  | "modern"
  | "elegant"
  | "festive"
  | "custom";

export type FontFamilyOption =
  | "inter"
  | "geist"
  | "plus-jakarta"
  | "playfair"
  | "jetbrains-mono"
  | "system";

export type BorderRadiusOption = "none" | "sm" | "md" | "lg" | "full";
export type TextAlignment = "left" | "center";
export type ThemeMode = "light" | "dark";

export interface ThemeConfig {
  backgroundColor: string;
  primaryColor: string;
  textColor: string;
  accentColor: string;
  buttonColor: string;
  buttonTextColor: string;
  borderRadius: BorderRadiusOption;
  fontFamily: FontFamilyOption;
  appearance: ThemeMode;
  textAlign: TextAlignment;
  logoUrl: string;
  showDrawlyPromotion?: boolean;
}

export interface TextConfig {
  eventTitle: string;
  heading: string;
  description: string;
  searchPlaceholder: string;
  drawButtonText: string;
  resultHeading: string;
  doneButtonText: string;
  footerText: string;
}

export interface EventAppearance {
  appearanceId: string;
  eventId: string;
  themePreset: ThemePreset;
  themeConfig: ThemeConfig;
  textConfig: TextConfig;
  updatedAt: string;
}

export interface OrganizerSession {
  organizerId: string;
  googleSubjectId: string;
  email: string;
  displayName: string;
  exp: number;
}

export interface ParticipantRecoverySession {
  eventId: string;
  eventSlug: string;
  participantId: string;
  participantName: string;
  participantIdentifier: string;
  assignmentId?: string;
  drawnAt: string;
  exp: number;
}

export interface OneTimeRecoveryLinkPayload {
  eventId: string;
  eventSlug: string;
  participantId: string;
  participantName: string;
  participantIdentifier: string;
  ownerRef: string;
  oneTimeSecret: string;
  exp: number;
}

export interface DrawEvent {
  eventId: string;
  organizerId: string;
  eventName: string;
  eventSlug: string;
  description: string;
  eventDate: string;
  status: EventStatus;
  participantCount: number;
  completedDrawCount: number;
  verificationEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ParticipantRecord {
  participantId: string;
  eventId: string;
  name: string;
  identifier: string;
  hasDrawn: boolean;
  drawnAt?: string;
  createdAt: string;
}

export interface ParticipantInput {
  participantId?: string;
  name: string;
  identifier: string;
  accessCode?: string;
}

export interface GeneratedAccessCode {
  participantId: string;
  name: string;
  identifier: string;
  accessCode: string;
}

export interface AssignmentResultRow {
  assignmentId: string;
  eventId: string;
  giverId: string;
  giverName: string;
  giverIdentifier: string;
  recipientName: string | null;
  recipientIdentifier: string | null;
  status: "pending" | "completed";
  drawnAt: string;
}

export interface PublicParticipantMatch {
  participantId: string;
  name: string;
  identifier: string;
  hasDrawn: boolean;
}

export interface PublicEventData {
  eventId: string;
  eventName: string;
  eventSlug: string;
  description: string;
  eventDate: string;
  status: EventStatus;
  participantCount: number;
  verificationEnabled: boolean;
  appearance: {
    themePreset: ThemePreset;
    themeConfig: ThemeConfig;
    textConfig: TextConfig;
  };
}
