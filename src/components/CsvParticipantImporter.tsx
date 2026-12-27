"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  extractParticipantsFromRows,
  parseParticipantCsv,
  type ParsedCsvPreview,
} from "@/lib/csv";
import { normalizeText } from "@/lib/validation";
import type { ParticipantInput } from "@/types/drawly";

interface CsvParticipantImporterProps {
  participants: ParticipantInput[];
  onChange: (next: ParticipantInput[]) => void;
  disabled?: boolean;
}

const PAGE_SIZE = 20;

export function CsvParticipantImporter({
  participants,
  onChange,
  disabled = false,
}: CsvParticipantImporterProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [csvPreview, setCsvPreview] = useState<ParsedCsvPreview | null>(null);
  const [nameColumn, setNameColumn] = useState("");
  const [identifierColumn, setIdentifierColumn] = useState("");
  const [accessCodeColumn, setAccessCodeColumn] = useState("");
  const [importStats, setImportStats] = useState<{
    duplicatesRemoved: number;
    emptySkipped: number;
    ambiguousNames: string[];
  } | null>(null);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editIdentifier, setEditIdentifier] = useState("");

  const [newName, setNewName] = useState("");
  const [newIdentifier, setNewIdentifier] = useState("");

  function applyMapping(
    preview: ParsedCsvPreview,
    chosenNameCol: string,
    chosenIdCol: string,
    chosenCodeCol: string
  ) {
    try {
      setError("");
      const extracted = extractParticipantsFromRows(
        preview.rows,
        chosenNameCol,
        chosenIdCol,
        chosenCodeCol
      );
      setImportStats({
        duplicatesRemoved: extracted.duplicatesRemoved,
        emptySkipped: preview.emptyRowsRemoved + extracted.emptySkipped,
        ambiguousNames: extracted.ambiguousNames,
      });
      onChange(extracted.participants);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to map CSV columns.");
    }
  }

  function handleFile(file: File) {
    if (disabled) return;
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      setError("Please upload a valid .csv file.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("CSV file must be 2 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? "");
        const preview = parseParticipantCsv(text);
        setCsvPreview(preview);
        setNameColumn(preview.detectedNameColumn);
        setIdentifierColumn(preview.detectedIdentifierColumn);
        setAccessCodeColumn(preview.detectedAccessCodeColumn);
        applyMapping(
          preview,
          preview.detectedNameColumn,
          preview.detectedIdentifierColumn,
          preview.detectedAccessCodeColumn
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not parse the CSV file."
        );
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    if (disabled) return;
    setError("");
    const name = normalizeText(newName, 120);
    const identifier = normalizeText(newIdentifier, 64);
    if (!name) {
      setError("Participant name cannot be empty.");
      return;
    }
    if (/^[=+\-@\t\r]/.test(name) || /^[=+\-@\t\r]/.test(identifier)) {
      setError("Names and identifiers cannot start with =, +, -, or @.");
      return;
    }
    const key = `${name.toLocaleLowerCase()}::${identifier.toLocaleLowerCase()}`;
    const duplicate = participants.some(
      (p) =>
        `${p.name.toLocaleLowerCase()}::${p.identifier.toLocaleLowerCase()}` ===
        key
    );
    if (duplicate) {
      setError(
        identifier
          ? `"${name}" (${identifier}) is already in the list.`
          : `"${name}" is already in the list. Add an identifier for identical names.`
      );
      return;
    }
    onChange([...participants, { name, identifier }]);
    setNewName("");
    setNewIdentifier("");
  }

  function startEdit(idx: number) {
    setEditingIndex(idx);
    setEditName(participants[idx].name);
    setEditIdentifier(participants[idx].identifier);
  }

  function saveEdit(idx: number) {
    setError("");
    const name = normalizeText(editName, 120);
    const identifier = normalizeText(editIdentifier, 64);
    if (!name) {
      setError("Participant name cannot be empty.");
      return;
    }
    if (/^[=+\-@\t\r]/.test(name) || /^[=+\-@\t\r]/.test(identifier)) {
      setError("Names and identifiers cannot start with =, +, -, or @.");
      return;
    }
    const key = `${name.toLocaleLowerCase()}::${identifier.toLocaleLowerCase()}`;
    const duplicate = participants.some(
      (p, i) =>
        i !== idx &&
        `${p.name.toLocaleLowerCase()}::${p.identifier.toLocaleLowerCase()}` ===
          key
    );
    if (duplicate) {
      setError("A participant with that exact name and identifier already exists.");
      return;
    }
    const next = [...participants];
    next[idx] = { ...next[idx], name, identifier };
    onChange(next);
    setEditingIndex(null);
  }

  function removeParticipant(idx: number) {
    if (disabled) return;
    const next = participants.filter((_, i) => i !== idx);
    onChange(next);
  }

  const identicalNamesWithoutId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of participants) {
      const k = p.name.toLocaleLowerCase();
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const flagged = new Set<string>();
    for (const p of participants) {
      if ((counts.get(p.name.toLocaleLowerCase()) ?? 0) > 1 && !p.identifier) {
        flagged.add(p.name);
      }
    }
    return Array.from(flagged);
  }, [participants]);

  const filteredWithIndex = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase();
    return participants
      .map((p, index) => ({ ...p, index }))
      .filter(
        (item) =>
          !q ||
          item.name.toLocaleLowerCase().includes(q) ||
          item.identifier.toLocaleLowerCase().includes(q)
      );
  }, [participants, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredWithIndex.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredWithIndex.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-neutral-950">
            Import participants via CSV
          </h3>
          <p className="text-xs text-neutral-500">
            Supports <code>name</code> and optional <code>roll_number</code> or{" "}
            <code>identifier</code> columns. Leading zeros and Unicode names are preserved.
          </p>
        </div>

        <a
          href="/sample-participants.csv"
          download="sample-participants.csv"
          className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          Download sample CSV
        </a>
      </div>

      {!disabled && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              fileInputRef.current?.click();
            }
          }}
          className={`cursor-pointer rounded-lg border border-dashed p-8 text-center transition-colors ${
            dragging
              ? "border-neutral-950 bg-neutral-50"
              : "border-neutral-300 bg-white hover:border-neutral-500"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
              e.target.value = "";
            }}
          />
          <Upload className="mx-auto mb-3 h-5 w-5 text-neutral-500" />
          <p className="text-sm font-medium text-neutral-900">
            Drop your CSV file here, or click to browse
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Processed with PapaParse. Only validated participant names and identifiers are stored.
          </p>
        </div>
      )}

      {csvPreview && !disabled && (
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
              Column Mapping
            </span>
            {importStats && (
              <span className="text-xs text-neutral-600">
                {importStats.emptySkipped} empty rows removed ·{" "}
                {importStats.duplicatesRemoved} duplicates removed
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Name column *
              </label>
              <select
                value={nameColumn}
                onChange={(e) => {
                  const val = e.target.value;
                  setNameColumn(val);
                  applyMapping(csvPreview, val, identifierColumn, accessCodeColumn);
                }}
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900"
              >
                {csvPreview.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Identifier column (optional)
              </label>
              <select
                value={identifierColumn}
                onChange={(e) => {
                  const val = e.target.value;
                  setIdentifierColumn(val);
                  applyMapping(csvPreview, nameColumn, val, accessCodeColumn);
                }}
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900"
              >
                <option value="">None</option>
                {csvPreview.headers
                  .filter((h) => h !== nameColumn)
                  .map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Access code column (optional)
              </label>
              <select
                value={accessCodeColumn}
                onChange={(e) => {
                  const val = e.target.value;
                  setAccessCodeColumn(val);
                  applyMapping(csvPreview, nameColumn, identifierColumn, val);
                }}
                className="w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900"
              >
                <option value="">Auto-generate</option>
                {csvPreview.headers
                  .filter((h) => h !== nameColumn && h !== identifierColumn)
                  .map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {identicalNamesWithoutId.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            Identical names found without distinguishing identifiers:{" "}
            <strong>{identicalNamesWithoutId.join(", ")}</strong>. Consider adding a
            roll number or identifier so participants can tell themselves apart.
          </div>
        </div>
      )}

      {!disabled && (
        <form
          onSubmit={handleAddManual}
          className="flex flex-wrap items-end gap-2 rounded-lg border border-neutral-200 p-3 bg-white"
        >
          <div className="flex-1 min-w-[160px]">
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              Add participant name
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Muhammed Hashim"
              className="w-full rounded-md border border-neutral-300 px-3 py-1.5 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>
          <div className="w-40">
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              Identifier (optional)
            </label>
            <input
              type="text"
              value={newIdentifier}
              onChange={(e) => setNewIdentifier(e.target.value)}
              placeholder="e.g. 01"
              className="w-full rounded-md border border-neutral-300 px-3 py-1.5 text-sm focus:border-neutral-900 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-md border border-neutral-900 bg-neutral-950 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-neutral-900">
            Participants ({participants.length})
          </p>
          {participants.length > 0 && (
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter list..."
                className="w-full rounded-md border border-neutral-300 pl-8 pr-3 py-1 text-xs focus:border-neutral-900 focus:outline-none"
              />
            </div>
          )}
        </div>

        {participants.length === 0 ? (
          <div className="rounded-lg border border-neutral-200 px-4 py-8 text-center text-sm text-neutral-500">
            No participants added yet. Upload a CSV or add participants manually.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-neutral-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-600">
                <tr>
                  <th className="px-3.5 py-2.5 w-12">#</th>
                  <th className="px-3.5 py-2.5">Name</th>
                  <th className="px-3.5 py-2.5">Identifier</th>
                  {!disabled && (
                    <th className="px-3.5 py-2.5 text-right w-28">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {pageItems.map((item) => {
                  const isEditing = editingIndex === item.index;
                  return (
                    <tr key={`${item.index}-${item.name}`}>
                      <td className="px-3.5 py-2 text-xs text-neutral-400">
                        {item.index + 1}
                      </td>
                      <td className="px-3.5 py-2">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full rounded border border-neutral-300 px-2 py-1 text-sm"
                          />
                        ) : (
                          <span className="font-medium text-neutral-900">
                            {item.name}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2 text-neutral-600 font-mono text-xs">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editIdentifier}
                            onChange={(e) => setEditIdentifier(e.target.value)}
                            className="w-32 rounded border border-neutral-300 px-2 py-1 text-xs"
                          />
                        ) : (
                          item.identifier || "—"
                        )}
                      </td>
                      {!disabled && (
                        <td className="px-3.5 py-2 text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveEdit(item.index)}
                                title="Save"
                                className="rounded p-1 text-neutral-700 hover:bg-neutral-100"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingIndex(null)}
                                title="Cancel"
                                className="rounded p-1 text-neutral-500 hover:bg-neutral-100"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEdit(item.index)}
                                title="Edit"
                                className="rounded p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeParticipant(item.index)}
                                title="Remove"
                                className="rounded p-1 text-neutral-500 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-neutral-600">
            <span>
              Page {safePage} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-neutral-300 px-2.5 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-neutral-300 px-2.5 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
