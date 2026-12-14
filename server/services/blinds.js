import {
  DEFAULT, START_SB_OPTIONS, BLIND_SPEED_OPTIONS,
  MAX_LEVEL_COUNT, LEVEL_MINUTES_OPTIONS, BLIND_TABLES
} from '../utils/parameters.js';

export function getSbSequence(startSb, speed, levelCount) {
  const bySpeed = BLIND_TABLES[startSb] ?? BLIND_TABLES[DEFAULT.START_SB];
  const table = bySpeed[speed] ?? bySpeed[DEFAULT.BLIND_SPEED];
  return table.slice(0, Math.min(levelCount, MAX_LEVEL_COUNT));
}

export function normalizeBlindSettings(body = {}) {
  const startSbInput = parseInt(body.start_sb);
  const startSb = START_SB_OPTIONS.includes(startSbInput) ? startSbInput : DEFAULT.START_SB;
  const levelCount = Math.min(MAX_LEVEL_COUNT, Math.max(1, parseInt(body.level_count) || DEFAULT.LEVEL_COUNT));
  const breakEvery = Math.min(20, Math.max(1, parseInt(body.break_every) || DEFAULT.BREAK_EVERY));
  const minutes = parseInt(body.level_minutes);
  const levelMinutes = LEVEL_MINUTES_OPTIONS.includes(minutes) ? minutes : DEFAULT.LEVEL_MINUTES;
  const bbaStartLevel = parseInt(body.bba_start_level) >=0 ? parseInt(body.bba_start_level) : DEFAULT.BBA_START_LEVEL;
  const blindSpeed = BLIND_SPEED_OPTIONS.includes(body.blind_speed) ? body.blind_speed : DEFAULT.BLIND_SPEED;
  const breaksEnabled = body.breaks_enabled !== false;
  // A break lasts as long as a level
  return { startSb, levelCount, levelMinutes, breakEvery, breakMinutes: levelMinutes, breaksEnabled, blindSpeed, bbaStartLevel };
}

export function generateBlindStructure({
  startSb = DEFAULT.START_SB,
  levelCount = DEFAULT.LEVEL_COUNT,
  blindSpeed = DEFAULT.BLIND_SPEED,
  levelMinutes = DEFAULT.LEVEL_MINUTES,
  breakEvery = DEFAULT.BREAK_EVERY,
  breaksEnabled = true,
  bbaStartLevel = DEFAULT.BBA_START_LEVEL,
} = {}) {
  const sbs = getSbSequence(startSb, blindSpeed, levelCount);

  const levels = sbs.map((sb, index) => {
    const level = index + 1;
    const bb = sb * 2;
    // BBA: ante equals the big blind from bbaStartLevel on
    const ante = bbaStartLevel > 0 && level >= bbaStartLevel ? bb : 0;
    return { sb, bb, ante };
  });

  // breakFrequency 0 means no breaks
  return { levels, levelMinutes, breakFrequency: breaksEnabled ? breakEvery : 0, breakMinutes: levelMinutes };
}

// A break starts when entering the level after each breakEvery levels (never after the last)
export function isBreakAtLevel(level, levelCount, breakEvery) {
  return breakEvery > 0 && level > 1 && level <= levelCount && (level - 1) % breakEvery === 0;
}

export function buildStructure(tournament) {
  return generateBlindStructure({
    startSb: tournament.start_sb,
    levelCount: tournament.level_count,
    blindSpeed: tournament.blind_speed,
    levelMinutes: tournament.level_minutes,
    breakEvery: tournament.break_every,
    breaksEnabled: tournament.breaks_enabled !== false,
    bbaStartLevel: tournament.bba_start_level
  });
}

// Total playtime (levels + breaks), formatted like 3h30
// 0 when breaks are disabled
export const breakEveryOf = (tournament) => (tournament.breaks_enabled === false ? 0 : tournament.break_every);

export function formatPlaytime(structure) {
  const breaks = structure.breakFrequency > 0 ? Math.floor((structure.levels.length - 1) / structure.breakFrequency) : 0;
  const totalMinutes = structure.levels.length * structure.levelMinutes + breaks * structure.breakMinutes;
  return `${Math.floor(totalMinutes / 60)}h${String(totalMinutes % 60).padStart(2, '0')}`;
}
