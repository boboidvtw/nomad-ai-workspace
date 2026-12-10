export type ComponentFormSpec = {
    domain?: string | undefined;
    conditionalWorkflow?: boolean | undefined;
    deterministicCheck?: boolean | undefined;
    repeatableCli?: boolean | undefined;
    isolatedSearch?: boolean | undefined;
    heavyContextExploration?: boolean | undefined;
    hardGate?: boolean | undefined;
    preToolIntercept?: boolean | undefined;
    universalInvariant?: boolean | undefined;
    cannotBeTriggeredOnDemand?: boolean | undefined;
    estimatedChars?: number | undefined;
};
export type SurfaceCensus = {
    alwaysOnChars: number;
    skills: string[];
    scripts: string[];
    subagents: string[];
    hooks: string[];
};
export type ContrastiveCandidate = {
    candidateId: string;
    isBase?: boolean | undefined;
    trajectorySummary: string;
    checksPassed?: number | undefined;
    errorsEncountered?: number | undefined;
    alwaysOnCharsDelta?: number | undefined;
};
export type ContrastiveSelectionResult = {
    winnerLabel: string;
    winnerId: string;
    tiedToBase: boolean;
    anonymizedPool: Array<{
        label: string;
        trajectorySummary: string;
        checksPassed: number;
        errorsEncountered: number;
        alwaysOnCharsDelta: number;
    }>;
    promptEnvelope: string;
};
export type DomainExperienceEntry = {
    domain: string;
    taskId: string;
    cue: string;
    lesson: string;
    evidence: string;
    confidence: number;
};
export type EvolverTargetPaths = {
    /**
     * - e.g. ~/.gemini/memory/experience-db/genes/evolver
     */
    experienceDbGenesDir: string;
    /**
     * - e.g. ~/.claude/rules/common/evolver-genes.md
     */
    claudeRulesFile: string;
    /**
     * - e.g. ~/.claude/hooks/evolver-guard-rules.json
     */
    claudeHooksFile: string;
    /**
     * - e.g. ~/.claude/settings.json (read to detect an installed guard hook)
     */
    claudeSettingsFile: string;
    /**
     * - e.g. ~/.claude/reference/evolver (on-demand domain genes)
     */
    claudeReferenceDir: string;
    /**
     * - e.g. ~/Developer/claudecode_project/claude-config
     */
    claudeRepoDir?: string | undefined;
    /**
     * - e.g. ~/.gemini/memory/coding/dynamic_rules.md
     */
    geminiDynamicRulesFile: string;
};
export type GeneMutationType = "RULE" | "HOOK" | "SKILL_PATCH" | "HYBRID";
export type GeneStatus = "PENDING_APPROVAL" | "ACTIVE" | "REVERTED" | "ARCHIVED";
/**
 * Only an eval that actually ran may report numbers; everything else stays UNVERIFIED with null counts.
 */
