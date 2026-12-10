# Blocking `approveGene` for UNVERIFIED genes

**Decision (2026-12-02):** The shadow-sandbox gate keeps letting genes with
`verification.status: UNVERIFIED` (no measured `passRate`) be approved to `ACTIVE`. It only
rejects a reported `passRate` below 1.0.

## Why

- No gene has a recorded eval run yet. Every seed gene and every synthesized candidate is
  UNVERIFIED, so requiring a measured pass rate would make all of them impossible to approve.
- The honesty problem was that unrun evals were reported as 100% passing. That is fixed by
  writing `null` and `UNVERIFIED` instead (PR #97). Approval is a human decision and stays
  available.

## Reconsider when

- Evolver gains a runner that actually executes a gene's `evalScript` and records the result,
  so a VERIFIED status can be earned rather than typed in.

## Status (2026-12-10)

The runner now exists: `EvolverWorkbench#runGeneEval` / `npm run evolver:eval` execute a gene's
`evalScript` with `node --test` and record VERIFIED or FAILED with real counts (see
`docs/EVOLVER_EVALS.md`). The gate now also rejects `FAILED` genes. The decision above still
holds for now: only two seed genes have an `evalScript`, and synthesized candidates get none,
so blocking UNVERIFIED approval would still block almost every gene.
