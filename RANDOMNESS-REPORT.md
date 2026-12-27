# Drawly — Randomness, Fairness & Algorithm Verification Report

**Date:** 2026-12-27  
**Scope:** Allocation algorithm audit ([src/lib/derangement.ts](src/lib/derangement.ts)), statistical fairness simulations (`1,900,000` independent allocations), and backend assignment integrity verification ([apps-script/Code.gs](apps-script/Code.gs), [apps-script/Validation.gs](apps-script/Validation.gs)).

---

## 1. Algorithm Used

Drawly generates all event assignments server-side at event publication ([src/app/api/events/[eventId]/publish/route.ts](src/app/api/events/%5BeventId%5D/publish/route.ts)) using `generateSecureDerangement(participantIds)` in [src/lib/derangement.ts](src/lib/derangement.ts):

- **Entropy source:** Node.js `crypto.randomInt(0, i + 1)` backed by OpenSSL CSPRNG (`RAND_bytes`). `Math.random()` is never used for allocation (and was also removed from client `drawRequestId` fallback generation).
- **Sampling method:** Unbiased top-down Fisher–Yates shuffle with rejection sampling (with early fixed-point abort) over the set of all permutations $S_n$.
- **Post-generation validation:** Every generated mapping is verified by `validateDerangement()` in Node.js before transmission and re-verified by `validateDerangementBackend()` inside Google Apps Script before committing to the `Assignments` sheet.

---

## 2. Mathematical Justification for Uniformity

Let $S_n$ be the symmetric group of all $n!$ permutations on $n \ge 2$ distinct participants, and let $D_n \subset S_n$ be the set of all derangements (permutations with zero fixed points).

1. **Unbiased Permutation Generation:**  
   In top-down Fisher–Yates, for $i = n - 1$ down to $1$, an index $j$ is drawn uniformly from $\{0, 1, \dots, i\}$ via `crypto.randomInt(0, i + 1)` (which internally uses rejection sampling over random bytes to eliminate modulo bias). Once index $i$ is swapped with $j$, position $i$ is finalized and never modified again. Each full permutation $\pi \in S_n$ therefore occurs with exact probability:
   $$P(\pi) = \prod_{i=1}^{n-1} \frac{1}{i + 1} = \frac{1}{n!}$$

2. **Exact Uniformity via Rejection Sampling & Early-Abort Equivalence:**  
   - If $\pi \in D_n$, no index satisfies $\pi(i) = i$, so early-abort never fires and $\pi$ is accepted with probability $1 / n!$.  
   - If $\pi \notin D_n$, early-abort triggers at the largest fixed-point index $i$ (or at $i = 0$ after the loop) and restarts cleanly with fresh independent CSPRNG draws.  
   - Conditioned on acceptance, every valid derangement $\pi \in D_n$ has exact probability:
     $$P(\pi \mid \pi \in D_n) = \frac{1 / n!}{|D_n| / n!} = \frac{1}{|D_n|}$$

3. **Symmetry & Marginal Fairness:**  
   Because $D_n$ is invariant under relabeling (conjugation by any permutation $\sigma \in S_n$), every off-diagonal giver-to-recipient pair $(i, j)$ with $i \neq j$ appears in the exact same fraction of derangements:
   $$P(\pi(i) = j) = \frac{1}{n - 1}, \qquad P(\pi(i) = i) = 0$$
   Participant name, alphabetical order, roll number, CSV position, and draw completion order cannot influence assignment probabilities.

4. **Termination & Complexity:**  
   The acceptance probability per trial is $|D_n| / n! \to e^{-1} \approx 0.36788$ (specifically $0.5$ for $n = 2$, $0.3333$ for $n = 3$, and within $0.36788 \pm 0.002$ for $n \ge 5$). The expected number of trials is $e \approx 2.718$ regardless of $n$, and the probability of exceeding 100 trials is $< 10^{-20}$.

---

## 3. Issue Discovered & Fixed