export type GeneVerification = {
    /**
     * - repo-relative path of an eval that exists, or null
     */
    evalScript: string | null;
    /**
     * - treated as UNVERIFIED when omitted; only the eval runner sets VERIFIED / FAILED
     */
    status?: "FAILED" | "VERIFIED" | "UNVERIFIED" | undefined;
    passRate: number | null;
    regressionPassed: number | null;
    regressionTotal: number | null;
    tokenDelta: number;
    /**
     * - when the last eval that printed a node:test summary finished
     */
    evaluatedAt?: string | null | undefined;
};
export type HarnessGene = {
    geneId: string;
    title: string;
    domain: string;
    sourceEngine: string;
    createdAt: string;
    triggerSymptom: string;
    mutationType: GeneMutationType;
    status: GeneStatus;
    ruleDirective: string;
    /**
     * - where the Claude rule lives; derived from domain when omitted
     */
    scope?: GeneScope | undefined;
    hookGuard: {
        targetTool: string;
        matchRegex: string;
        action: string;
    };
    verification: GeneVerification;
    telemetry: {
        hitCount: number;
        savedErrors: number;
        distilledToWeights: boolean;
    };
    compiledTargets?: {
        experienceDbYaml: string;
        claudeConfigPatch: string;
        geminiConfigPatch: string;
    } | undefined;
};
export type SurgicalPatchItem = {
    patchId: string;
    filePath: string;
    changeType: "M" | "A" | "D";
    worktreeBranch: string;
    status: "PENDING" | "MERGED" | "REJECTED";
    summary: string;
    beforeCode: string;
    afterCode: string;
    diff: {
        lines: Array<{
            type: "equal" | "add" | "del";
            value: string;
            lineA?: number;
            lineB?: number;
        }>;
        stats: {
            added: number;
            deleted: number;
            unchanged: number;
            similarityRatio: number;
        };
    };
};
export type GeneScope = "always" | "on_demand";
export type GeneEvalOptions = {
    exists?: ((p: string) => boolean) | undefined;
    exec?: import("./gene-eval-runner").EvalExec | undefined;
    bin?: string | undefined;
    now?: (() => Date) | undefined;
    timeoutMs?: number | undefined;
};
export type HarnessComponentForm = "SKILL" | "SCRIPT" | "SUBAGENT" | "HOOK" | "ALWAYS_ON_RULE";
/**
 * @typedef {'RULE' | 'HOOK' | 'SKILL_PATCH' | 'HYBRID'} GeneMutationType
 */
/**
 * @typedef {'PENDING_APPROVAL' | 'ACTIVE' | 'REVERTED' | 'ARCHIVED'} GeneStatus
 */
/**
 * Only an eval that actually ran may report numbers; everything else stays UNVERIFIED with null counts.
 * @typedef {Object} GeneVerification
 * @property {string | null} evalScript - repo-relative path of an eval that exists, or null
 * @property {'VERIFIED' | 'FAILED' | 'UNVERIFIED'} [status] - treated as UNVERIFIED when omitted; only the eval runner sets VERIFIED / FAILED
 * @property {number | null} passRate
 * @property {number | null} regressionPassed
 * @property {number | null} regressionTotal
 * @property {number} tokenDelta
 * @property {string | null} [evaluatedAt] - when the last eval that printed a node:test summary finished
 */
/**
 * @typedef {Object} HarnessGene
 * @property {string} geneId
 * @property {string} title
 * @property {string} domain
 * @property {string} sourceEngine
 * @property {string} createdAt
 * @property {string} triggerSymptom
 * @property {GeneMutationType} mutationType
 * @property {GeneStatus} status
 * @property {string} ruleDirective
 * @property {GeneScope} [scope] - where the Claude rule lives; derived from domain when omitted
 * @property {{ targetTool: string, matchRegex: string, action: string }} hookGuard
 * @property {GeneVerification} verification
 * @property {{ hitCount: number, savedErrors: number, distilledToWeights: boolean }} telemetry
 * @property {{ experienceDbYaml: string, claudeConfigPatch: string, geminiConfigPatch: string }} [compiledTargets]
 */
/**
 * @typedef {Object} SurgicalPatchItem
 * @property {string} patchId
 * @property {string} filePath
 * @property {'M' | 'A' | 'D'} changeType
 * @property {string} worktreeBranch
 * @property {'PENDING' | 'MERGED' | 'REJECTED'} status
 * @property {string} summary
 * @property {string} beforeCode
 * @property {string} afterCode
 * @property {{ lines: Array<{ type: 'equal'|'add'|'del', value: string, lineA?: number, lineB?: number }>, stats: { added: number, deleted: number, unchanged: number, similarityRatio: number } }} diff
 */
