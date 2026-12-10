export type ScheduleTaskTemplate = {
    title: string;
    description?: string | undefined;
    priority?: string | undefined;
    assignee?: string | undefined;
    requireApproval?: boolean | undefined;
    metadata?: Record<string, unknown> | undefined;
};
export type Schedule = {
    id: string;
    name: string;
    intervalMs: number;
    /**
     * - 5-field cron expression; when set it replaces intervalMs for timing
     */
    cronExpr?: string | null | undefined;
    /**
     * - IANA zone the cron fields are read in; defaults to the machine's zone
     */
    timeZone?: string | null | undefined;
    taskTemplate: ScheduleTaskTemplate;
    enabled: boolean;
    autoRun: boolean;
    runCount: number;
    createdAt: string;
    lastRunAt?: string | null | undefined;
    nextRunAt: string;
    /**
     * - Why the schedule was switched off (invalid cronExpr), if it was
     */
    lastError?: string | null | undefined;
    lastErrorAt?: string | null | undefined;
};
/**
 * When a schedule should fire after fromMs: the next cron occurrence for a cronExpr schedule
 * (read in its time zone), otherwise fromMs + intervalMs. Occurrences missed while the process was
 * down are never replayed: the result is always strictly after fromMs.
 * @param {Pick<Schedule, 'intervalMs' | 'cronExpr' | 'timeZone'>} schedule
 * @param {number} fromMs
 * @returns {import('../result').UnitResult<string>}
 */
export function computeNextRunAt(schedule: Pick<Schedule, "intervalMs" | "cronExpr" | "timeZone">, fromMs: number): import("../result").UnitResult<string>;
/**
 * Hermes-style routine label: `[bot:<handle>] <name>`. Falls back to the assignee id.
 * @param {{ name: string, taskTemplate: { assignee?: string } }} schedule
 * @param {{ getAgent: (id: string) => import('../result').UnitResult<any> } | null | undefined} roster
 * @returns {string}
 */
