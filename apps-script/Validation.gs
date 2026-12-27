/**
 * Drawly — Apps Script Security, Validation & Helpers
 */

var MAX_TIMESTAMP_SKEW_MS = 5 * 60 * 1000; // 5 minutes
var NONCE_CACHE_TTL_SECONDS = 360; // 6 minutes

function sanitizeSheetText(value) {
  var str = value === null || value === undefined ? "" : String(value);
  str = str.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function constantTimeEquals(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] & 0xff;
    hex.push((b < 16 ? "0" : "") + b.toString(16));
  }
  return hex.join("");
}

function verifySignedRequest(bodyObj) {
  var props = PropertiesService.getScriptProperties();
  var rawSecret = props.getProperty("APPS_SCRIPT_HMAC_SECRET");
  var secret = rawSecret ? String(rawSecret).trim() : "";
  if (!secret || secret.length < 16) {
    throw createAppError("MISCONFIGURED", "Apps Script HMAC secret is not set.", 500);
  }

  var action = String(bodyObj.action || "");
  var timestamp = String(bodyObj.timestamp || "");
  var nonce = String(bodyObj.nonce || "");
  var signature = String(bodyObj.signature || "");
  var data = bodyObj.data || {};

  if (!action || !timestamp || !nonce || !signature) {
    throw createAppError("UNAUTHORIZED", "Missing request signature fields.", 401);
  }

  var tsNum = Number(timestamp);
  if (!isFinite(tsNum)) {
    throw createAppError("UNAUTHORIZED", "Invalid request timestamp.", 401);
  }

  var now = Date.now();
  if (Math.abs(now - tsNum) > MAX_TIMESTAMP_SKEW_MS) {
    throw createAppError("UNAUTHORIZED", "Request timestamp expired.", 401);
  }

  var cache = CacheService.getScriptCache();
  var replayKey = "nonce_" + nonce;
  if (cache.get(replayKey)) {
    throw createAppError("REPLAY_DETECTED", "Duplicate request nonce.", 401);
  }

  var message = action + "." + timestamp + "." + nonce + "." + JSON.stringify(data);
  var rawSig = Utilities.computeHmacSha256Signature(message, secret);
  var expectedHex = bytesToHex(rawSig);

  if (!constantTimeEquals(expectedHex, signature.toLowerCase())) {
    throw createAppError("UNAUTHORIZED", "Invalid HMAC signature.", 401);
  }

  cache.put(replayKey, "1", NONCE_CACHE_TTL_SECONDS);
}

function validateDerangementBackend(participantIds, assignments) {
  if (!Array.isArray(participantIds) || participantIds.length < 2) {
    throw createAppError(
      "INVALID_PARTICIPANTS",
      "At least 2 participants are required to publish an event.",
      400
    );
  }
  if (!Array.isArray(assignments) || assignments.length !== participantIds.length) {
    throw createAppError(
      "INVALID_ASSIGNMENTS",
      "Assignments count does not match participant count.",
      400
    );
  }

  var validIds = {};
  for (var i = 0; i < participantIds.length; i++) {
    validIds[participantIds[i]] = true;
  }

  var seenGivers = {};
  var seenRecipients = {};

  for (var j = 0; j < assignments.length; j++) {
    var a = assignments[j];
    if (!a || !a.assignmentId || !a.giverId || !a.recipientId) {
      throw createAppError("INVALID_ASSIGNMENTS", "Incomplete assignment entry.", 400);
    }
    if (!validIds[a.giverId] || !validIds[a.recipientId]) {
      throw createAppError(
        "INVALID_ASSIGNMENTS",
        "Assignment references an unknown or cross-event participant.",
        400
      );
    }
    if (a.giverId === a.recipientId) {
      throw createAppError(
        "INVALID_ASSIGNMENTS",
        "Self-assignment is not permitted.",
        400
      );
    }
    if (seenGivers[a.giverId]) {
      throw createAppError(
        "INVALID_ASSIGNMENTS",
        "Duplicate giver in assignments.",
        400
      );
    }
    if (seenRecipients[a.recipientId]) {
      throw createAppError(
        "INVALID_ASSIGNMENTS",
        "Duplicate recipient in assignments.",
        400
      );
    }
    seenGivers[a.giverId] = true;
    seenRecipients[a.recipientId] = true;
  }

  if (
    Object.keys(seenGivers).length !== participantIds.length ||
    Object.keys(seenRecipients).length !== participantIds.length
  ) {
    throw createAppError(
      "INVALID_ASSIGNMENTS",
      "Assignments do not cover all participants.",
      400
    );
  }
}

function createAppError(code, message, status) {
  var err = new Error(message);
  err.appCode = code || "BACKEND_ERROR";
  err.httpStatus = status || 400;
  return err;
}