export const DEFAULT_MAX_TOKEN_DELTA: 120;
export const DEFAULT_ALWAYS_ON_MAX_CHARS: 3000;
export const EVOLVER_BLOCK_START: "<!-- BEGIN_NOMAD_EVOLVER_GENES -->";
export const EVOLVER_BLOCK_END: "<!-- END_NOMAD_EVOLVER_GENES -->";
/**
 * @typedef {'SKILL' | 'SCRIPT' | 'SUBAGENT' | 'HOOK' | 'ALWAYS_ON_RULE'} HarnessComponentForm
 */
/**
 * Harness² Cost Hierarchy (Google Research):
 * Prefer on-demand skills and deterministic scripts over always-on rules.
 * @type {readonly HarnessComponentForm[]}
 */
export const HARNESS2_COST_HIERARCHY: readonly HarnessComponentForm[];
/**
 * Harness² Cost Constitution injected into Evolver synthesis & knowledge_injection.py.
 */
export const HARNESS2_COST_CONSTITUTION: string;
/**
 * @typedef {Object} ComponentFormSpec
 * @property {string} [domain]
 * @property {boolean} [conditionalWorkflow]
 * @property {boolean} [deterministicCheck]
 * @property {boolean} [repeatableCli]
 * @property {boolean} [isolatedSearch]
 * @property {boolean} [heavyContextExploration]
 * @property {boolean} [hardGate]
 * @property {boolean} [preToolIntercept]
 * @property {boolean} [universalInvariant]
 * @property {boolean} [cannotBeTriggeredOnDemand]
 * @property {number} [estimatedChars]
 */
/**
 * @typedef {Object} SurfaceCensus
 * @property {number} alwaysOnChars
 * @property {string[]} skills
 * @property {string[]} scripts
 * @property {string[]} subagents
 * @property {string[]} hooks
 */
/**
 * @typedef {Object} ContrastiveCandidate
 * @property {string} candidateId
 * @property {boolean} [isBase]
 * @property {string} trajectorySummary
 * @property {number} [checksPassed]
 * @property {number} [errorsEncountered]
 * @property {number} [alwaysOnCharsDelta]
 */
/**
 * @typedef {Object} ContrastiveSelectionResult
 * @property {string} winnerLabel
 * @property {string} winnerId
 * @property {boolean} tiedToBase
 * @property {Array<{ label: string, trajectorySummary: string, checksPassed: number, errorsEncountered: number, alwaysOnCharsDelta: number }>} anonymizedPool
 * @property {string} promptEnvelope
 */
/**
 * @typedef {Object} DomainExperienceEntry
 * @property {string} domain
 * @property {string} taskId
 * @property {string} cue
 * @property {string} lesson
 * @property {string} evidence
 * @property {number} confidence
 */
/**
 * @typedef {Object} EvolverTargetPaths
 * @property {string} experienceDbGenesDir - e.g. ~/.gemini/memory/experience-db/genes/evolver
 * @property {string} claudeRulesFile - e.g. ~/.claude/rules/common/evolver-genes.md
 * @property {string} claudeHooksFile - e.g. ~/.claude/hooks/evolver-guard-rules.json
 * @property {string} claudeSettingsFile - e.g. ~/.claude/settings.json (read to detect an installed guard hook)
 * @property {string} claudeReferenceDir - e.g. ~/.claude/reference/evolver (on-demand domain genes)
 * @property {string} [claudeRepoDir] - e.g. ~/Developer/claudecode_project/claude-config
 * @property {string} geminiDynamicRulesFile - e.g. ~/.gemini/memory/coding/dynamic_rules.md
 */
/**
 * Resolves the physical filesystem paths for the 3-Repo Self-Evolving Harness.
 * @param {Partial<EvolverTargetPaths>} [customPaths]
 * @param {string} [homeDir]
 * @returns {EvolverTargetPaths}
 */
