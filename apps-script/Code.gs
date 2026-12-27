/**
 * Drawly — Google Apps Script Data Management Backend
 * Handles authenticated server-to-server requests from Next.js API routes.
 */

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse(false, null, {
        code: "BAD_REQUEST",
        message: "Empty request body.",
        status: 400,
      });
    }

    var body = JSON.parse(e.postData.contents);
    verifySignedRequest(body);

    var action = body.action;
    var data = body.data || {};
    var result = dispatchAction(action, data);

    return jsonResponse(true, result, null);
  } catch (err) {
    var code = err && err.appCode ? err.appCode : "INTERNAL_ERROR";
    var status = err && err.httpStatus ? err.httpStatus : 500;
    var message = err && err.message ? err.message : "Unexpected backend error.";
    if (
      message.indexOf("Service invoked too many times") !== -1 ||
      message.indexOf("Rate Limit") !== -1
    ) {
      code = "QUOTA_EXCEEDED";
      status = 503;
    }
    return jsonResponse(false, null, {
      code: code,
      message: message,
      status: status,
    });
  }
}

function jsonResponse(ok, data, error) {
  var payload = ok ? { ok: true, data: data } : { ok: false, error: error };
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function dispatchAction(action, data) {
  switch (action) {
    case "upsertOrganizer":
      return withScriptLock(function () {
        return handleUpsertOrganizer(data);
      });
    case "listOrganizerEvents":
      return handleListOrganizerEvents(data);
    case "createEvent":
      return withScriptLock(function () {
        return handleCreateEvent(data);
      });
    case "getOrganizerEvent":
      return handleGetOrganizerEvent(data);
    case "updateEventDetails":
      return withScriptLock(function () {
        return handleUpdateEventDetails(data);
      });
    case "replaceParticipants":
      return withScriptLock(function () {
        return handleReplaceParticipants(data);
      });
    case "updateParticipant":
      return withScriptLock(function () {
        return handleUpdateParticipant(data);
      });
    case "deleteParticipant":
      return withScriptLock(function () {
        return handleDeleteParticipant(data);
      });
    case "updateParticipantAccessCode":
      return withScriptLock(function () {
        return handleUpdateParticipantAccessCode(data);
      });
    case "updateAppearance":
      return withScriptLock(function () {
        return handleUpdateAppearance(data);
      });
    case "publishEvent":
      return withScriptLock(function () {
        return handlePublishEvent(data);
      });
    case "setEventStatus":
      return withScriptLock(function () {
        return handleSetEventStatus(data);
      });
    case "resetEvent":
      return withScriptLock(function () {
        return handleResetEvent(data);
      });
    case "deleteEvent":
      return withScriptLock(function () {
        return handleDeleteEvent(data);
      });
    case "getEventResults":
      return handleGetEventResults(data);
    case "getPublicEventBySlug":
      return handleGetPublicEventBySlug(data);
    case "searchParticipants":
      return handleSearchParticipants(data);
    case "getParticipantForDraw":
      return handleGetParticipantForDraw(data);
    case "recordFailedDrawAttempt":
      return handleRecordFailedDrawAttempt(data);
    case "clearFailedDrawAttempts":
      return handleClearFailedDrawAttempts(data);
    case "completeDraw":
      return withScriptLock(function () {
        return handleCompleteDraw(data);
      });
    default:
      throw createAppError("UNKNOWN_ACTION", "Unsupported action: " + action, 400);
  }
}

function withScriptLock(fn) {
  var lock = LockService.getScriptLock();
  var acquired = lock.tryLock(15000);
  if (!acquired) {
    throw createAppError(
      "LOCK_TIMEOUT",
      "The system is handling concurrent updates. Please try again in a moment.",
      503
    );
  }
  try {
    var result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Sheet Read/Write Helpers ---------- */

function getSheetOrThrow(name) {
  var ss = getDatabaseSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    throw createAppError(
      "MISSING_SHEET",
      "Sheet '" + name + "' not found. Run initializeDatabase() first.",
      500
    );
  }
  return sheet;
}

function readAllRows(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) {
    return [];
  }
  return sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
}

function appendRowsPlainText(sheet, rows, numCols) {
  if (!rows || rows.length === 0) return;
  var startRow = Math.max(sheet.getLastRow() + 1, 2);
  var range = sheet.getRange(startRow, 1, rows.length, numCols);
  range.setNumberFormat("@");
  range.setValues(rows);
}

function rewriteSheetWithoutEvent(sheet, eventIdColIndex, eventId, extraRows, numCols) {
  var allRows = readAllRows(sheet);
  var kept = [];
  for (var i = 0; i < allRows.length; i++) {
    if (String(allRows[i][eventIdColIndex]) !== String(eventId)) {
      kept.push(allRows[i]);
    }
  }
  if (extraRows && extraRows.length > 0) {
    for (var j = 0; j < extraRows.length; j++) {
      kept.push(extraRows[j]);
    }
  }

  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, numCols).clearContent();
  }
  if (kept.length > 0) {
    var range = sheet.getRange(2, 1, kept.length, numCols);
    range.setNumberFormat("@");
    range.setValues(kept);
  }
}

