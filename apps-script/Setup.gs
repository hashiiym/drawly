/**
 * Drawly — Google Sheets Database Initialization
 * Run initializeDatabase() once from the Apps Script editor after configuring
 * Script Properties: SPREADSHEET_ID and APPS_SCRIPT_HMAC_SECRET.
 */

var SHEET_DEFINITIONS = {
  Organizers: [
    "organizer_id",
    "google_subject_id",
    "email",
    "display_name",
    "created_at",
  ],
  Events: [
    "event_id",
    "organizer_id",
    "event_name",
    "event_slug",
    "description",
    "event_date",
    "status",
    "participant_count",
    "verification_enabled",
    "created_at",
    "updated_at",
  ],
  Participants: [
    "participant_id",
    "event_id",
    "name",
    "identifier",
    "access_code_hash",
    "created_at",
  ],
  Assignments: [
    "assignment_id",
    "event_id",
    "giver_id",
    "recipient_id",
    "status",
    "drawn_at",
    "draw_request_id",
  ],
  Appearance: [
    "appearance_id",
    "event_id",
    "theme_preset",
    "theme_config_json",
    "text_config_json",
    "updated_at",
  ],
};

function getDatabaseSpreadsheet() {
  var props = PropertiesService.getScriptProperties();
  var spreadsheetId = props.getProperty("SPREADSHEET_ID");
  if (spreadsheetId && spreadsheetId.trim() !== "") {
    return SpreadsheetApp.openById(spreadsheetId.trim());
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  throw new Error(
    "SPREADSHEET_ID Script Property is not set and no active spreadsheet was found."
  );
}

function initializeDatabase() {
  var ss = getDatabaseSpreadsheet();
  var sheetNames = Object.keys(SHEET_DEFINITIONS);

  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var headers = SHEET_DEFINITIONS[name];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }

    var existingCols = Math.max(sheet.getLastColumn(), headers.length);
    var firstRow = sheet.getRange(1, 1, 1, existingCols).getValues()[0];
    var isHeaderEmpty = true;
    for (var c = 0; c < headers.length; c++) {
      if (String(firstRow[c] || "").trim() !== "") {
        isHeaderEmpty = false;
        break;
      }
    }

    if (isHeaderEmpty) {
      sheet
        .getRange(1, 1, 1, headers.length)
        .setNumberFormat("@")
        .setValues([headers]);
    } else {
      for (var h = 0; h < headers.length; h++) {
        if (String(firstRow[h] || "").trim() !== headers[h]) {
          throw new Error(
            "Header mismatch in sheet '" +
              name +
              "' at column " +
              (h + 1) +
              ". Expected '" +
              headers[h] +
              "', found '" +
              firstRow[h] +
              "'."
          );
        }
      }
    }

    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }

  // Remove default empty "Sheet1" if all Drawly sheets exist
  var defaultSheet = ss.getSheetByName("Sheet1");
  if (defaultSheet && defaultSheet.getLastRow() === 0 && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }

  SpreadsheetApp.flush();
  return "Drawly Google Sheets database initialized successfully.";
}

/**
 * Safe diagnostic check (never logs secret values).
 * Run from Apps Script editor to verify Script Properties and sheet initialization.
 */
function verifyAppsScriptConfig() {
  var props = PropertiesService.getScriptProperties();
  var hmac = props.getProperty("APPS_SCRIPT_HMAC_SECRET");
  var ssId = props.getProperty("SPREADSHEET_ID");
  var trimmedHmac = hmac ? String(hmac).trim() : "";

  var ss = null;
  var spreadsheetError = null;
  try {
    ss = getDatabaseSpreadsheet();
  } catch (err) {
    spreadsheetError = err && err.message ? err.message : "Spreadsheet error";
  }

  var sheets = {};
  if (ss) {
    var names = Object.keys(SHEET_DEFINITIONS);
    for (var i = 0; i < names.length; i++) {
      var sheet = ss.getSheetByName(names[i]);
      sheets[names[i]] = sheet
        ? { exists: true, rows: sheet.getLastRow() }
        : { exists: false };
    }
  }

  var status = {
    hasHmacSecret: trimmedHmac.length >= 16,
    hmacSecretLength: trimmedHmac.length,
    hasSpreadsheetIdProperty: Boolean(ssId && String(ssId).trim() !== ""),
    spreadsheetAccessible: Boolean(ss),
    spreadsheetError: spreadsheetError,
    sheets: sheets,
  };
  Logger.log(JSON.stringify(status, null, 2));
  return status;
}