export function resolveEvolverPaths(customPaths?: Partial<EvolverTargetPaths>, homeDir?: string): EvolverTargetPaths;
/**
 * Pure compiler that transforms a HarnessGene into the 3-repo target payloads.
 * The Claude patch only mentions the PreToolUse guard when a Claude hook actually enforces it,
 * so the always-on rules never claim protection that does not exist.
 * @param {HarnessGene} gene
 * @param {{ claudeGuardHookActive?: boolean }} [options]
 * @returns {import('../result').UnitResult<{ experienceDbYaml: string, experienceDbJson: Record<string, any>, claudeConfigPatch: string, geminiConfigPatch: string }>}
 */
export function compileGeneToThreeRepos(gene: HarnessGene, options?: {
    claudeGuardHookActive?: boolean;
}): import("../result").UnitResult<{
    experienceDbYaml: string;
    experienceDbJson: Record<string, any>;
    claudeConfigPatch: string;
    geminiConfigPatch: string;
}>;
/**
 * Whether a Claude Code hook in settings.json consumes evolver-guard-rules.json.
 * Missing or unreadable settings count as "no hook".
 * @param {string} settingsFile
 * @returns {boolean}
 */
export function hasClaudeGuardHook(settingsFile: string): boolean;
/**
 * Where a gene's Claude rule lives: an explicit `scope` wins; otherwise general and
 * shell-governance genes stay always-on and every other domain is read on demand.
 * @param {Partial<HarnessGene>} gene
 * @returns {GeneScope}
 */
export function resolveGeneScope(gene: Partial<HarnessGene>): GeneScope;
/**
 * Renders the Claude rules split by scope. `rulesMd` is the always-on
 * ~/.claude/rules/common/evolver-genes.md: always-scope genes plus a one-line index per
 * on-demand domain. `domainFiles` go to ~/.claude/reference/evolver/<domain>.md.
 * The Harness² cost hierarchy is intentionally never emitted on the Claude side
 * (agent-prompts docs/out-of-scope/evolver-cost-hierarchy-in-claude.md).
 * @param {HarnessGene[]} activeGenes
 * @param {{ claudeGuardHookActive?: boolean, referenceDirLabel?: string }} [options]
 * @returns {{ rulesMd: string, domainFiles: { domain: string, fileName: string, content: string }[] }}
 */
export function renderClaudeRulesBundle(activeGenes: HarnessGene[], options?: {
    claudeGuardHookActive?: boolean;
    referenceDirLabel?: string;
}): {
    rulesMd: string;
    domainFiles: {
        domain: string;
        fileName: string;
        content: string;
    }[];
};
/**
 * Renders only the always-on ~/.claude/rules/common/evolver-genes.md.
 * @param {HarnessGene[]} activeGenes
 * @param {{ claudeGuardHookActive?: boolean, referenceDirLabel?: string }} [options]
 * @returns {string}
 */
export function renderClaudeRulesMarkdown(activeGenes: HarnessGene[], options?: {
    claudeGuardHookActive?: boolean;
    referenceDirLabel?: string;
}): string;
/**
 * Synchronizes all genes to the 3 physical repositories on disk:
 * 1. antigravity-experience-db (`genes/evolver/<geneId>.yaml` + `.json`)
 * 2. claude-config (`~/.claude/rules/common/evolver-genes.md` + `~/.claude/hooks/evolver-guard-rules.json`)
 * 3. MacStudio-gemini-config (`~/.gemini/memory/coding/dynamic_rules.md`)
 *
 * @param {HarnessGene[]} genes
 * @param {Partial<EvolverTargetPaths>} [customPaths]
 * @returns {import('../result').UnitResult<{ writtenFiles: string[], activeCount: number, syncedAt: string, paths: EvolverTargetPaths }>}
 */