function mapEventRow(row, completedDrawCount) {
  return {
    eventId: String(row[0]),
    organizerId: String(row[1]),
    eventName: String(row[2]),
    eventSlug: String(row[3]),
    description: String(row[4] || ""),
    eventDate: String(row[5] || ""),
    status: String(row[6] || "draft"),
    participantCount: Number(row[7] || 0),
    verificationEnabled: String(row[8]) !== "false",
    completedDrawCount: completedDrawCount || 0,
    createdAt: String(row[9] || ""),
    updatedAt: String(row[10] || ""),
  };
}

function findEventRow(eventsRows, eventId) {
  for (var i = 0; i < eventsRows.length; i++) {
    if (String(eventsRows[i][0]) === String(eventId)) {
      return { index: i, sheetRow: i + 2, row: eventsRows[i] };
    }
  }
  return null;
}

function findEventBySlugRow(eventsRows, slug) {
  for (var i = 0; i < eventsRows.length; i++) {
    if (String(eventsRows[i][3]) === String(slug)) {
      return { index: i, sheetRow: i + 2, row: eventsRows[i] };
    }
  }
  return null;
}

function assertEventOwner(foundEvent, organizerId) {
  if (!foundEvent) {
    throw createAppError("NOT_FOUND", "Event not found.", 404);
  }
  if (String(foundEvent.row[1]) !== String(organizerId)) {
    throw createAppError("FORBIDDEN", "You do not own this event.", 403);
  }
}

function countCompletedDrawsByEvent(assignmentsRows) {
  var counts = {};
  for (var i = 0; i < assignmentsRows.length; i++) {
    var evId = String(assignmentsRows[i][1]);
    var status = String(assignmentsRows[i][4]);
    if (status === "completed") {
      counts[evId] = (counts[evId] || 0) + 1;
    }
  }
  return counts;
}

/* ---------- Action Handlers ---------- */

function handleUpsertOrganizer(data) {
  var sheet = getSheetOrThrow("Organizers");
  var rows = readAllRows(sheet);
  var now = new Date().toISOString();

  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1]) === String(data.googleSubjectId)) {
      var organizerId = String(rows[i][0]);
      var updatedRow = [
        organizerId,
        String(data.googleSubjectId),
        sanitizeSheetText(data.email),
        sanitizeSheetText(data.displayName),
        String(rows[i][4] || now),
      ];
      sheet
        .getRange(i + 2, 1, 1, 5)
        .setNumberFormat("@")
        .setValues([updatedRow]);
      return {
        organizerId: organizerId,
        googleSubjectId: String(data.googleSubjectId),
        email: String(data.email),
        displayName: String(data.displayName),
      };
    }
  }

  var newId = "org_" + Utilities.getUuid().replace(/-/g, "").slice(0, 20);
  var newRow = [
    newId,
    String(data.googleSubjectId),
    sanitizeSheetText(data.email),
    sanitizeSheetText(data.displayName),
    now,
  ];
  appendRowsPlainText(sheet, [newRow], 5);

  return {
    organizerId: newId,
    googleSubjectId: String(data.googleSubjectId),
    email: String(data.email),
    displayName: String(data.displayName),
  };
}

function handleListOrganizerEvents(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var assignmentsSheet = getSheetOrThrow("Assignments");
  var eventRows = readAllRows(eventsSheet);
  var assignmentRows = readAllRows(assignmentsSheet);
  var completedCounts = countCompletedDrawsByEvent(assignmentRows);

  var events = [];
  for (var i = 0; i < eventRows.length; i++) {
    if (String(eventRows[i][1]) === String(data.organizerId)) {
      var evId = String(eventRows[i][0]);
      events.push(mapEventRow(eventRows[i], completedCounts[evId] || 0));
    }
  }

  events.sort(function (a, b) {
    return b.createdAt.localeCompare(a.createdAt);
  });

  return { events: events };
}

