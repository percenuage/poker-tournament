import { DEFAULT, CHIP_SET } from '../utils/parameters.js';

// Get available chip denominations sorted in descending order
function getAvailableDenominations() {
  return Object.keys(CHIP_SET)
    .map(Number)
    .sort((a, b) => b - a);
}

// Calculate maximum achievable starting stack based on chip availability
// This calculates what we can actually distribute given chip constraints
export function calculateMaxAchievableStack(maxPlayers, maxRecave = DEFAULT.MAX_RECAVE) {
  const denominations = getAvailableDenominations().sort((a, b) => b - a);
  const maxPossibleEntries = maxPlayers + maxRecave;

  // Calculate maximum chips available per entry for each denomination
  let maxStack = 0;
  for (const denom of denominations) {
    const maxChipsPerEntry = Math.floor(CHIP_SET[denom] / maxPossibleEntries);
    maxStack += maxChipsPerEntry * denom;
  }

  // Round down to nearest 10 to account for distribution inefficiencies
  // This ensures we can actually reach the target with the distribution algorithm
  // while still being reasonably close to the theoretical maximum
  return Math.floor(maxStack / 10) * 10;
}

// Calculate starting stack based on players and reentries
// Now uses achievable stack calculation to ensure it's actually distributable
export function calculateStartingStack(maxPlayers, maxRecave = DEFAULT.MAX_RECAVE) {
  // Calculate maximum achievable stack given chip constraints
  const maxAchievableStack = calculateMaxAchievableStack(maxPlayers, maxRecave);

  // Also calculate theoretical maximum based on total chip value
  const totalChipValue = Object.entries(CHIP_SET).reduce((sum, [value, count]) => {
    return sum + (parseInt(value) * count);
  }, 0);

  const maxPossibleEntries = maxPlayers + maxRecave;
  const theoreticalPerEntry = Math.floor(totalChipValue / maxPossibleEntries);

  // Use the minimum of achievable and theoretical
  // This ensures we don't set a starting stack higher than what we can actually distribute
  const perEntry = Math.min(maxAchievableStack, theoreticalPerEntry);

  // Round down to nearest 100 for cleaner numbers, but ensure we don't go below achievable
  const roundedStack = Math.floor(perEntry / 100) * 100;
  const finalStack = Math.min(roundedStack, maxAchievableStack);

  // Ensure minimum of smallest chip denomination
  const smallestDenom = Math.min(...Object.keys(CHIP_SET).map(Number));
  return Math.max(smallestDenom, finalStack);
}
