import Papa from "papaparse";
import { normalizeText, sanitizeCsvCell } from "./validation";
import type {
  AssignmentResultRow,
  GeneratedAccessCode,
  ParticipantInput,
} from "../types/drawly";

export interface ParsedCsvPreview {
  headers: string[];
  rows: Record<string, string>[];
  detectedNameColumn: string;
  detectedIdentifierColumn: string;
  detectedAccessCodeColumn: string;
  totalRawRows: number;
  emptyRowsRemoved: number;
}

export interface ExtractedParticipantsResult {
  participants: ParticipantInput[];
  duplicatesRemoved: number;
  emptySkipped: number;
  ambiguousNames: string[];
}

const NAME_HEADER_CANDIDATES = [
  "name",
  "full_name",
  "fullname",
  "participant",
  "participant_name",
  "student_name",
  "member",
  "person",
];

const IDENTIFIER_HEADER_CANDIDATES = [
  "roll_number",
  "roll_no",
  "roll",
  "identifier",
  "id",
  "student_id",
  "employee_id",
  "code",
  "department",
  "email",
  "class",
];

const ACCESS_CODE_HEADER_CANDIDATES = ["access_code", "passcode", "pin"];

function findBestHeader(headers: string[], candidates: string[]): string {
  const normalizedMap = new Map<string, string>();
  for (const h of headers) {
    const clean = h.trim().toLowerCase().replace(/[\s-]+/g, "_");
    normalizedMap.set(clean, h);
  }
  for (const candidate of candidates) {
    const match = normalizedMap.get(candidate);
    if (match) return match;
  }
  for (const h of headers) {
    const clean = h.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (candidates.some((c) => clean.includes(c))) {
      return h;
    }
  }
  return "";
}

/**
 * Parses a CSV string using PapaParse, preserving all values as strings (including leading zeros)
 * and stripping empty rows.
 */
export function parseParticipantCsv(csvContent: string): ParsedCsvPreview {
  const parsed = Papa.parse<Record<string, string>>(csvContent, {
    header: true,
    skipEmptyLines: "greedy",
    dynamicTyping: false,
    transformHeader: (header: string) => header.replace(/^\uFEFF/, "").trim(),
  });

  const headers = (parsed.meta.fields ?? []).filter((h) => h.length > 0);
  if (headers.length === 0) {
    throw new Error(
      "Could not detect any column headers in the CSV file. Include a header row such as 'name'."
    );
  }

  const totalRawRows = parsed.data.length;
  const nonEmptyRows: Record<string, string>[] = [];

  for (const rawRow of parsed.data) {
    const cleanedRow: Record<string, string> = {};
    let hasValue = false;
    for (const h of headers) {
      const val = normalizeText(
        rawRow[h] !== undefined && rawRow[h] !== null ? String(rawRow[h]) : "",
        200
      );
      cleanedRow[h] = val;
      if (val.length > 0) hasValue = true;
    }
    if (hasValue) {
      nonEmptyRows.push(cleanedRow);
    }
  }

  const detectedNameColumn =
    findBestHeader(headers, NAME_HEADER_CANDIDATES) || headers[0];
  const remainingHeaders = headers.filter((h) => h !== detectedNameColumn);
  const detectedIdentifierColumn = findBestHeader(
    remainingHeaders,
    IDENTIFIER_HEADER_CANDIDATES
  );
  const detectedAccessCodeColumn = findBestHeader(
    remainingHeaders.filter((h) => h !== detectedIdentifierColumn),
    ACCESS_CODE_HEADER_CANDIDATES
  );

  return {
    headers,
    rows: nonEmptyRows,
    detectedNameColumn,
    detectedIdentifierColumn,
    detectedAccessCodeColumn,
    totalRawRows,
    emptyRowsRemoved: totalRawRows - nonEmptyRows.length,
  };
}

/**
 * Extracts validated participant inputs from parsed CSV rows using the chosen column mappings.
 */
export function extractParticipantsFromRows(
  rows: Record<string, string>[],
  nameColumn: string,
  identifierColumn: string,
  accessCodeColumn = ""
): ExtractedParticipantsResult {
  const seenExact = new Set<string>();
  const nameCounts = new Map<string, number>();
  const participants: ParticipantInput[] = [];
  let duplicatesRemoved = 0;
  let emptySkipped = 0;

  for (const row of rows) {
    const name = normalizeText(row[nameColumn] ?? "", 120);
    if (!name) {
      emptySkipped++;
      continue;
    }

    const identifier = identifierColumn
      ? normalizeText(row[identifierColumn] ?? "", 64)
      : "";
    const accessCode = accessCodeColumn
      ? normalizeText(row[accessCodeColumn] ?? "", 32)
      : "";

    const exactKey = `${name.toLocaleLowerCase()}::${identifier.toLocaleLowerCase()}`;
    if (seenExact.has(exactKey)) {
      duplicatesRemoved++;
      continue;
    }
    seenExact.add(exactKey);

    const lowerName = name.toLocaleLowerCase();
    nameCounts.set(lowerName, (nameCounts.get(lowerName) ?? 0) + 1);

    participants.push({
      name,
      identifier,
      ...(accessCode ? { accessCode } : {}),
    });
  }

  const ambiguousNames: string[] = [];
  for (const p of participants) {
    const count = nameCounts.get(p.name.toLocaleLowerCase()) ?? 0;
    if (count > 1 && !p.identifier && !ambiguousNames.includes(p.name)) {
      ambiguousNames.push(p.name);
    }
  }

  return {
    participants,
    duplicatesRemoved,
    emptySkipped,
    ambiguousNames,
  };
}

/**
 * Exports allocation results to a formula-safe CSV string using PapaParse.
 */
export function exportResultsToCsv(rows: AssignmentResultRow[]): string {
  const data = rows.map((row) => ({
    participant_name: sanitizeCsvCell(row.giverName),
    identifier: sanitizeCsvCell(row.giverIdentifier),
    assigned_name: sanitizeCsvCell(
      row.status === "completed" && row.recipientName
        ? row.recipientName
        : "Pending"
    ),
    assigned_identifier: sanitizeCsvCell(
      row.status === "completed" && row.recipientIdentifier
        ? row.recipientIdentifier
        : ""
    ),
    status: row.status,
    drawn_at: row.drawnAt || "",
  }));

  return Papa.unparse(data, {
    quotes: true,
    newline: "\r\n",
  });
}

/**
 * Exports participant access codes to a formula-safe CSV string using PapaParse.
 */
export function exportAccessCodesToCsv(codes: GeneratedAccessCode[]): string {
  const data = codes.map((c) => ({
    name: sanitizeCsvCell(c.name),
    identifier: sanitizeCsvCell(c.identifier),
    access_code: sanitizeCsvCell(c.accessCode),
  }));

  return Papa.unparse(data, {
    quotes: true,
    newline: "\r\n",
  });
}
