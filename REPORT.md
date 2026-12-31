# A missed arrow switch in a Mitchell

A director can call the final eighth of a session and still leave some partnerships unusually exposed. The traditional recommendation gives a rough number of rounds. It does not quantify the consequences of a missed announcement. ArrowPar asks which rounds to call given a budget, some unavailable rounds and a choice of objective. The operational benefit is a hypothesis. The results below concern the mathematical model.

## Measurement

Each of T sets appears at one table in every round. All R results for the same set are compared. With equal board counts we measure one unit per set. For each unordered pair of partnerships a,b add exactly one of the following per set to C(a,b).

| Relationship | Contribution |
|---|---:|
| Direct opponents | R−1 |
| Same scoring direction at different tables | 1 |
| Opposite directions at different tables | −1 |
| One or both absent | 0 |

A direct result is compared with R−1 others. On each comparison the two partnerships at the table have opposed interests. At the other table one partnership has the same interest and the other the opposite. Thus the two indirect terms cancel in each row. The row sum is R(R−1) across all sets, even after one omitted switch.

Let P = T(2T−1) and Q = Σ C(a,b)² over a < b. The mean is μ = R(R−1)/(2T−1). We report population RMS deviation √(Q/P − μ²), and optimize integer Q since μ and P are constant for the session. This avoids floating point tie breaks. The largest absolute entry is bounded by R(R−1), so even the crude P·600² bound fits exactly in a JS number. Imbalance is an aggregate. Two movements with the same RMS may affect a particular partnership differently.

## Search and replay

1. Generate all combinations of free rounds by size and include all required rounds. For each plan compute Q and W, the largest Q across the original and every one-call omission, either room-wide or at one table. Pins constrain instructions only. We do not model extra switches, persistent errors or multiple mistakes.
2. Planned minimizes (Q,W,number of calls). Robust minimizes (W,Q,number of calls). Count ties on those three components before choosing the lexicographically latest sorted list. Repeat within each size. The reference rule rounds R/8 half up, clips to feasible counts, keeps mandatory rounds and fills from the end. The latest placement is our operational convention. No calls is an unconstrained reference.
3. With zero-based round i, set zero visits stationary position −i and moving position −2i−h modulo T. Here h is one after the even halfway skip, zero otherwise. The moving positions are distinct because 2 is invertible for odd T. For even T the two segments cover different parities without duplication. Opponents are distinct since the moving displacement i+h strictly increases and stays below T.
4. Every other set translates both positions by the same amount. Within each field group unordered pairs by smaller circular distance. Across fields use the signed moving offset modulo T. Add direct and signed indirect contributions on set zero. A bin represents T pairs, except at a half-turn in one field where there are T/2 pairs and each gets twice the contribution. Sum the squared values with these multiplicities.
5. A room miss removes one bit from the mask. Cache the resulting score, including off-plan masks. A single table miss flips four signs per other result on that set. The entries are distinct since every partnership visits a set at most once. Reversing sign s in entry x changes its square by 4−4sx. Rotating the table relabels the matrix, preserving Q. The literal inspector still reconstructs the exact requested table so the user can see who is affected.

For N schedules and at most four calls, search takes O(N(R²+T)) time and O(N+R²+T²) space including the literal cross-check of displayed strategies. The browser runs search in a module worker. Request numbers prevent superseded results from replacing a newer choice. The main thread reconstructs the selected traveller and verifies each selected cell against its set breakdown. CLI replay recomputes all plan fields, allowing absolute RMS differences below 1e−12. It checks consistency only. A valid report can be generated for any input.

## Results and failure cases

- [Movement checks](evidence/core.json) cover every allowed table and round count, 265 layouts. Across 22 published checkpoints the largest absolute deviation was 0.00005354 against a preselected 0.0001 tolerance. At nine tables, one switch yields 1.16464646 versus 1.1647 in print. The final digit differs after rounding. We have no evidence for its cause.
- [Independent Python check](evidence/oracle.json) rotates two lists, builds opposing teams for each pair of results and calculates deviations from the observed mean. Seed 817153 includes 156 trials, 64 even and 73 curtailed. It enumerated 1,208 legal plans and simulated 2,781 room omissions and 22,767 table omissions including references. It checks decisions, counts, ties, frontiers and selected reconstructed matrices. Seven deliberate corruptions failed the independent comparison. Ten CLI report mutations also failed verification.
- Early code reused a histogram when a pinned call was omitted and the reduced mask had no cached score. With three tables, three rounds and mandatory rounds 1 and 2, missing round 2 at table 1 gave Q=134 instead of 102. Each evaluation now owns its histogram. Tests inject the old value to confirm rejection.
- Room-only analysis misses a worst case. Use nine tables, six rounds, budget two and round 5 required. For calls 4 and 5, Q=1494 as planned. Either room miss improves it to at most 1458, yet omitting round 5 at one table raises it to 1498.
- [Benchmark](evidence/bench.json) uses 120 generated sessions, seed 20261231, 5–17 tables and budgets 1–3. Both methods have identical feasible sets. Against the latest eighth, robust improved W in 66 trials and tied in 54. Its planned Q was higher in 41 and it required more calls in 60. With the same number of calls as robust, placing optional calls last still lost on W in 46 trials. Robust and planned selections differed in 57. The rule is feasible by construction so the mathematical optimum cannot lose on W. These counts quantify how often the choice matters on this sample. They cannot estimate error rates at clubs.
- Example of the cost at seven tables and four rounds, budget two with no pins. Calling round 4 gives Q=238 and W=462. Calling rounds 1 and 4 gives Q=W=406. A club expecting accurate execution may prefer the first.
- Linux, Node 24.22.3, AMD EPYC 9V74. Four alternating-order batches after warmup on the same ten 5–9 table instances with budget two gave 57.8–365.1 ms for literal enumeration and 4.46–34.05 ms for compressed search. All selected robust schedules and scores matched. Twelve full 25-table searches over 15,276 plans each had median 173.6 ms and nearest-rank p95 397.8 ms (the maximum). Process peak RSS was 212.0 MiB. Gates are 2,000 ms and 350 MiB. These are single-host observations. Scheduling and garbage collection affect short runs.
- [Browser checks](evidence/browser.txt) used Chromium at 1280, 390 and 320 CSS pixels. Six axe scans across English and Chinese returned no violations. Tested five presets, keyboard navigation, rejected pin combinations, stale-edit notices, two CSV comparisons and seven CLI-verified downloads per viewport. Emulation does not cover physical devices, other engines or human usability.

## Sources

[Bridge NSW director workshop](https://bridgensw.com.au/wp-content/uploads/2025/03/Director-Workshop.pdf) covers the movements. [Preferred table movements](https://bridgensw.com.au/wp-content/uploads/2024/12/Preferred-Table-Movements.pdf) motivates the eighth rule, translated to rounds for equal sets. [Ross Moore, Too many arrow-switches spoil the balance](https://www.asecomputing.com/Downloads/Too%20Many%20Arrow%20Switches%20Spoil%20the%20Balance%2C%20Ross%20Moore.pdf) supplies the MPcomp criterion and Table 1 numerical checks, using odd full movements with zero or one switch. No source documents are bundled.

Original implementation and interface under MIT. Playwright and playwright-core (Apache-2.0), axe-core (MPL-2.0) and optional macOS fsevents (MIT) are development dependencies only. Static files contain no external scripts, player data or trackers.