export function routineLabel(schedule: {
    name: string;
    taskTemplate: {
        assignee?: string;
    };
}, roster: {
    getAgent: (id: string) => import("../result").UnitResult<any>;
} | null | undefined): string;
export const WEBVIEW_PLATFORMS: readonly string[];
export class RecurringScheduler {
    /**
     * @param {Object} [options]
     * @param {import("./dispatcher").TaskDispatcher} [options.dispatcher] - Required for triggering schedules
     * @param {import("./task-runner").TaskRunner} [options.taskRunner]
     * @param {string} [options.storagePath]
     * @param {boolean} [options.autoPersist]
     * @param {Function} [options.onScheduleEvent]
     * @param {number} [options.pollIntervalMs]
     */
    constructor(options?: {
        dispatcher?: import("./dispatcher").TaskDispatcher | undefined;
        taskRunner?: import("./task-runner").TaskRunner | undefined;
        storagePath?: string | undefined;
        autoPersist?: boolean | undefined;
        onScheduleEvent?: Function | undefined;
        pollIntervalMs?: number | undefined;
    });
    dispatcher: import("./dispatcher").TaskDispatcher | undefined;
    taskRunner: import("./task-runner").TaskRunner | null;
    storagePath: string;
    autoPersist: boolean;
    onScheduleEvent: Function | null;
    pollIntervalMs: number;
    /** @type {Map<string, Schedule>} */
    schedules: Map<string, Schedule>;
    timer: NodeJS.Timeout | null;
    /**
     * Emits internal lifecycle events
     * @param {string} eventType
     * @param {unknown} data
     */
    _notify(eventType: string, data: unknown): void;
    /**
     * Persists all recurring schedules to disk atomically
     */
    saveToDisk(customPath?: string): Promise<import("../result").UnitFailure<"TASK_STORAGE_SAVE_FAILED_008"> | import("../result").UnitSuccess<{
        persisted: boolean;
        count: number;
    }>>;
    /**
     * Loads recurring schedules from disk
     */
    loadFromDisk(customPath?: string): import("../result").UnitFailure<"TASK_STORAGE_LOAD_FAILED_009"> | import("../result").UnitSuccess<{
        loaded: boolean;
        path: string;
        count: number;
        seededDefaults: boolean;
    }> | import("../result").UnitSuccess<{
        loaded: boolean;
        count: number;
        invalidSchedules: never[];
    }> | import("../result").UnitSuccess<{
        loaded: boolean;
        path: string;
        count: number;
        invalidSchedules: {
            id: string;
            message: string;
        }[];
    }>;
    /**
     * Restart policy for cron schedules, run after loading from disk. A persisted nextRunAt in the
     * past is kept, so a schedule missed while the app was closed fires once on the first poll (the
     * same catch-up an interval schedule gets) and then jumps to its next occurrence; missed
     * occurrences are not replayed. A nextRunAt that is missing, unparsable, or later than the next
     * occurrence (the file was edited by hand) is reset to the next occurrence. An expression that
     * no longer parses switches the schedule off with lastError instead of silently never firing.
     * @returns {Array<{ id: string, message: string }>}
     */
    _reconcileCronSchedules(): Array<{
        id: string;
        message: string;
    }>;
    /**
     * Switches a schedule off because it can no longer be timed, and records why.
     * @param {Schedule} schedule
     * @param {string} message
     * @param {boolean} [persist]
     */
    _failSchedule(schedule: Schedule, message: string, persist?: boolean): void;
    /**
     * Registers a new recurring schedule
     * @param {{ id?: string, name: string, intervalMs?: number, cronExpr?: string | null, timeZone?: string | null, taskTemplate: ScheduleTaskTemplate, enabled?: boolean, autoRun?: boolean }} config
     * @returns {import('../result').UnitResult<Schedule>}
     */
    addSchedule(config: {
        id?: string;
        name: string;
        intervalMs?: number;
        cronExpr?: string | null;
        timeZone?: string | null;
        taskTemplate: ScheduleTaskTemplate;
        enabled?: boolean;
        autoRun?: boolean;
    }): import("../result").UnitResult<Schedule>;
    /**
     * Lists all schedules
     */
    /**
     * @param {{ assignee?: string }} [filter]
     */
    listSchedules(filter?: {
        assignee?: string;
    }): {
        id: string;
        name: string;
        intervalMs: number;
        /**
         * - 5-field cron expression; when set it replaces intervalMs for timing
         */
        cronExpr?: string | null | undefined;
        /**
         * - IANA zone the cron fields are read in; defaults to the machine's zone
         */
        timeZone?: string | null | undefined;
        taskTemplate: ScheduleTaskTemplate;
        enabled: boolean;
        autoRun: boolean;
        runCount: number;
        createdAt: string;
        lastRunAt?: string | null | undefined;
        nextRunAt: string;
        /**
         * - Why the schedule was switched off (invalid cronExpr), if it was
         */
        lastError?: string | null | undefined;
        lastErrorAt?: string | null | undefined;
    }[];
    /**
     * Gets a specific schedule
     * @param {string} id
     */
    getSchedule(id: string): Schedule | null;
    /**
     * Removes a schedule
     * @param {string} id
     */
    removeSchedule(id: string): import("../result").UnitSuccess<boolean> | import("../result").UnitFailure<"TASK_SCHEDULE_NOT_FOUND_011">;
    /**
     * Toggles a schedule enabled state
     * @param {string} id
     * @param {boolean} [enabled] - Omit to flip the current state
     */
    toggleSchedule(id: string, enabled?: boolean): import("../result").UnitFailure<string> | import("../result").UnitSuccess<Schedule>;
    /**
     * Triggers a schedule immediately
     * @param {string} id
     */
    triggerSchedule(id: string): Promise<import("../result").UnitFailure<string> | import("../result").UnitSuccess<{
        schedule: Schedule;
        task: import("./task-model").Task;
        execution: import("./task-model").Task | null | undefined;
    }>>;
    /**
     * Starts scheduler polling loop
     */
    start(): void;
    /**
     * Stops scheduler polling loop
     */
    stop(): void;
}
/**
 * Default preset recurring jobs
 */
/**
 * @typedef {Object} ScheduleTaskTemplate
 * @property {string} title
 * @property {string} [description]
 * @property {string} [priority]
 * @property {string} [assignee]
 * @property {boolean} [requireApproval]
 * @property {Record<string, unknown>} [metadata]
 */
/**
 * @typedef {Object} Schedule
 * @property {string} id
 * @property {string} name
 * @property {number} intervalMs
 * @property {string | null} [cronExpr] - 5-field cron expression; when set it replaces intervalMs for timing
 * @property {string | null} [timeZone] - IANA zone the cron fields are read in; defaults to the machine's zone
 * @property {ScheduleTaskTemplate} taskTemplate
 * @property {boolean} enabled
 * @property {boolean} autoRun
 * @property {number} runCount
 * @property {string} createdAt
 * @property {string | null} [lastRunAt]
 * @property {string} nextRunAt
 * @property {string | null} [lastError] - Why the schedule was switched off (invalid cronExpr), if it was
 * @property {string | null} [lastErrorAt]
 */
/** @type {Schedule[]} */
export const DEFAULT_PRESET_SCHEDULES: Schedule[];
export const DEFAULT_SCHEDULES_PATH: string;
