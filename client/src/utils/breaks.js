// breakNow: a break is running; breakNext: the level after the current one is a break
export function getBreakState(tournament) {
  const { stats, blindStructure, current_level: level, status } = tournament;
  const breakFrequency = blindStructure?.breakFrequency;
  const levelsCount = blindStructure?.levels?.length || 0;
  const isLive = status === 'running' || status === 'paused';
  const breakNow = !!stats?.isBreak;
  const breakNext = isLive && !breakNow && !!breakFrequency && level % breakFrequency === 0 && level < levelsCount;
  // During a break, the "next" block shows the level that resumes after it
  const nextBlindShown = breakNow ? stats?.currentBlind : stats?.nextBlind;
  return { breakNow, breakNext, nextBlindShown };
}