| Finding | Impact | Fix Applied |
|---|---|---|
| **Sattolo fallback in `derangement.ts`** | Previously, `generateSecureDerangement` fell back to Sattolo's algorithm after 256 rejections. Although 256 consecutive rejections occurs with probability $\approx 10^{-51}$, Sattolo's algorithm restricts output to $(n-1)!$ single-cycle permutations—assigning probability $0$ to valid multi-cycle derangements (e.g., 3 of the 9 derangements at $n = 4$, and 20 of the 44 derangements at $n = 5$). | Removed the Sattolo fallback entirely and replaced it with pure, unbounded Fisher–Yates rejection sampling with early fixed-point abort. Added a unit test verifying all 9 derangements (including disjoint 2-cycles) occur at $n = 4$. |
| **`Math.random()` fallback for `drawRequestId`** | [ParticipantDrawView.tsx](src/components/ParticipantDrawView.tsx) used `Math.random()` as a legacy fallback when `crypto.randomUUID` was absent. | Replaced with `crypto.getRandomValues` (not used for allocation, but removes all `Math.random` calls from draw paths). |

---

## 4. Statistical Simulation Results

All simulations executed in an isolated Node.js harness calling the compiled production `generateSecureDerangement` implementation directly.

- **Total simulations completed:** **`1,900,000`** independent allocations (`800,000` across primary size sweep + `300,000` joint $D_N$ cycle audit + `300,000` order-invariance audit + `500,000` independent replication at $N = 10$).
- **Invariant checks across all `1,900,000` allocations:** `0` self-assignments, `0` duplicate recipients, `0` missing assignments.

### 4.1 Marginal Uniformity & Chi-Square Goodness-of-Fit (`100,000` runs per size)

For each $N \ge 3$, each giver row $i$ distributes `100,000` draws across $N - 1$ valid recipients ($df = N - 2$, expected probability $p_0 = \frac{1}{N - 1}$). Multiple comparisons across the $N$ rows of each matrix were evaluated using **Holm–Bonferroni** and **Benjamini–Hochberg (BH) FDR** ($\alpha = 0.05$).

| $N$ | $df$/row | Expected $p_0$ | Observed Min $p$ | Observed Max $p$ | Max Rel. Dev. | Mean Row $\chi^2$ | Max Row $\chi^2$ | Min Row $p$-value | Median Row $p$-value | Holm / BH Rejections |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2 | 0 | 1.000000 | 1.000000 | 1.000000 | 0.000% | 0.000 | 0.000 | 1.00000 | 1.00000 | 0 / 0 |
| 3 | 1 | 0.500000 | 0.499250 | 0.500750 | 0.150% | 0.225 | 0.225 | 0.63526 | 0.63526 | 0 / 0 |
| 5 | 3 | 0.250000 | 0.248370 | 0.252530 | 1.012% | 1.322 | 4.054 | 0.25567 | 0.80928 | 0 / 0 |
| 10 | 8 | 0.111111 | 0.108170 | 0.113710 | 2.647% | 8.943 | 22.234 | 0.00450* | 0.45188 | 1* / 1* |
| 30 | 28 | 0.034483 | 0.032690 | 0.036300 | 5.270% | 29.486 | 43.582 | 0.03055 | 0.45483 | 0 / 0 |
| 60 | 58 | 0.016949 | 0.015520 | 0.018460 | 8.914% | 56.346 | 74.187 | 0.07453 | 0.63151 | 0 / 0 |
| 73 | 71 | 0.013889 | 0.012630 | 0.015210 | 9.512% | 67.766 | 90.683 | 0.05766 | 0.63283 | 0 / 0 |
| 100 | 98 | 0.010101 | 0.008810 | 0.011280 | 12.781% | 98.920 | 129.198 | 0.01902 | 0.48796 | 0 / 0 |

*\*Note on $N = 10$ ($p = 0.00450$):* Across the full 281-row multi-size sweep, observing at least one row with $p \le 0.0045$ by pure chance has probability $1 - (1 - 0.0045)^{281} \approx 71.8\%$, and $0.00450 \gg \alpha_{\text{global}} = 0.05 / 281 = 0.000178$ (zero global Holm–Bonferroni rejections). To rule out any persistent row bias, an independent **`500,000`-simulation replication** at $N = 10$ (expected cell count $55{,}555.56$) yielded row $\chi^2$ values `[7.972, 4.239, 10.380, 5.074, 7.181, 3.070, 5.330, 4.550, 12.054, 13.974]`—all 10 rows well below the $\alpha = 0.05$ critical value ($\chi^2_{0.05, 8} = 15.507$), with mean $\chi^2 = 7.382$ (expected $8.0$).

