/**
 * Flare engine target: latest flareteam/flare-engine master, not the official 1.15 tag.
 * Recorded from a fresh clone when this file was last updated.
 */
export const ENGINE_TARGET = {
  repo: 'https://github.com/flareteam/flare-engine',
  branch: 'master',
  /** Full git commit on origin/master. */
  commit: 'b712440cae21792cc6ae562310cb453f9a00943f',
  short: 'b712440c',
  /** Commit date (author), Europe/Istanbul. */
  date: '2026-12-29 04:00 Europe/Istanbul',
  /** Version.cpp ENGINE tuple on that commit. */
  version: '1.15.104',
} as const;