function handleCreateEvent(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var appearanceSheet = getSheetOrThrow("Appearance");
  var now = new Date().toISOString();

  var eventRow = [
    String(data.eventId),
    String(data.organizerId),
    sanitizeSheetText(data.eventName),
    String(data.eventSlug),
    sanitizeSheetText(data.description || ""),
    String(data.eventDate || ""),
    "draft",
    "0",
    data.verificationEnabled === false ? "false" : "true",
    now,
    now,
  ];

  var appearanceRow = [
    String(data.appearanceId),
    String(data.eventId),
    String(data.themePreset || "minimal"),
    JSON.stringify(data.themeConfig || {}),
    JSON.stringify(data.textConfig || {}),
    now,
  ];

  appendRowsPlainText(eventsSheet, [eventRow], 11);
  appendRowsPlainText(appearanceSheet, [appearanceRow], 6);

  return {
    event: mapEventRow(eventRow, 0),
    appearance: {
      appearanceId: String(data.appearanceId),
      eventId: String(data.eventId),
      themePreset: String(data.themePreset || "minimal"),
      themeConfig: data.themeConfig,
      textConfig: data.textConfig,
      updatedAt: now,
    },
  };
}

function handleGetOrganizerEvent(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");
  var assignmentsSheet = getSheetOrThrow("Assignments");
  var appearanceSheet = getSheetOrThrow("Appearance");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  var participantRows = readAllRows(participantsSheet);
  var assignmentRows = readAllRows(assignmentsSheet);
  var appearanceRows = readAllRows(appearanceSheet);

  var drawnMap = {};
  var completedCount = 0;
  for (var a = 0; a < assignmentRows.length; a++) {
    if (String(assignmentRows[a][1]) === String(data.eventId)) {
      if (String(assignmentRows[a][4]) === "completed") {
        drawnMap[String(assignmentRows[a][2])] = String(assignmentRows[a][5] || "");
        completedCount++;
      }
    }
  }

  var participants = [];
  for (var p = 0; p < participantRows.length; p++) {
    if (String(participantRows[p][1]) === String(data.eventId)) {
      var pid = String(participantRows[p][0]);
      participants.push({
        participantId: pid,
        eventId: String(participantRows[p][1]),
        name: String(participantRows[p][2]),
        identifier: String(participantRows[p][3] || ""),
        hasDrawn: Boolean(drawnMap[pid]),
        drawnAt: drawnMap[pid] || "",
        createdAt: String(participantRows[p][5] || ""),
      });
    }
  }

  var appearance = null;
  for (var ap = 0; ap < appearanceRows.length; ap++) {
    if (String(appearanceRows[ap][1]) === String(data.eventId)) {
      appearance = {
        appearanceId: String(appearanceRows[ap][0]),
        eventId: String(appearanceRows[ap][1]),
        themePreset: String(appearanceRows[ap][2]),
        themeConfig: JSON.parse(String(appearanceRows[ap][3] || "{}")),
        textConfig: JSON.parse(String(appearanceRows[ap][4] || "{}")),
        updatedAt: String(appearanceRows[ap][5] || ""),
      };
      break;
    }
  }

  return {
    event: mapEventRow(found.row, completedCount),
    appearance: appearance,
    participants: participants,
  };
}

function handleUpdateEventDetails(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  var now = new Date().toISOString();
  var updated = found.row.slice();
  updated[2] = sanitizeSheetText(data.eventName);
  updated[4] = sanitizeSheetText(data.description || "");
  updated[5] = String(data.eventDate || "");
  updated[8] = data.verificationEnabled === false ? "false" : "true";
  updated[10] = now;

  eventsSheet
    .getRange(found.sheetRow, 1, 1, 11)
    .setNumberFormat("@")
    .setValues([updated]);

  var assignmentsSheet = getSheetOrThrow("Assignments");
  var completedCounts = countCompletedDrawsByEvent(readAllRows(assignmentsSheet));

  return {
    event: mapEventRow(updated, completedCounts[String(data.eventId)] || 0),
  };
}

function handleReplaceParticipants(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  if (String(found.row[6]) !== "draft") {
    throw createAppError(
      "EVENT_LOCKED",
      "Participants can only be modified while the event is in draft state.",
      409
    );
  }

  var now = new Date().toISOString();
  var newRows = [];
  var outputParticipants = [];

  for (var i = 0; i < data.participants.length; i++) {
    var p = data.participants[i];
    newRows.push([
      String(p.participantId),
      String(data.eventId),
      sanitizeSheetText(p.name),
      sanitizeSheetText(p.identifier || ""),
      String(p.accessCodeHash || ""),
      now,
    ]);
    outputParticipants.push({
      participantId: String(p.participantId),
      eventId: String(data.eventId),
      name: String(p.name),
      identifier: String(p.identifier || ""),
      hasDrawn: false,
      createdAt: now,
    });
  }

  rewriteSheetWithoutEvent(participantsSheet, 1, data.eventId, newRows, 6);

  var updatedEvent = found.row.slice();
  updatedEvent[7] = String(newRows.length);
  updatedEvent[10] = now;
  eventsSheet
    .getRange(found.sheetRow, 1, 1, 11)
    .setNumberFormat("@")
    .setValues([updatedEvent]);

  return {
    participants: outputParticipants,
    participantCount: newRows.length,
  };
}

