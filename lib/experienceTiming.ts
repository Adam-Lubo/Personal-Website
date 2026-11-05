// When each part of the experience page appears. The two commands type out, education prints a line at a
// time once the first finishes, then the timeline prints role by role once the second finishes, each
// role's rail growing down to the next one. Pure: the components turn these into delays and CSS vars.

/** ms per character for the typed commands. */
export const COMMAND_SPEED = 28;
/** ms between printed education lines. */
export const EDU_LINE_GAP = 50;
/** ms between a role's printed lines (year and header, title, summary). */
export const ROW_LINE_GAP = 40;
/** After a role's node pops in, its rail waits this long, then grows to the next role over BAR_GROW. */
export const BAR_DELAY = 120;
export const BAR_GROW = 300;
/** The next role starts as the rail reaches it. */
export const ROW_GAP = BAR_DELAY + BAR_GROW;

const FIRST_COMMAND_AT = 150;
/** Pause after a command finishes typing before its output prints. */
const OUTPUT_PAUSE = 150;
/** Pause after the last education line before the second command types. */
const NEXT_COMMAND_PAUSE = 200;

export type ExperienceTiming = {
  eduCommandAt: number;
  eduAt: number;
  logCommandAt: number;
  /** Start of the first role; role i starts at rowsAt + i * ROW_GAP. */
  rowsAt: number;
};

export function experienceTiming(eduCommand: string, logCommand: string, eduLines: number): ExperienceTiming {
  const eduCommandAt = FIRST_COMMAND_AT;
  const eduAt = eduCommandAt + eduCommand.length * COMMAND_SPEED + OUTPUT_PAUSE;
  const logCommandAt = eduAt + eduLines * EDU_LINE_GAP + NEXT_COMMAND_PAUSE;
  const rowsAt = logCommandAt + logCommand.length * COMMAND_SPEED + OUTPUT_PAUSE;
  return { eduCommandAt, eduAt, logCommandAt, rowsAt };
}
