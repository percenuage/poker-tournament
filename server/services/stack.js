import { DEFAULT, CHIP_SET } from '../utils/parameters.js';

function getAvailableDenominations() {
  return Object.keys(CHIP_SET)
    .map(Number)
    .sort((a, b) => b - a);
}

// Highest stack the chip set can give to every possible entry
export function calculateMaxAchievableStack(maxPlayers, maxRecave = DEFAULT.MAX_RECAVE) {
  const denominations = getAvailableDenominations().sort((a, b) => b - a);
  const maxPossibleEntries = maxPlayers + maxRecave;

  let maxStack = 0;
  for (const denom of denominations) {
    const maxChipsPerEntry = Math.floor(CHIP_SET[denom] / maxPossibleEntries);
    maxStack += maxChipsPerEntry * denom;
  }

  // Round down to 10 to absorb distribution inefficiencies
  return Math.floor(maxStack / 10) * 10;
}

export function calculateStartingStack(maxPlayers, maxRecave = DEFAULT.MAX_RECAVE) {
  const maxAchievableStack = calculateMaxAchievableStack(maxPlayers, maxRecave);

  const totalChipValue = Object.entries(CHIP_SET).reduce((sum, [value, count]) => {
    return sum + (parseInt(value) * count);
  }, 0);

  const maxPossibleEntries = maxPlayers + maxRecave;
  const theoreticalPerEntry = Math.floor(totalChipValue / maxPossibleEntries);

  // Never exceed what can actually be distributed
  const perEntry = Math.min(maxAchievableStack, theoreticalPerEntry);

  // Round down to 100 for cleaner numbers
  const roundedStack = Math.floor(perEntry / 100) * 100;
  const finalStack = Math.min(roundedStack, maxAchievableStack);

  const smallestDenom = Math.min(...Object.keys(CHIP_SET).map(Number));
  return Math.max(smallestDenom, finalStack);
}