function handleUpdateParticipant(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  if (String(found.row[6]) !== "draft") {
    throw createAppError(
      "EVENT_LOCKED",
      "Participants can only be edited while the event is in draft state.",
      409
    );
  }

  var participantRows = readAllRows(participantsSheet);
  var targetIndex = -1;
  for (var i = 0; i < participantRows.length; i++) {
    if (
      String(participantRows[i][0]) === String(data.participantId) &&
      String(participantRows[i][1]) === String(data.eventId)
    ) {
      targetIndex = i;
      break;
    }
  }

  if (targetIndex === -1) {
    throw createAppError("NOT_FOUND", "Participant not found in this event.", 404);
  }

  var nextNameKey = sanitizeSheetText(data.name).toLowerCase();
  var nextIdKey = sanitizeSheetText(data.identifier || "").toLowerCase();
  for (var j = 0; j < participantRows.length; j++) {
    if (j === targetIndex || String(participantRows[j][1]) !== String(data.eventId)) {
      continue;
    }
    if (
      String(participantRows[j][2]).toLowerCase() === nextNameKey &&
      String(participantRows[j][3] || "").toLowerCase() === nextIdKey
    ) {
      throw createAppError(
        "DUPLICATE_PARTICIPANT",
        "Another participant with that exact name and identifier already exists.",
        409
      );
    }
  }

  var row = participantRows[targetIndex].slice();
  row[2] = sanitizeSheetText(data.name);
  row[3] = sanitizeSheetText(data.identifier || "");
  if (data.accessCodeHash) {
    row[4] = String(data.accessCodeHash);
  }

  participantsSheet
    .getRange(targetIndex + 2, 1, 1, 6)
    .setNumberFormat("@")
    .setValues([row]);

  return {
    participant: {
      participantId: String(row[0]),
      eventId: String(row[1]),
      name: String(row[2]),
      identifier: String(row[3] || ""),
      hasDrawn: false,
      createdAt: String(row[5] || ""),
    },
  };
}

function handleDeleteParticipant(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  if (String(found.row[6]) !== "draft") {
    throw createAppError(
      "EVENT_LOCKED",
      "Participants can only be removed while the event is in draft state.",
      409
    );
  }

  var allRows = readAllRows(participantsSheet);
  var kept = [];
  var eventRemaining = 0;
  var deleted = false;

  for (var i = 0; i < allRows.length; i++) {
    var isTarget =
      String(allRows[i][0]) === String(data.participantId) &&
      String(allRows[i][1]) === String(data.eventId);
    if (isTarget) {
      deleted = true;
      continue;
    }
    kept.push(allRows[i]);
    if (String(allRows[i][1]) === String(data.eventId)) {
      eventRemaining++;
    }
  }

  if (!deleted) {
    throw createAppError("NOT_FOUND", "Participant not found.", 404);
  }

  var lastRow = participantsSheet.getLastRow();
  if (lastRow > 1) {
    participantsSheet.getRange(2, 1, lastRow - 1, 6).clearContent();
  }
  if (kept.length > 0) {
    participantsSheet
      .getRange(2, 1, kept.length, 6)
      .setNumberFormat("@")
      .setValues(kept);
  }

  var now = new Date().toISOString();
  var updatedEvent = found.row.slice();
  updatedEvent[7] = String(eventRemaining);
  updatedEvent[10] = now;
  eventsSheet
    .getRange(found.sheetRow, 1, 1, 11)
    .setNumberFormat("@")
    .setValues([updatedEvent]);

  return { participantCount: eventRemaining };
}

function handleUpdateParticipantAccessCode(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  var participantRows = readAllRows(participantsSheet);
  for (var i = 0; i < participantRows.length; i++) {
    if (
      String(participantRows[i][0]) === String(data.participantId) &&
      String(participantRows[i][1]) === String(data.eventId)
    ) {
      var updated = participantRows[i].slice();
      updated[4] = String(data.accessCodeHash);
      participantsSheet
        .getRange(i + 2, 1, 1, 6)
        .setNumberFormat("@")
        .setValues([updated]);
      return { updated: true };
    }
  }

  throw createAppError("NOT_FOUND", "Participant not found.", 404);
}

