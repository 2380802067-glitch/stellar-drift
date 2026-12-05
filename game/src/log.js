// The discovery log: every chart, survey, refuel and warning the mission records, newest
// last, kept short enough for the HUD panel to show. The log is part of the game state,
// so the renderer only reads it and the rules only append to it.

export const LOG_INFO = 'info';
export const LOG_GOOD = 'good';
export const LOG_WARN = 'warn';
export const LOG_BAD = 'bad';

const MAX_ENTRIES = 48;

/** Mission clock as m:ss, for log stamps and the HUD. */
export function clockText(seconds) {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

export function createLog() {
  const entries = [];
  function add(text, kind = LOG_INFO, atSeconds = 0) {
    entries.push({ text, kind, at: clockText(atSeconds) });
    if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
  }
  return { entries, add };
}