export function syncGenesToThreeRepos(genes: HarnessGene[], customPaths?: Partial<EvolverTargetPaths>): import("../result").UnitResult<{
    writtenFiles: string[];
    activeCount: number;
    syncedAt: string;
    paths: EvolverTargetPaths;
}>;
/**
 * Validates a candidate gene against the Shadow Sandbox regression & token budget gate,
 * plus optional Harness² open-world contrastive candidate selection when unit tests are absent.
 * @param {Partial<HarnessGene>} gene
 * @param {{ maxTokenDelta?: number, contrastiveCandidates?: ContrastiveCandidate[], selectionOptions?: { additionalContext?: string } }} [options]
 * @returns {import('../result').UnitResult<{ passed: boolean, tokenDelta: number, passRate: number | null, contrastiveSelection?: ContrastiveSelectionResult }>}
 */
export function verifyGeneInShadowSandbox(gene: Partial<HarnessGene>, options?: {
    maxTokenDelta?: number;
    contrastiveCandidates?: ContrastiveCandidate[];
    selectionOptions?: {
        additionalContext?: string;
    };
}): import("../result").UnitResult<{
    passed: boolean;
    tokenDelta: number;
    passRate: number | null;
    contrastiveSelection?: ContrastiveSelectionResult;
}>;
/**
 * Recommends the most token-economical Harness component form according to the Harness² Cost Hierarchy:
 * SKILL > SCRIPT > SUBAGENT > HOOK > ALWAYS_ON_RULE
 *
 * @param {ComponentFormSpec} spec
 * @returns {import('../result').UnitResult<{ recommendedForm: HarnessComponentForm, rank: number, hierarchy: readonly HarnessComponentForm[], rationale: string }>}
 */
export function recommendComponentForm(spec: ComponentFormSpec): import("../result").UnitResult<{
    recommendedForm: HarnessComponentForm;
    rank: number;
    hierarchy: readonly HarnessComponentForm[];
    rationale: string;
}>;
/**
 * Auto-repairs untriggered skills in a 4-surface harness tree by injecting explicit
 * routing trigger bullets into the target Always-On instruction file (default: `guardrails.md`).
 *
 * @param {Record<string, string>} surfaceTree
 * @param {{ targetFile?: string }} [options]
 * @returns {import('../result').UnitResult<{ surfaceTree: Record<string, string>, repairedSkills: string[], targetFile: string }>}
 */
export function autoRepairSkillTriggers(surfaceTree: Record<string, string>, options?: {
    targetFile?: string;
}): import("../result").UnitResult<{
    surfaceTree: Record<string, string>;
    repairedSkills: string[];
    targetFile: string;
}>;
/**
 * Validates the 4-surface Harness² contract across Always-On prose, Skills, Scripts, Subagents, and Hooks:
 * 1. Always-On character budget & raw Jinja template leak check (`EVOLVER_SURFACE_BUDGET_EXCEEDED_009`)
 * 2. Every `skills/<name>/SKILL.md` is explicitly triggered in Always-On prose (`EVOLVER_SURFACE_UNTRIGGERED_SKILL_006`)
 * 3. Every referenced or present `scripts/<name>.py|js` exists and is syntax-valid (`EVOLVER_SURFACE_SCRIPT_INVALID_007`)
 * 4. `.codex/hooks.json` uses PascalCase event names and `type: "command"` handlers (`EVOLVER_SURFACE_HOOK_SCHEMA_008`)
 *
 * @param {Record<string, string>} surfaceTree
 * @param {{ alwaysOnMaxChars?: number, autoRepair?: boolean, targetFile?: string }} [options]
 * @returns {import('../result').UnitResult<{ valid: boolean, census: SurfaceCensus, surfaceTree: Record<string, string>, repairedSkills: string[] }>}
 */
export function validateHarnessSurface(surfaceTree: Record<string, string>, options?: {
    alwaysOnMaxChars?: number;
    autoRepair?: boolean;
    targetFile?: string;
}): import("../result").UnitResult<{
    valid: boolean;
    census: SurfaceCensus;
    surfaceTree: Record<string, string>;
    repairedSkills: string[];
}>;
/**
 * Selects the best harness candidate anonymously in open-world contrastive mode (Harness² Mechanism 3).
 * Enforces grader-leak isolation, anonymizes candidates as A/B/C..., constructs an
 * EVIDENCE_BOUNDARY + POOL_MIXED_SELECT prompt envelope, and resolves ties to the base harness.
 *
 * @param {ContrastiveCandidate[]} candidates
 * @param {{ additionalContext?: string }} [options]
 * @returns {import('../result').UnitResult<ContrastiveSelectionResult>}
 */
