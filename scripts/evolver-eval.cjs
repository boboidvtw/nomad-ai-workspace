#!/usr/bin/env node
// Runs Evolver gene evals for real: `node --test` on each gene's verification.evalScript.
//
//   npm run evolver:eval                      # every gene that has an evalScript, dry run
//   npm run evolver:eval -- GEN_X_001 --write # record results like Studio does
//
// Without --write the genes are read from experience-db (plus the seed genes) and nothing is
// written. With --write the results go into experience-db and the Claude rules and
// ~/.gemini/memory/coding/dynamic_rules.md are re-synced, exactly as Nomad AI Studio does.
// Exit code: 0 when nothing FAILED, 1 when any gene FAILED, 2 on a usage or sync error.
const path = require('path');
const {
  EvolverWorkbench,
  createDefaultGenes,
  loadAndMergeGenesFromDisk,
  resolveEvolverPaths,
} = require('../packages/core');

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const json = args.includes('--json');
  const ids = args.filter((a) => !a.startsWith('--'));
  const repoRoot = path.resolve(__dirname, '..');
  const workbench = write
    ? new EvolverWorkbench({ persistToDisk: true, repoRoot })
    : new EvolverWorkbench({
        repoRoot,
        initialGenes: loadAndMergeGenesFromDisk(
          resolveEvolverPaths().experienceDbGenesDir,
          createDefaultGenes(),
        ),
      });

  const res = await workbench.runGeneEvals(ids.length ? ids : undefined);
  if (!res.success) {
    console.error(`${res.errorCode}: ${res.message}`);
    return 2;
  }
  const { results } = res.data;
  if (json) {
    console.log(JSON.stringify(results, null, 2));
  } else if (results.length === 0) {
    console.log('No gene has an evalScript; nothing to run.');
  } else {
    for (const r of results) {
      const counts = r.total === null ? '-' : `${r.passed}/${r.total}`;
      const reason = r.reason ? `  (${r.reason})` : '';
      console.log(`${r.status.padEnd(10)} ${r.geneId}  ${counts}  ${r.evalScript ?? '-'}${reason}`);
    }
    console.log(write ? 'Results recorded and synced.' : 'Dry run: nothing written (add --write).');
  }
  return results.some((r) => r.status === 'FAILED') ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e);
    process.exit(2);
  },
);
