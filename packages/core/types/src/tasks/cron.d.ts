export type CronFieldSpec = {
    label: string;
    min: number;
    max: number;
    /**
     * - names[i] stands for the number offset + i
     */
    names?: string[] | undefined;
    offset?: number | undefined;
};
export type ParsedCron = {
    /**
     * - The normalised 5-field expression
     */
    expression: string;
    minutes: number[];
    hours: number[];
    daysOfMonth: Set<number>;
    months: Set<number>;
    /**
     * - 0-6, Sunday is 0
     */
    daysOfWeek: Set<number>;
    anyDayOfMonth: boolean;
    anyDayOfWeek: boolean;
};
export const MACROS: Readonly<{
    '@yearly': "0 0 1 1 *";
    '@annually': "0 0 1 1 *";
    '@monthly': "0 0 1 * *";
    '@weekly': "0 0 * * 0";
    '@daily': "0 0 * * *";
    '@midnight': "0 0 * * *";
    '@hourly': "0 * * * *";
}>;
/**
 * @param {unknown} expression
 * @returns {import('../result').UnitResult<ParsedCron>}
 */
export function parseCron(expression: unknown): import("../result").UnitResult<ParsedCron>;
/**
 * The first fire time strictly after afterMs.
 * @param {string | ParsedCron} cron - Expression or an already parsed one
 * @param {number} afterMs
 * @param {string} [timeZone] - IANA zone; defaults to the machine's zone
 * @returns {import('../result').UnitResult<number>}
 */
export function nextCronRun(cron: string | ParsedCron, afterMs: number, timeZone?: string): import("../result").UnitResult<number>;
/**
 * @param {unknown} timeZone
 * @returns {boolean}
 */
export function isValidTimeZone(timeZone: unknown): boolean;
/** @returns {string} IANA zone of the machine this process runs on. */
export function localTimeZone(): string;