function handleUpdateAppearance(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var appearanceSheet = getSheetOrThrow("Appearance");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  var now = new Date().toISOString();
  var appearanceRows = readAllRows(appearanceSheet);

  for (var i = 0; i < appearanceRows.length; i++) {
    if (String(appearanceRows[i][1]) === String(data.eventId)) {
      var updated = [
        String(appearanceRows[i][0]),
        String(data.eventId),
        String(data.themePreset),
        JSON.stringify(data.themeConfig),
        JSON.stringify(data.textConfig),
        now,
      ];
      appearanceSheet
        .getRange(i + 2, 1, 1, 6)
        .setNumberFormat("@")
        .setValues([updated]);

      return {
        eventSlug: String(found.row[3]),
        appearance: {
          appearanceId: String(updated[0]),
          eventId: String(data.eventId),
          themePreset: String(data.themePreset),
          themeConfig: data.themeConfig,
          textConfig: data.textConfig,
          updatedAt: now,
        },
      };
    }
  }

  var newAppId = "app_" + Utilities.getUuid().replace(/-/g, "").slice(0, 20);
  var newRow = [
    newAppId,
    String(data.eventId),
    String(data.themePreset),
    JSON.stringify(data.themeConfig),
    JSON.stringify(data.textConfig),
    now,
  ];
  appendRowsPlainText(appearanceSheet, [newRow], 6);

  return {
    eventSlug: String(found.row[3]),
    appearance: {
      appearanceId: newAppId,
      eventId: String(data.eventId),
      themePreset: String(data.themePreset),
      themeConfig: data.themeConfig,
      textConfig: data.textConfig,
      updatedAt: now,
    },
  };
}

function handlePublishEvent(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");
  var assignmentsSheet = getSheetOrThrow("Assignments");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  if (String(found.row[6]) !== "draft") {
    throw createAppError(
      "ALREADY_PUBLISHED",
      "Only draft events can be published. Reset the event first to regenerate assignments.",
      409
    );
  }

  var participantRows = readAllRows(participantsSheet);
  var participantIds = [];
  for (var p = 0; p < participantRows.length; p++) {
    if (String(participantRows[p][1]) === String(data.eventId)) {
      participantIds.push(String(participantRows[p][0]));
    }
  }

  validateDerangementBackend(participantIds, data.assignments);

  // Staged write: prepare rows, remove any partial prior assignments for eventId, write batch, flush, and verify.
  var newAssignmentRows = [];
  for (var i = 0; i < data.assignments.length; i++) {
    var a = data.assignments[i];
    newAssignmentRows.push([
      String(a.assignmentId),
      String(data.eventId),
      String(a.giverId),
      String(a.recipientId),
      "pending",
      "",
      "",
    ]);
  }

  rewriteSheetWithoutEvent(
    assignmentsSheet,
    1,
    data.eventId,
    newAssignmentRows,
    7
  );
  SpreadsheetApp.flush();

  // Recovery check: re-read Assignments to verify complete storage before activating event
  var verifyRows = readAllRows(assignmentsSheet);
  var persistedPairs = [];
  for (var v = 0; v < verifyRows.length; v++) {
    if (String(verifyRows[v][1]) === String(data.eventId)) {
      persistedPairs.push({
        assignmentId: String(verifyRows[v][0]),
        giverId: String(verifyRows[v][2]),
        recipientId: String(verifyRows[v][3]),
      });
    }
  }

  try {
    validateDerangementBackend(participantIds, persistedPairs);
  } catch (verifyErr) {
    // Roll back partial assignment writes so the event remains safely in draft
    rewriteSheetWithoutEvent(assignmentsSheet, 1, data.eventId, [], 7);
    SpreadsheetApp.flush();
    throw createAppError(
      "STAGED_WRITE_FAILED",
      "Assignment verification failed during publish; rolled back safely to draft.",
      500
    );
  }

  var now = new Date().toISOString();
  var updatedEvent = found.row.slice();
  updatedEvent[6] = "active";
  updatedEvent[7] = String(participantIds.length);
  updatedEvent[10] = now;
  eventsSheet
    .getRange(found.sheetRow, 1, 1, 11)
    .setNumberFormat("@")
    .setValues([updatedEvent]);

  return { event: mapEventRow(updatedEvent, 0) };
}

