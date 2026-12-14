import { PAYOUT_TABLES } from '../utils/parameters.js';

// Returns the prize per finishing position (index 0 = 1st)
export function calculateICMPayouts(totalPlayers, payoutStructure, prizePool, entryPrice = 0) {
  // Winner takes all, but 2nd gets one buy-in back
  if (payoutStructure === 'winner_takes_all') {
    const payouts = new Array(totalPlayers).fill(0);
    if (totalPlayers > 0) {
      payouts[0] = Math.max(0, prizePool - entryPrice);
      if (totalPlayers >= 2 && entryPrice > 0) {
        payouts[1] = entryPrice;
      }
    }
    return payouts;
  }

  const table = PAYOUT_TABLES[payoutStructure] || PAYOUT_TABLES.standard;
  const paidPlaces = Math.min(table.length, totalPlayers);
  const payouts = new Array(totalPlayers).fill(0);
  if (paidPlaces === 0) return payouts;

  // Renormalize when there are fewer players than paid places
  const tableTotal = table.slice(0, paidPlaces).reduce((sum, p) => sum + p, 0);
  for (let i = 0; i < paidPlaces; i++) {
    payouts[i] = Math.round((prizePool * table[i] / tableTotal) * 100) / 100;
  }

  // Put the rounding remainder on 1st place
  const diff = Math.round((prizePool - payouts.reduce((sum, p) => sum + p, 0)) * 100) / 100;
  payouts[0] = Math.round((payouts[0] + diff) * 100) / 100;
  return payouts;
}
