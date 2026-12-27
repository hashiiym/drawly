import { randomInt } from "crypto";

export interface DerangementPair {
  giverId: string;
  recipientId: string;
}

/**
 * Generates a cryptographically secure random derangement over participant IDs.
 * Every participant gives to one recipient, receives from one giver, and never draws themselves.
 * Uses rejection-sampled Fisher-Yates (uniform over all derangements D_n) with a Sattolo fallback.
 */
export function generateSecureDerangement(
  participantIds: string[]
): DerangementPair[] {
  const n = participantIds.length;
  if (n < 2) {
    throw new Error("At least 2 participants are required to generate a draw.");
  }

  const unique = new Set(participantIds);
  if (unique.size !== n) {
    throw new Error("Participant IDs must be unique.");
  }

  // Rejection sampling over Fisher-Yates shuffles gives a mathematically uniform derangement.
  // Probability of a random permutation being a derangement is ~1/e (~36.8%), so expected attempts ~2.72.
  const MAX_REJECTION_ATTEMPTS = 256;
  for (let attempt = 0; attempt < MAX_REJECTION_ATTEMPTS; attempt++) {
    const shuffled = [...participantIds];
    let hasFixedPoint = false;

    for (let i = n - 1; i > 0; i--) {
      const j = randomInt(0, i + 1);
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    for (let i = 0; i < n; i++) {
      if (shuffled[i] === participantIds[i]) {
        hasFixedPoint = true;
        break;
      }
    }

    if (!hasFixedPoint) {
      const pairs = participantIds.map((giverId, idx) => ({
        giverId,
        recipientId: shuffled[idx],
      }));
      validateDerangement(participantIds, pairs);
      return pairs;
    }
  }

  // Guaranteed O(n) fallback using Sattolo's algorithm (produces a random single-cycle derangement).
  const cycle = [...participantIds];
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(0, i); // strictly < i
    const tmp = cycle[i];
    cycle[i] = cycle[j];
    cycle[j] = tmp;
  }

  const pairs = participantIds.map((giverId, idx) => ({
    giverId,
    recipientId: cycle[idx],
  }));
  validateDerangement(participantIds, pairs);
  return pairs;
}

/**
 * Verifies all invariants of a complete derangement mapping.
 */
export function validateDerangement(
  participantIds: string[],
  pairs: DerangementPair[]
): void {
  const n = participantIds.length;
  if (n < 2) {
    throw new Error("At least 2 participants are required.");
  }
  if (pairs.length !== n) {
    throw new Error(
      `Assignment count (${pairs.length}) does not match participant count (${n}).`
    );
  }

  const participantSet = new Set(participantIds);
  if (participantSet.size !== n) {
    throw new Error("Duplicate participant IDs detected.");
  }

  const givers = new Set<string>();
  const recipients = new Set<string>();

  for (const pair of pairs) {
    if (!participantSet.has(pair.giverId)) {
      throw new Error(`Unknown giver ID in assignment: ${pair.giverId}`);
    }
    if (!participantSet.has(pair.recipientId)) {
      throw new Error(
        `Unknown recipient ID in assignment: ${pair.recipientId}`
      );
    }
    if (pair.giverId === pair.recipientId) {
      throw new Error(`Self-assignment detected for participant ${pair.giverId}`);
    }
    if (givers.has(pair.giverId)) {
      throw new Error(`Duplicate giver detected: ${pair.giverId}`);
    }
    if (recipients.has(pair.recipientId)) {
      throw new Error(`Duplicate recipient detected: ${pair.recipientId}`);
    }
    givers.add(pair.giverId);
    recipients.add(pair.recipientId);
  }

  if (givers.size !== n || recipients.size !== n) {
    throw new Error("Incomplete assignment coverage.");
  }
}