function handleSetEventStatus(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var assignmentsSheet = getSheetOrThrow("Assignments");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  var currentStatus = String(found.row[6]);
  var targetStatus = String(data.status);

  if (targetStatus !== "active" && targetStatus !== "closed") {
    throw createAppError("INVALID_STATUS", "Invalid target event status.", 400);
  }
  if (currentStatus === "draft") {
    throw createAppError(
      "EVENT_NOT_PUBLISHED",
      "Draft events must be published before they can be closed or reopened.",
      409
    );
  }

  var now = new Date().toISOString();
  var updated = found.row.slice();
  updated[6] = targetStatus;
  updated[10] = now;

  eventsSheet
    .getRange(found.sheetRow, 1, 1, 11)
    .setNumberFormat("@")
    .setValues([updated]);

  var completedCounts = countCompletedDrawsByEvent(readAllRows(assignmentsSheet));
  return {
    event: mapEventRow(updated, completedCounts[String(data.eventId)] || 0),
  };
}

function handleResetEvent(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var assignmentsSheet = getSheetOrThrow("Assignments");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  rewriteSheetWithoutEvent(assignmentsSheet, 1, data.eventId, [], 7);

  var now = new Date().toISOString();
  var updated = found.row.slice();
  updated[6] = "draft";
  updated[10] = now;
  eventsSheet
    .getRange(found.sheetRow, 1, 1, 11)
    .setNumberFormat("@")
    .setValues([updated]);

  return { event: mapEventRow(updated, 0) };
}

function handleDeleteEvent(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");
  var assignmentsSheet = getSheetOrThrow("Assignments");
  var appearanceSheet = getSheetOrThrow("Appearance");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  var eventSlug = String(found.row[3]);

  rewriteSheetWithoutEvent(assignmentsSheet, 1, data.eventId, [], 7);
  rewriteSheetWithoutEvent(participantsSheet, 1, data.eventId, [], 6);
  rewriteSheetWithoutEvent(appearanceSheet, 1, data.eventId, [], 6);
  rewriteSheetWithoutEvent(eventsSheet, 0, data.eventId, [], 11);

  return { deleted: true, eventSlug: eventSlug };
}

function handleGetEventResults(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");
  var assignmentsSheet = getSheetOrThrow("Assignments");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventRow(eventRows, data.eventId);
  assertEventOwner(found, data.organizerId);

  var participantRows = readAllRows(participantsSheet);
  var participantMap = {};
  for (var p = 0; p < participantRows.length; p++) {
    if (String(participantRows[p][1]) === String(data.eventId)) {
      participantMap[String(participantRows[p][0])] = {
        name: String(participantRows[p][2]),
        identifier: String(participantRows[p][3] || ""),
      };
    }
  }

  var assignmentRows = readAllRows(assignmentsSheet);
  var results = [];
  var completedCount = 0;

  for (var a = 0; a < assignmentRows.length; a++) {
    if (String(assignmentRows[a][1]) === String(data.eventId)) {
      var giverId = String(assignmentRows[a][2]);
      var recipientId = String(assignmentRows[a][3]);
      var status = String(assignmentRows[a][4]) === "completed" ? "completed" : "pending";
      var giver = participantMap[giverId] || { name: "Unknown", identifier: "" };
      var recipient = participantMap[recipientId] || { name: "Unknown", identifier: "" };

      if (status === "completed") {
        completedCount++;
      }

      // Pending assignments stay hidden until the participant completes the draw
      results.push({
        assignmentId: String(assignmentRows[a][0]),
        eventId: String(data.eventId),
        giverId: giverId,
        giverName: giver.name,
        giverIdentifier: giver.identifier,
        recipientName: status === "completed" ? recipient.name : null,
        recipientIdentifier: status === "completed" ? recipient.identifier : null,
        status: status,
        drawnAt: status === "completed" ? String(assignmentRows[a][5] || "") : "",
      });
    }
  }

  results.sort(function (x, y) {
    return x.giverName.localeCompare(y.giverName);
  });

  return {
    event: mapEventRow(found.row, completedCount),
    results: results,
  };
}

/* ---------- Participant Public Handlers ---------- */

function handleGetPublicEventBySlug(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var appearanceSheet = getSheetOrThrow("Appearance");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventBySlugRow(eventRows, data.slug);
  if (!found) {
    throw createAppError("NOT_FOUND", "Draw event not found.", 404);
  }

  var ev = mapEventRow(found.row, 0);
  var appearanceRows = readAllRows(appearanceSheet);
  var themePreset = "minimal";
  var themeConfig = {};
  var textConfig = {};

  for (var i = 0; i < appearanceRows.length; i++) {
    if (String(appearanceRows[i][1]) === ev.eventId) {
      themePreset = String(appearanceRows[i][2] || "minimal");
      themeConfig = JSON.parse(String(appearanceRows[i][3] || "{}"));
      textConfig = JSON.parse(String(appearanceRows[i][4] || "{}"));
      break;
    }
  }

  return {
    eventId: ev.eventId,
    eventName: ev.eventName,
    eventSlug: ev.eventSlug,
    description: ev.description,
    eventDate: ev.eventDate,
    status: ev.status,
    participantCount: ev.participantCount,
    verificationEnabled: ev.verificationEnabled,
    appearance: {
      themePreset: themePreset,
      themeConfig: themeConfig,
      textConfig: textConfig,
    },
  };
}