export function selectCandidateAnonymously(candidates: ContrastiveCandidate[], options?: {
    additionalContext?: string;
}): import("../result").UnitResult<ContrastiveSelectionResult>;
/**
 * Distills a verified harness improvement into the persistent Domain Experience Library (Harness² Mechanism 4).
 * Writes `<libraryRoot>/<domain>/harnesses/<taskId>/EXPERIENCE.md` and updates `<libraryRoot>/<domain>/INDEX.md`
 * with structured `cue`, `lesson`, `evidence`, and `confidence` fields.
 *
 * @param {DomainExperienceEntry} entry
 * @param {{ libraryRoot?: string }} [options]
 * @returns {import('../result').UnitResult<{ experiencePath: string, indexPath: string, domain: string, taskId: string, entry: DomainExperienceEntry }>}
 */
export function distillDomainExperience(entry: DomainExperienceEntry, options?: {
    libraryRoot?: string;
}): import("../result").UnitResult<{
    experiencePath: string;
    indexPath: string;
    domain: string;
    taskId: string;
    entry: DomainExperienceEntry;
}>;
/**
 * Creates the initial seed genes derived from the user's real lessons_learned-ZH.md.
 * @returns {HarnessGene[]}
 */
export function createDefaultGenes(): HarnessGene[];
/**
 * Creates initial surgical patches in the Shadow Worktree for the IDE Workbench.
 * @returns {SurgicalPatchItem[]}
 */
export function createDefaultSurgicalPatches(): SurgicalPatchItem[];
/**
 * Loads persisted genes from `experience-db/genes/evolver/*.json` and merges them with seed genes.
 * @param {string} experienceDbGenesDir
 * @param {HarnessGene[]} seedGenes
 * @returns {HarnessGene[]}
 */
