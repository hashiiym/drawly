import test from "node:test";
import assert from "node:assert/strict";

// Ensure secrets are set for crypto tests
process.env.SESSION_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";
process.env.ACCESS_CODE_HASH_SECRET =
  "fedcba9876543210fedcba9876543210fedcba9876543210";
process.env.APPS_SCRIPT_HMAC_SECRET =
  "aaaaaaaaaaaaaaaabbbbbbbbbbbbbbbbcccccccccccccccc";

import {
  generateSecureDerangement,
  validateDerangement,
} from "../src/lib/derangement";
import {
  exportAccessCodesToCsv,
  exportResultsToCsv,
  extractParticipantsFromRows,
  parseParticipantCsv,
} from "../src/lib/csv";
import {
  generateAccessCode,
  generateEventSlug,
  generateOneTimeRecoverySecret,
  getParticipantRecoveryCookieName,
  hashAccessCode,
  hashOneTimeRecoverySecret,
  sealOneTimeRecoveryLinkToken,
  sealParticipantRecoveryToken,
  sealSessionToken,
  signAppsScriptPayload,
  unsealOneTimeRecoveryLinkToken,
  unsealParticipantRecoveryToken,
  unsealSessionToken,
  verifyAccessCodeHash,
  verifyOneTimeRecoverySecret,
} from "../src/lib/crypto";
import {
  getContrastRatio,
  getReadableForeground,
  sanitizeCsvCell,
  validateEventDetails,
  validateHttpsImageUrl,
  validateParticipantsList,
  validateTextConfig,
  validateThemeConfig,
} from "../src/lib/validation";
import { checkRateLimit } from "../src/lib/rate-limit";

test("Derangement works for sizes 2, 3, 10, 60, and 100 with zero self-assignments", () => {
  for (const count of [2, 3, 10, 60, 100]) {
    const ids = Array.from({ length: count }, (_, i) => `prt_${i + 1}`);
    const pairs = generateSecureDerangement(ids);

    assert.equal(pairs.length, count);
    validateDerangement(ids, pairs);

    const recipients = new Set<string>();
    const givers = new Set<string>();
    for (const pair of pairs) {
      assert.notEqual(pair.giverId, pair.recipientId);
      givers.add(pair.giverId);
      recipients.add(pair.recipientId);
    }
    assert.equal(givers.size, count);
    assert.equal(recipients.size, count);
  }
});

test("Derangement rejects fewer than 2 participants", () => {
  assert.throws(() => generateSecureDerangement(["prt_1"]));
  assert.throws(() => generateSecureDerangement([]));
});

test("Derangement samples all 9 derangements for N=4 including disjoint 2-cycles (no Sattolo single-cycle bias)", () => {
  const ids = ["A", "B", "C", "D"];
  const seen = new Set<string>();
  let disjointTwoCycleCount = 0;

  for (let i = 0; i < 400; i++) {
    const pairs = generateSecureDerangement(ids);
    const map = new Map(pairs.map((p) => [p.giverId, p.recipientId]));
    seen.add(ids.map((id) => map.get(id)).join(""));
    const firstRecipient = map.get("A")!;
    if (map.get(firstRecipient) === "A") {
      disjointTwoCycleCount++;
    }
  }

  assert.equal(seen.size, 9);
  assert.ok(disjointTwoCycleCount > 0);
});

test("CSV parsing preserves leading zeros, normalizes whitespace, removes empty rows, and supports Unicode", () => {
  const csv = [
    "name,roll_number",
    "  Muhammed   Hashim ,01",
    "",
    "   ,   ",
    "Arjun,02",
    "Fathima,03",
    "മുഹമ്മദ്,04",
    "José   María,05",
    "Arjun,02", // exact duplicate
  ].join("\n");

  const preview = parseParticipantCsv(csv);
  assert.equal(preview.detectedNameColumn, "name");
  assert.equal(preview.detectedIdentifierColumn, "roll_number");

  const extracted = extractParticipantsFromRows(
    preview.rows,
    preview.detectedNameColumn,
    preview.detectedIdentifierColumn
  );

  assert.equal(extracted.participants.length, 5);
  assert.equal(extracted.duplicatesRemoved, 1);
  assert.equal(extracted.participants[0].name, "Muhammed Hashim");
  assert.equal(extracted.participants[0].identifier, "01");
  assert.equal(extracted.participants[3].name, "മുഹമ്മദ്");
  assert.equal(extracted.participants[4].name, "José María");
});