function handleSearchParticipants(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");
  var assignmentsSheet = getSheetOrThrow("Assignments");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventBySlugRow(eventRows, data.slug);
  if (!found) {
    throw createAppError("NOT_FOUND", "Draw event not found.", 404);
  }

  var eventId = String(found.row[0]);
  var status = String(found.row[6]);
  if (status !== "active") {
    return { eventId: eventId, participants: [] };
  }

  var query = String(data.query || "").trim().toLowerCase();
  if (!query) {
    return { eventId: eventId, participants: [] };
  }

  var limit = Math.min(Math.max(Number(data.limit || 10), 1), 15);
  var assignmentRows = readAllRows(assignmentsSheet);
  var drawnMap = {};
  for (var a = 0; a < assignmentRows.length; a++) {
    if (
      String(assignmentRows[a][1]) === eventId &&
      String(assignmentRows[a][4]) === "completed"
    ) {
      drawnMap[String(assignmentRows[a][2])] = true;
    }
  }

  var participantRows = readAllRows(participantsSheet);
  var matches = [];

  for (var p = 0; p < participantRows.length; p++) {
    if (String(participantRows[p][1]) !== eventId) continue;
    var name = String(participantRows[p][2]);
    var identifier = String(participantRows[p][3] || "");
    if (
      name.toLowerCase().indexOf(query) !== -1 ||
      (identifier && identifier.toLowerCase().indexOf(query) !== -1)
    ) {
      var pid = String(participantRows[p][0]);
      matches.push({
        participantId: pid,
        name: name,
        identifier: identifier,
        hasDrawn: Boolean(drawnMap[pid]),
      });
      if (matches.length >= limit) break;
    }
  }

  return { eventId: eventId, participants: matches };
}

function handleGetParticipantForDraw(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");
  var assignmentsSheet = getSheetOrThrow("Assignments");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventBySlugRow(eventRows, data.slug);
  if (!found) {
    throw createAppError("NOT_FOUND", "Draw event not found.", 404);
  }

  var eventId = String(found.row[0]);
  var status = String(found.row[6]);
  var verificationEnabled = String(found.row[8]) !== "false";

  var participantRows = readAllRows(participantsSheet);
  var foundParticipant = null;
  for (var p = 0; p < participantRows.length; p++) {
    if (
      String(participantRows[p][0]) === String(data.participantId) &&
      String(participantRows[p][1]) === eventId
    ) {
      foundParticipant = participantRows[p];
      break;
    }
  }

  if (!foundParticipant) {
    throw createAppError(
      "NOT_FOUND",
      "Participant is not registered for this event.",
      404
    );
  }

  var assignmentRows = readAllRows(assignmentsSheet);
  var hasDrawn = false;
  var assignmentId = "";
  var drawnAt = "";
  for (var a = 0; a < assignmentRows.length; a++) {
    if (
      String(assignmentRows[a][1]) === eventId &&
      String(assignmentRows[a][2]) === String(data.participantId)
    ) {
      assignmentId = String(assignmentRows[a][0] || "");
      hasDrawn = String(assignmentRows[a][4]) === "completed";
      drawnAt = hasDrawn ? String(assignmentRows[a][5] || "") : "";
      break;
    }
  }

  var cache = CacheService.getScriptCache();
  var lockKey = "draw_lock_" + eventId + "_" + String(foundParticipant[0]);
  var failCount = Number(cache.get(lockKey) || "0");
  var lockedOut = verificationEnabled && failCount >= 8;

  return {
    eventId: eventId,
    status: status,
    verificationEnabled: verificationEnabled,
    participantId: String(foundParticipant[0]),
    participantName: String(foundParticipant[2] || ""),
    participantIdentifier: String(foundParticipant[3] || ""),
    accessCodeHash: String(foundParticipant[4] || ""),
    hasDrawn: hasDrawn,
    assignmentId: assignmentId,
    drawnAt: drawnAt,
    lockedOut: lockedOut,
    retryAfterSeconds: lockedOut ? 900 : 0,
  };
}

function handleRecordFailedDrawAttempt(data) {
  var cache = CacheService.getScriptCache();
  var lockKey = "draw_lock_" + String(data.eventId || "") + "_" + String(data.participantId || "");
  var current = Number(cache.get(lockKey) || "0");
  var next = current + 1;
  cache.put(lockKey, String(next), 900);
  return { failedAttempts: next, lockedOut: next >= 8 };
}