export function loadAndMergeGenesFromDisk(experienceDbGenesDir: string, seedGenes: HarnessGene[]): HarnessGene[];
export class EvolverWorkbench {
    /**
     * @param {Object} [options]
     * @param {HarnessGene[]} [options.initialGenes]
     * @param {SurgicalPatchItem[]} [options.initialPatches]
     * @param {number} [options.maxTokenDelta]
     * @param {boolean} [options.persistToDisk]
     * @param {Partial<EvolverTargetPaths>} [options.targetPaths]
     * @param {string} [options.repoRoot] - root that gene evalScript paths are relative to
     */
    constructor(options?: {
        initialGenes?: HarnessGene[] | undefined;
        initialPatches?: SurgicalPatchItem[] | undefined;
        maxTokenDelta?: number | undefined;
        persistToDisk?: boolean | undefined;
        targetPaths?: Partial<EvolverTargetPaths> | undefined;
        repoRoot?: string | undefined;
    });
    maxTokenDelta: number;
    persistToDisk: boolean;
    targetPaths: EvolverTargetPaths;
    repoRoot: string;
    /** @type {HarnessGene[]} */
    genes: HarnessGene[];
    /** @type {SurgicalPatchItem[]} */
    patches: SurgicalPatchItem[];
    activeProject: string;
    worktreeBranch: string;
    syncHistory: {
        syncId: string;
        timestamp: string;
        repos: string[];
        geneId: string;
    }[];
    /**
     * Explicitly synchronizes current genes to all 3 target repositories on disk.
     */
    syncToThreeRepos(): import("../result").UnitResult<{
        writtenFiles: string[];
        activeCount: number;
        syncedAt: string;
        paths: EvolverTargetPaths;
    }, string>;
    /**
     * Returns a snapshot of the entire Evolver IDE Workbench & Evolution HUD state.
     */
    getWorkbenchState(): import("../result").UnitSuccess<{
        activeProject: string;
        worktreeBranch: string;
        autonomyMode: string;
        persistToDisk: boolean;
        targetPaths: EvolverTargetPaths;
        contextBudget: {
            usedTokens: number;
            budgetTokens: number;
            activeRuleTokens: number;
            ruleBudgetCap: number;
            savedByHeadroomPct: number;
        };
        projects: {
            id: string;
            name: string;
            path: string;
            branch: string;
            worktree: string;
        }[];
        fileTree: {
            path: string;
            status: string;
            folder: string;
        }[];
        surgicalPatches: SurgicalPatchItem[];
        pendingGenes: HarnessGene[];
        activeGenes: HarnessGene[];
        revertedGenes: HarnessGene[];
        syncHistory: {
            syncId: string;
            timestamp: string;
            repos: string[];
            geneId: string;
        }[];
        telemetrySummary: {
            totalActiveGenes: number;
            pendingApprovalCount: number;
            totalSavedErrors: number;
            distilledCount: number;
        };
    }>;
    /**
     * Synthesizes a new candidate gene from an Error -> Fix trajectory or user correction,
     * runs it through the Shadow Sandbox verifier, and places it in the Auto-Guarded queue.
     * @param {Object} input
     * @param {string} [input.geneId]
     * @param {string} [input.title]
     * @param {string} [input.domain]
     * @param {string} input.triggerSymptom
     * @param {string} input.ruleDirective
     * @param {GeneMutationType} [input.mutationType]
     * @param {string} [input.targetTool]
     * @param {string} [input.matchRegex]
     * @param {number} [input.passRate] - pass rate from an eval the caller ran; omit when none ran
     */
    synthesizeCandidateGene(input: {
        geneId?: string | undefined;
        title?: string | undefined;
        domain?: string | undefined;
        triggerSymptom: string;
        ruleDirective: string;
        mutationType?: GeneMutationType | undefined;
        targetTool?: string | undefined;
        matchRegex?: string | undefined;
        passRate?: number | undefined;
    }): import("../result").UnitFailure<string> | import("../result").UnitSuccess<{
        gene: HarnessGene;
        sandboxVerification: {
            passed: boolean;
            tokenDelta: number;
            passRate: number | null;
            contrastiveSelection?: ContrastiveSelectionResult;
        };
        filesystemSync: {
            writtenFiles: string[];
            activeCount: number;
            syncedAt: string;
            paths: EvolverTargetPaths;
        } | null;
    }>;
    /**
     * Auto-Guarded Approval Gate: approves a pending gene and compiles it to the 3 repositories.
     * @param {string} geneId
     */
    approveGene(geneId: string): import("../result").UnitFailure<string> | import("../result").UnitSuccess<{
        gene: HarnessGene;
        compiledTargets: {
            experienceDbYaml: string;
            experienceDbJson: Record<string, any>;
            claudeConfigPatch: string;
            geminiConfigPatch: string;
        };
        syncRecord: {
            syncId: string;
            timestamp: string;
            repos: string[];
            geneId: string;
            writtenFilesCount: number;
        };
        filesystemSync: {
            writtenFiles: string[];
            activeCount: number;
            syncedAt: string;
            paths: EvolverTargetPaths;
        } | null;
    }>;
    /**
     * 1-Click Rollback: reverts an active gene and restores previous Harness state across all 3 repos.
     * @param {string} geneId
     */
    revertGene(geneId: string): import("../result").UnitFailure<string> | import("../result").UnitSuccess<{
        gene: HarnessGene;
        revertedAt: string;
        filesystemSync: {
            writtenFiles: string[];
            activeCount: number;
            syncedAt: string;
            paths: EvolverTargetPaths;
        } | null;
    }>;
    /**
     * Runs one gene's eval script for real (node --test) and records the result.
     * @param {string} geneId
     * @param {GeneEvalOptions} [options]
     */
    runGeneEval(geneId: string, options?: GeneEvalOptions): Promise<import("../result").UnitFailure<string> | import("../result").UnitSuccess<{
        gene: HarnessGene;
        evalResult: import("./gene-eval-runner").GeneEvalResult;
        filesystemSync: {
            writtenFiles: string[];
            activeCount: number;
            syncedAt: string;
            paths: EvolverTargetPaths;
        } | null;
    }>>;
    /**
     * Runs the evals of the listed genes (default: every gene with an evalScript) one after
     * another and syncs once. A run that printed a node:test summary sets VERIFIED / FAILED with
     * real counts and a timestamp; any other outcome (no evalScript, file missing, crash, timeout)
     * leaves the gene as it was and the result says UNVERIFIED with the reason.
     * @param {string[]} [geneIds]
     * @param {GeneEvalOptions} [options]
     */
    runGeneEvals(geneIds?: string[], options?: GeneEvalOptions): Promise<import("../result").UnitFailure<string> | import("../result").UnitSuccess<{
        genes: HarnessGene[];
        results: import("./gene-eval-runner").GeneEvalResult[];
        filesystemSync: {
            writtenFiles: string[];
            activeCount: number;
            syncedAt: string;
            paths: EvolverTargetPaths;
        } | null;
    }>>;
    /**
     * Applies or rejects a surgical diff patch from the Shadow Worktree.
     * @param {string} patchId
     * @param {'MERGE' | 'REJECT'} action
     */
    resolveSurgicalPatch(patchId: string, action?: "MERGE" | "REJECT"): import("../result").UnitFailure<"EVOLVER_PATCH_TARGET_INVALID_004"> | import("../result").UnitSuccess<{
        patch: SurgicalPatchItem;
        resolvedAt: string;
    }>;
    /**
     * Recommends the most token-economical Harness component form (SKILL > SCRIPT > SUBAGENT > HOOK > ALWAYS_ON_RULE).
     * @param {ComponentFormSpec} spec
     */
    recommendForm(spec: ComponentFormSpec): import("../result").UnitResult<{
        recommendedForm: HarnessComponentForm;
        rank: number;
        hierarchy: readonly HarnessComponentForm[];
        rationale: string;
    }, string>;
    /**
     * Validates a 4-surface harness tree (with optional auto-repair of untriggered skills).
     * @param {Record<string, string>} surfaceTree
     * @param {{ alwaysOnMaxChars?: number, autoRepair?: boolean, targetFile?: string }} [options]
     */
    validateSurface(surfaceTree: Record<string, string>, options?: {
        alwaysOnMaxChars?: number;
        autoRepair?: boolean;
        targetFile?: string;
    }): import("../result").UnitResult<{
        valid: boolean;
        census: SurfaceCensus;
        surfaceTree: Record<string, string>;
        repairedSkills: string[];
    }, string>;
    /**
     * Performs blind contrastive selection across anonymized harness candidates.
     * @param {ContrastiveCandidate[]} candidates
     * @param {{ additionalContext?: string }} [options]
     */
    selectCandidate(candidates: ContrastiveCandidate[], options?: {
        additionalContext?: string;
    }): import("../result").UnitResult<ContrastiveSelectionResult, string>;
    /**
     * Distills a verified harness improvement into the Domain Experience Library (`EXPERIENCE.md` + `INDEX.md`).
     * @param {DomainExperienceEntry} entry
     * @param {{ libraryRoot?: string }} [options]
     */
    distillExperience(entry: DomainExperienceEntry, options?: {
        libraryRoot?: string;
    }): import("../result").UnitResult<{
        experiencePath: string;
        indexPath: string;
        domain: string;
        taskId: string;
        entry: DomainExperienceEntry;
    }, string>;
}
