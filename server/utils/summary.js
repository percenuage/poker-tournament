import { calculateBountyAmount, getBountyAsInteger } from './bountyCalculation.js';

const FENCE = '```';
const TYPE_LABELS = { icm: 'ICM', ko: 'KO', pko: 'PKO', mystery_ko: 'Mystery KO' };

// Nombre au format français (espace comme séparateur de milliers, sans espaces insécables)
const formatNumber = (value) =>
  Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ');

// Montant en euros : "15 €", "+35 €", "-10 €", "0 €"
const formatEuro = (value, { signed = false } = {}) => {
  const rounded = Math.round((Number(value) || 0) * 100) / 100;
  if (rounded === 0) return '0 €';
  const sign = rounded < 0 ? '-' : signed ? '+' : '';
  return `${sign}${formatNumber(Math.abs(rounded))} €`;
};

// Construit le résumé du tournoi, prêt à être collé dans Discord
export function buildSummaryText({ tournament, leaderboard, knockouts, totalPrizePool, totalBountiesPaid, payoutStructure }) {
  const isEnded = tournament.status === 'ended';
  const hasBounties = ['ko', 'pko', 'mystery_ko'].includes(tournament.type);
  const entryPrice = parseFloat(tournament.entry_price || 0);
  const typeLabel = TYPE_LABELS[tournament.type] || String(tournament.type).toUpperCase();
  const date = new Date(tournament.created_at).toLocaleDateString('fr-FR');
  const formatTime = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const label = (p) => {
    const n = p.recave_count || 0;
    return n > 0 ? `${p.player_name} (${n} recave${n > 1 ? 's' : ''})` : p.player_name;
  };

  const lines = [];

  // En-tête
  lines.push(`🏆 **Tournoi ${typeLabel} : ${tournament.name}**`);
  lines.push(`📅 ${date} · Buy-in ${formatEuro(entryPrice)} · Stack ${formatNumber(tournament.starting_stack)} · Niveaux de ${tournament.level_minutes} min`);

  const recavesTotal = leaderboard.reduce((sum, p) => sum + (p.recave_count || 0), 0);
  let playersLine = `👥 ${leaderboard.length} joueurs`;
  if (recavesTotal > 0) playersLine += ` (+${recavesTotal} recave${recavesTotal > 1 ? 's' : ''})`;
  playersLine += ` · Prize pool ${formatEuro(totalPrizePool)}`;
  if (hasBounties && totalBountiesPaid > 0) {
    playersLine += ` (dont ${formatEuro(totalBountiesPaid)} de primes versées)`;
  }
  lines.push(playersLine);
  lines.push(Array.isArray(payoutStructure)
    ? `💰 Répartition des gains : ${payoutStructure.join(' / ')} %`
    : '💰 Répartition des gains : le gagnant prend tout (1 buy-in remboursé au 2e)');
  if (!isEnded) lines.push('⏳ Tournoi en cours');
  lines.push('');

  // Podium
  if (isEnded && leaderboard.length > 0) {
    lines.push('**🏅 Podium**');
    ['🥇', '🥈', '🥉'].forEach((medal, i) => {
      const p = leaderboard[i];
      if (!p) return;
      const parts = [];
      if (p.prize > 0) parts.push(`${formatEuro(p.prize)} de gain`);
      if (p.bounty_collected > 0) parts.push(`${formatEuro(p.bounty_collected)} de primes`);
      const detail = parts.length > 1 ? ` (${parts.join(' + ')})` : '';
      lines.push(`${medal} **${label(p)}** : ${formatEuro(p.prize + p.bounty_collected)}${detail}`);
    });
    lines.push('');
  }

  // Classement (tableau aligné, dans un bloc de code pour Discord)
  const nameWidth = Math.min(22, Math.max(6, ...leaderboard.map(p => label(p).length)));
  const columns = [
    { title: 'Pos', align: 'right', get: p => String(p.position) },
    { title: 'Joueur', align: 'left', get: p => label(p).slice(0, nameWidth) }
  ];
  if (hasBounties) {
    columns.push({ title: 'Primes', align: 'right', get: p => formatEuro(p.bounty_collected) });
  }
  if (isEnded) {
    columns.push({ title: hasBounties ? 'Pot' : 'Gain', align: 'right', get: p => formatEuro(p.prize) });
    if (hasBounties) {
      columns.push({ title: 'Total', align: 'right', get: p => formatEuro(p.prize + p.bounty_collected) });
    }
    columns.push({
      title: 'Net',
      align: 'right',
      get: p => formatEuro(p.prize + p.bounty_collected - entryPrice * (1 + (p.recave_count || 0)), { signed: true })
    });
  }

  const rows = leaderboard.map(p => columns.map(c => c.get(p)));
  const widths = columns.map((c, i) => Math.max(c.title.length, ...rows.map(r => r[i].length)));
  const pad = (text, i) => (columns[i].align === 'left' ? text.padEnd(widths[i]) : text.padStart(widths[i]));
  const header = columns.map((c, i) => pad(c.title, i)).join('  ');

  lines.push(`**📊 ${isEnded ? 'Classement final' : 'Classement actuel'}**`);
  lines.push(FENCE);
  lines.push(header.trimEnd());
  lines.push('-'.repeat(header.trimEnd().length));
  rows.forEach(r => lines.push(r.map((cell, i) => pad(cell, i)).join('  ').trimEnd()));
  lines.push(FENCE);
  lines.push('');

  // Éliminations
  if (knockouts.length > 0) {
    const pairs = knockouts.map(ko =>
      ko.eliminator_name
        ? `${ko.eliminator_name} ➜ ${ko.eliminated_name || '?'}`
        : `✖ ${ko.eliminated_name || '?'}`
    );
    const pairWidth = Math.max(...pairs.map(s => s.length));
    const numWidth = String(knockouts.length).length;

    lines.push('**💀 Éliminations**');
    lines.push(FENCE);
    knockouts.forEach((ko, i) => {
      const bounty = getBountyAsInteger(ko.bounty_amount);
      let detail = '';
      if (bounty > 0) {
        if (tournament.type === 'pko') {
          // PKO : prime immédiate (moitié) + augmentation de la prime du tueur
          const immediate = Math.ceil(bounty / 2);
          const increase = bounty - immediate;
          detail = `(+${formatEuro(immediate)}${increase > 0 ? `, prime +${formatEuro(increase)}` : ''})`;
        } else {
          detail = `(+${formatEuro(bounty)})`;
        }
      }
      lines.push(`${String(i + 1).padStart(numWidth)}. ${formatTime(ko.created_at)}  ${pairs[i].padEnd(pairWidth)}  ${detail}`.trimEnd());
    });
    lines.push(FENCE);
    lines.push('');
  }

  // Primes collectées
  const bountyLeaders = leaderboard
    .filter(p => p.bounty_collected > 0)
    .sort((a, b) => b.bounty_collected - a.bounty_collected);
  if (hasBounties && bountyLeaders.length > 0) {
    lines.push('**🎯 Primes collectées**');
    lines.push(bountyLeaders.map(p => `${label(p)} : ${formatEuro(p.bounty_collected)}`).join(' · '));
    lines.push('');
  }

  // Explication du pot
  if (isEnded && hasBounties) {
    const distributable = Math.max(0, totalPrizePool - totalBountiesPaid);
    lines.push(`_Pot à distribuer : ${formatEuro(totalPrizePool)} − ${formatEuro(totalBountiesPaid)} de primes versées = ${formatEuro(distributable)}. Les primes non collectées retournent dans le pot._`);
  }

  return lines.join('\n').trimEnd() + '\n';
}
