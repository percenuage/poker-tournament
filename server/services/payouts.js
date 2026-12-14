import { PAYOUT_TABLES } from '../utils/parameters.js';

// "50:30:20" -> [50, 30, 20]: 2 to 10 integers from 1 to 99 summing to 100, otherwise null (same rule as the form)
export function parseCustomPayout(value) {
  const trimmed = String(value ?? '').trim();
  if (!/^\d{1,2}(:\d{1,2}){1,9}$/.test(trimmed)) return null;
  const parts = trimmed.split(':').map(Number);
  if (parts.some(p => p < 1 || p > 99)) return null;
  if (parts.reduce((sum, p) => sum + p, 0) !== 100) return null;
  return parts;
}

// Effective split of a tournament: array of percentages, or 'winner_takes_all' (always for Mystery KO)
export function resolvePayoutStructure(tournament) {
  if (!['icm', 'ko', 'pko'].includes(tournament.type)) return 'winner_takes_all';
  const custom = parseCustomPayout(tournament.custom_payout);
  if (custom) return custom;
  const name = tournament.icm_payout_structure || 'standard';
  return name === 'winner_takes_all' ? name : PAYOUT_TABLES[name] || PAYOUT_TABLES.standard;
}

// Returns the prize per finishing position (index 0 = 1st).
// payoutStructure: a PAYOUT_TABLES key, 'winner_takes_all', or an array of percentages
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

  const table = Array.isArray(payoutStructure)
    ? payoutStructure
    : PAYOUT_TABLES[payoutStructure] || PAYOUT_TABLES.standard;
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