test("Identical names without identifiers are flagged, and identical names with distinct identifiers are allowed", () => {
  const sameWithoutId = [
    { name: "Arjun", identifier: "" },
    { name: "Arjun", identifier: "" },
  ];
  assert.throws(() => validateParticipantsList(sameWithoutId));

  const sameWithId = [
    { name: "Arjun", identifier: "01" },
    { name: "Arjun", identifier: "02" },
  ];
  const validated = validateParticipantsList(sameWithId);
  assert.equal(validated.length, 2);
});

test("Formula injection is rejected on participant import and neutralized in CSV export", () => {
  assert.throws(() =>
    validateParticipantsList([
      { name: "=CMD|' /C calc'!A0", identifier: "01" },
      { name: "Neha", identifier: "02" },
    ])
  );

  assert.equal(sanitizeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell("+1234"), "'+1234");
  assert.equal(sanitizeCsvCell("-1234"), "'-1234");
  assert.equal(sanitizeCsvCell("@mention"), "'@mention");
  assert.equal(sanitizeCsvCell("Fathima"), "Fathima");

  const csvOut = exportResultsToCsv([
    {
      assignmentId: "asn_1",
      eventId: "evt_1",
      giverId: "p1",
      giverName: "Neha",
      giverIdentifier: "01",
      recipientName: "Adithya",
      recipientIdentifier: "02",
      status: "completed",
      drawnAt: "2026-12-27T10:00:00.000Z",
    },
    {
      assignmentId: "asn_2",
      eventId: "evt_1",
      giverId: "p2",
      giverName: "Adithya",
      giverIdentifier: "02",
      recipientName: null,
      recipientIdentifier: null,
      status: "pending",
      drawnAt: "",
    },
  ]);

  assert.match(csvOut, /"Neha","01","Adithya","02","completed"/);
  assert.match(csvOut, /"Adithya","02","Pending","","pending"/);
});

test("Access code generation and verification work across case and whitespace normalization", () => {
  const code = generateAccessCode();
  assert.equal(code.length, 6);
  const hash = hashAccessCode("evt_1", "prt_1", code);

  assert.equal(verifyAccessCodeHash("evt_1", "prt_1", code, hash), true);
  assert.equal(
    verifyAccessCodeHash("evt_1", "prt_1", ` ${code.toLowerCase()} `, hash),
    true
  );
  assert.equal(verifyAccessCodeHash("evt_1", "prt_2", code, hash), false);
  assert.equal(verifyAccessCodeHash("evt_2", "prt_1", code, hash), false);
  assert.equal(verifyAccessCodeHash("evt_1", "prt_1", "WRONG1", hash), false);
});

test("Organizer session sealing and unsealing rejects tampering and expiry", () => {
  const token = sealSessionToken({
    organizerId: "org_123",
    googleSubjectId: "sub_abc",
    email: "organizer@example.com",
    displayName: "Hashim",
    exp: Date.now() + 60_000,
  });

  const session = unsealSessionToken(token);
  assert.ok(session);
  assert.equal(session.organizerId, "org_123");

  // Tamper with token
  const tampered = token.slice(0, -2) + (token.endsWith("a") ? "b" : "a");
  assert.equal(unsealSessionToken(tampered), null);

  // Expired token
  const expired = sealSessionToken({
    organizerId: "org_123",
    googleSubjectId: "sub_abc",
    email: "organizer@example.com",
    displayName: "Hashim",
    exp: Date.now() - 1000,
  });
  assert.equal(unsealSessionToken(expired), null);
});

test("Participant recovery token is event-scoped, tamper-proof, and expires cleanly", () => {
  const cookieA = getParticipantRecoveryCookieName("event-alpha-1111");
  const cookieB = getParticipantRecoveryCookieName("event-beta-2222");
  assert.notEqual(cookieA, cookieB);
  assert.ok(cookieA.startsWith("drawly_rec_"));

  const token = sealParticipantRecoveryToken({
    eventId: "evt_alpha",
    eventSlug: "event-alpha-1111",
    participantId: "prt_01",
    participantName: "Fathima",
    participantIdentifier: "03",
    assignmentId: "asn_999",
    drawnAt: "2026-12-27T12:00:00.000Z",
    exp: Date.now() + 60_000,
  });

  const valid = unsealParticipantRecoveryToken(token, "event-alpha-1111");
  assert.ok(valid);
  assert.equal(valid.participantId, "prt_01");
  assert.equal(valid.assignmentId, "asn_999");

  // Cross-event slug rejection
  assert.equal(unsealParticipantRecoveryToken(token, "event-beta-2222"), null);

  // Tamper rejection
  const tampered = token.slice(0, -2) + (token.endsWith("a") ? "b" : "a");
  assert.equal(unsealParticipantRecoveryToken(tampered, "event-alpha-1111"), null);

  // Expiry rejection
  const expired = sealParticipantRecoveryToken({
    eventId: "evt_alpha",
    eventSlug: "event-alpha-1111",
    participantId: "prt_01",
    participantName: "Fathima",
    participantIdentifier: "03",
    drawnAt: "2026-12-27T12:00:00.000Z",
    exp: Date.now() - 1000,
  });
  assert.equal(unsealParticipantRecoveryToken(expired, "event-alpha-1111"), null);
});

