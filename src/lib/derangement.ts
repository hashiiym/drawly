import { randomInt } from "crypto";

export interface DerangementPair {
  giverId: string;
  recipientId: string;
}

/**
 * Generates a cryptographically secure uniformly random derangement over participant IDs.
 * Every participant gives to one recipient, receives from one giver, and never draws themselves.
 *
 * Uses an unbiased Fisher-Yates shuffle with rejection sampling via Node.js `crypto.randomInt`.
 * Every valid derangement in D_n has an exact probability of 1 / |D_n|, with no cycle bias.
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

  while (true) {
    const shuffled = [...participantIds];
    let hasFixedPoint = false;

    for (let i = n - 1; i > 0; i--) {
      const j = randomInt(0, i + 1);
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;

      // Index i is now final; abort immediately if it maps to itself.
      if (shuffled[i] === participantIds[i]) {
        hasFixedPoint = true;
        break;
      }
    }

    if (!hasFixedPoint && shuffled[0] !== participantIds[0]) {
      const pairs = participantIds.map((giverId, idx) => ({
        giverId,
        recipientId: shuffled[idx],
      }));
      validateDerangement(participantIds, pairs);
      return pairs;
    }
  }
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