function handleClearFailedDrawAttempts(data) {
  var cache = CacheService.getScriptCache();
  var lockKey = "draw_lock_" + String(data.eventId || "") + "_" + String(data.participantId || "");
  cache.remove(lockKey);
  return { cleared: true };
}

function handleCompleteDraw(data) {
  var eventsSheet = getSheetOrThrow("Events");
  var participantsSheet = getSheetOrThrow("Participants");
  var assignmentsSheet = getSheetOrThrow("Assignments");

  var eventRows = readAllRows(eventsSheet);
  var found = findEventBySlugRow(eventRows, data.slug);
  if (!found) {
    throw createAppError("NOT_FOUND", "Draw event not found.", 404);
  }

  var eventId = String(found.row[0]);
  var eventStatus = String(found.row[6]);

  if (eventStatus !== "active") {
    throw createAppError(
      "EVENT_NOT_ACTIVE",
      eventStatus === "closed"
        ? "This draw event has been closed."
        : "This draw event is not active yet.",
      409
    );
  }

  var participantRows = readAllRows(participantsSheet);
  var participantMap = {};
  for (var p = 0; p < participantRows.length; p++) {
    if (String(participantRows[p][1]) === eventId) {
      participantMap[String(participantRows[p][0])] = {
        name: String(participantRows[p][2]),
        identifier: String(participantRows[p][3] || ""),
      };
    }
  }

  if (!participantMap[String(data.participantId)]) {
    throw createAppError(
      "NOT_FOUND",
      "Participant is not registered for this event.",
      404
    );
  }

  var assignmentRows = readAllRows(assignmentsSheet);
  var targetRowIndex = -1;
  var assignmentRow = null;

  for (var a = 0; a < assignmentRows.length; a++) {
    if (
      String(assignmentRows[a][1]) === eventId &&
      String(assignmentRows[a][2]) === String(data.participantId)
    ) {
      targetRowIndex = a;
      assignmentRow = assignmentRows[a];
      break;
    }
  }

  if (!assignmentRow) {
    throw createAppError(
      "ASSIGNMENT_MISSING",
      "No assignment record found for this participant.",
      500
    );
  }

  var recipientId = String(assignmentRow[3]);
  var recipient = participantMap[recipientId];
  if (!recipient) {
    throw createAppError(
      "RECIPIENT_MISSING",
      "Assigned recipient record not found.",
      500
    );
  }

  var currentStatus = String(assignmentRow[4]);
  var existingRequestId = String(assignmentRow[6] || "");

  if (currentStatus === "completed") {
    if (
      (data.expectedAssignmentId &&
        String(assignmentRow[0]) !== String(data.expectedAssignmentId)) ||
      (data.expectedDrawnAt &&
        String(assignmentRow[5] || "") !== String(data.expectedDrawnAt))
    ) {
      throw createAppError(
        "RECOVERY_TOKEN_INVALID",
        "Your saved draw session is no longer valid for this event.",
        403
      );
    }

    // Idempotent network retry of the exact same request
    if (data.drawRequestId && existingRequestId === String(data.drawRequestId)) {
      return {
        assignmentId: String(assignmentRow[0]),
        recipientName: recipient.name,
        recipientIdentifier: recipient.identifier,
        drawnAt: String(assignmentRow[5] || ""),
        alreadyDrawn: false,
      };
    }

    if (data.allowExistingRetrieval) {
      return {
        assignmentId: String(assignmentRow[0]),
        recipientName: recipient.name,
        recipientIdentifier: recipient.identifier,
        drawnAt: String(assignmentRow[5] || ""),
        alreadyDrawn: true,
      };
    }

    throw createAppError(
      "ALREADY_DRAWN",
      "You have already completed your draw. To view your result again, open this link in the same browser you originally used, or ask the organizer for a one-time recovery link.",
      403
    );
  }

  if (data.expectedAssignmentId || data.expectedDrawnAt) {
    throw createAppError(
      "RECOVERY_TOKEN_INVALID",
      "Your saved draw session is no longer valid because the event was reset.",
      403
    );
  }

  var now = new Date().toISOString();
  var updatedRow = assignmentRow.slice();
  updatedRow[4] = "completed";
  updatedRow[5] = now;
  updatedRow[6] = String(data.drawRequestId || "");

  assignmentsSheet
    .getRange(targetRowIndex + 2, 1, 1, 7)
    .setNumberFormat("@")
    .setValues([updatedRow]);

  return {
    assignmentId: String(updatedRow[0]),
    recipientName: recipient.name,
    recipientIdentifier: recipient.identifier,
    drawnAt: now,
    alreadyDrawn: false,
  };
}