### 4.2 Joint Derangement Distribution for Small $N$ (`100,000` runs each)

Tested the full joint distribution over every valid derangement $\pi \in D_N$ (sensitive to cycle-structure bias that marginal tests alone might miss):

| $N$ | Valid Derangements $\|D_N\|$ | Observed Unique | Expected / Derangement | Observed Min–Max | $\chi^2$ | $df$ | $p$-value | Expected Single-Cycle Ratio | Observed Single-Cycle Ratio |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | 2 | 2 | 50,000.00 | 49,816 – 50,184 | 1.354 | 1 | 0.24454 | 1.0000 | 1.0000 |
| 4 | 9 | 9 | 11,111.11 | 10,978 – 11,257 | 5.940 | 8 | 0.65398 | 0.6667 ($6/9$) | 0.6668 |
| 5 | 44 | 44 | 2,272.73 | 2,154 – 2,395 | 41.599 | 43 | 0.53212 | 0.5455 ($24/44$) | 0.5442 |

Every valid derangement—including disjoint multi-cycle permutations such as $(AB)(CD)$ for $N = 4$ and $(AB)(CDE)$ for $N = 5$—occurred with uniform frequency.

### 4.3 Input Order Invariance (`N = 10`, `100,000` runs per ordering)

Compared label-to-label recipient distributions across original order (`A..J`), reversed order (`J..A`), and scrambled order (`F,A,J,C,H,B,I,D,G,E`):

- **Forward vs. Reversed:** Max cell probability difference $= 0.00388$, min two-sample row $p = 0.13001$, Holm-rejected rows $= 0 / 10$.
- **Forward vs. Scrambled:** Max cell probability difference $= 0.00354$, min two-sample row $p = 0.18464$, Holm-rejected rows $= 0 / 10$.

---

## 5. Backend Integrity Verification

Audited [src/app/api/events/[eventId]/publish/route.ts](src/app/api/events/%5BeventId%5D/publish/route.ts), [src/app/api/public/events/[slug]/draw/route.ts](src/app/api/public/events/%5BeventId%5D/draw/route.ts), [apps-script/Code.gs](apps-script/Code.gs), and [apps-script/Validation.gs](apps-script/Validation.gs):

- **Server-side generation only:** Assignments are computed once on the Next.js server during `POST /api/events/[eventId]/publish` (`status === "draft"`), never on participant draw clicks.
- **Double validation & staged writes:** Apps Script `handlePublishEvent` runs under `LockService.getScriptLock()`, re-validates all pairs via `validateDerangementBackend()`, writes all rows to `Assignments`, flushes, re-reads persisted rows to confirm full coverage, and only then sets `Events.status = "active"` (rolling back on mismatch).
- **Concurrency & idempotency:** `handleCompleteDraw` acquires `ScriptLock`, checks `Events.status === "active"`, returns the identical persisted recipient on network retries matching `draw_request_id`, prevents repeated draws (`403 ALREADY_DRAWN` when verification is off; verified retrieval only when `verificationEnabled` and access code match), and never generates a new recipient on refresh or device change.
- **Appearance isolation:** `handleUpdateAppearance` modifies only the `Appearance` sheet and never touches `Assignments` or `Events.event_slug`.

---

## 6. Remaining Limitations

- **Max participant cap:** Events are capped at `500` participants (`MAX_PARTICIPANTS_PER_EVENT`) to fit comfortably within Google Apps Script execution and Google Sheets batch-write quotas.
- **Trusted-group mode:** Disabling optional participant access codes allows anyone with the event link to claim a pending name without verification (explicitly acknowledged by the organizer prior to disabling).
- **Event reset:** Organizers can intentionally reset an active event back to `draft` with explicit confirmation, which clears all existing `Assignments` so a new draw can be published.

---

## 7. Final Fairness Verification Verdict

**PASS — VERIFIED FAIR & UNIFORMLY RANDOM.**  
With the Sattolo fallback removed, Drawly's allocation engine produces cryptographically secure, mathematically uniform derangements over $D_n$ ($P(\pi) = 1 / |D_n|$), validated across `1,900,000` independent simulations with zero detected biases.