test("Single-use organizer recovery link token verifies secret hash, isolates events, and rejects reuse", () => {
  const secret = generateOneTimeRecoverySecret();
  const storedHash = hashOneTimeRecoverySecret("evt_1", "prt_7", secret);

  assert.equal(
    verifyOneTimeRecoverySecret("evt_1", "prt_7", secret, storedHash),
    true
  );
  assert.equal(
    verifyOneTimeRecoverySecret("evt_1", "prt_8", secret, storedHash),
    false
  );

  // Consuming rotates the stored hash
  const consumedHash = hashOneTimeRecoverySecret(
    "evt_1",
    "prt_7",
    `CONSUMED:${generateOneTimeRecoverySecret()}`
  );
  assert.equal(
    verifyOneTimeRecoverySecret("evt_1", "prt_7", secret, consumedHash),
    false
  );

  const sealed = sealOneTimeRecoveryLinkToken({
    eventId: "evt_1",
    eventSlug: "my-event-abcd",
    participantId: "prt_7",
    participantName: "Arjun",
    participantIdentifier: "02",
    ownerRef: "org_1",
    oneTimeSecret: secret,
    exp: Date.now() + 60_000,
  });

  const unsealed = unsealOneTimeRecoveryLinkToken(sealed, "my-event-abcd");
  assert.ok(unsealed);
  assert.equal(unsealed.participantId, "prt_7");
  assert.equal(unsealed.oneTimeSecret, secret);

  assert.equal(unsealOneTimeRecoveryLinkToken(sealed, "other-event"), null);
});

test("Appearance validation blocks unsafe URLs and preserves readable contrast", () => {
  assert.throws(() => validateHttpsImageUrl("javascript:alert(1)"));
  assert.throws(() => validateHttpsImageUrl("http://example.com/logo.png"));
  assert.throws(() => validateHttpsImageUrl("data:image/png;base64,AAAA"));
  assert.equal(
    validateHttpsImageUrl("https://cdn.example.com/logo.png"),
    "https://cdn.example.com/logo.png"
  );

  const theme = validateThemeConfig({
    backgroundColor: "#111111",
    primaryColor: "#ffffff",
    textColor: "#ffffff",
    accentColor: "#a3a3a3",
    buttonColor: "#ffffff",
    buttonTextColor: "#111111",
    borderRadius: "md",
    fontFamily: "inter",
    appearance: "dark",
    textAlign: "center",
    logoUrl: "",
  });
  assert.equal(theme.backgroundColor, "#111111");
  assert.equal(theme.showDrawlyPromotion, true);

  const optedOutTheme = validateThemeConfig({
    ...theme,
    showDrawlyPromotion: false,
  });
  assert.equal(optedOutTheme.showDrawlyPromotion, false);

  const ratio = getContrastRatio("#FFFFFF", "#FFFFFF");
  assert.equal(ratio, 1);
  assert.equal(getReadableForeground("#FFFFFF", "#FFFFFF"), "#111111");
  assert.equal(getReadableForeground("#111111", "#111111"), "#FFFFFF");

  const text = validateTextConfig({
    eventTitle: "  Team   Draw  ",
    heading: "Pick a name",
  });
  assert.equal(text.eventTitle, "Team Draw");
});

test("Event details validation, slug generation, HMAC signing, and rate limiting", () => {
  const details = validateEventDetails({
    eventName: "  Winter Draw  ",
    description: "Annual exchange",
    eventDate: "2026-12-31",
    verificationEnabled: true,
  });
  assert.equal(details.eventName, "Winter Draw");

  const slugA = generateEventSlug("Winter Draw");
  const slugB = generateEventSlug("Winter Draw");
  assert.notEqual(slugA, slugB);
  assert.ok(slugA.startsWith("winter-draw-"));

  const sig1 = signAppsScriptPayload("publishEvent", "1000", "nonce1", "{}");
  const sig2 = signAppsScriptPayload("publishEvent", "1000", "nonce2", "{}");
  assert.notEqual(sig1, sig2);
  assert.equal(sig1.length, 64);

  const key = "test-rate-limit-key";
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, false);

  const codesCsv = exportAccessCodesToCsv([
    { participantId: "p1", name: "=Evil", identifier: "01", accessCode: "A7K9M2" },
  ]);
  assert.match(codesCsv, /"'=Evil","01","A7K9M2"/);
});
