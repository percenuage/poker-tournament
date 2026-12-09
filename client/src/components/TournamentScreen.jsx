import React, { useEffect, useState } from 'react';
import { formatCurrency, formatNumber, formatTime } from '../utils/api';
import { formatClock } from '../utils/locale';
import { useLanguage } from '../contexts/LanguageContext';
import Leaderboard from './Leaderboard';

const EN_ORDINAL_SUFFIX = { one: 'st', two: 'nd', few: 'rd', other: 'th' };

function ordinal(n, lang) {
  if (lang === 'fr') return n === 1 ? '1er' : `${n}e`;
  return `${n}${EN_ORDINAL_SUFFIX[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)]}`;
}

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// La pause démarre à l'entrée dans un niveau multiple de breakFrequency (voir server/index.js).
// Temps = reste du niveau courant + niveaux complets intermédiaires.
function secondsUntilNextBreak(tournament, remaining) {
  const freq = tournament.blindStructure?.breakFrequency;
  const levelSeconds = (tournament.blindStructure?.levelMinutes || 0) * 60;
  if (!freq || !levelSeconds) return null;
  const current = tournament.current_level;
  const nextBreakLevel = (Math.floor(current / freq) + 1) * freq;
  return remaining + (nextBreakLevel - current - 1) * levelSeconds;
}

/**
 * Écran de tournoi partagé entre la page hôte et l'affichage TV.
 * Les props `leading`, `actions`, `controls` et `playerActions` ne sont
 * fournies que côté hôte : l'affichage TV reste en lecture seule.
 */
export default function TournamentScreen({ tournament, remaining, leading, actions, controls, playerActions }) {
  const { t, lang } = useLanguage();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const stats = tournament.stats || {};
  const entries = tournament.entries || [];
  const status = tournament.status;
  const isPending = status === 'pending';
  const isPaused = status === 'paused';
  const isEnded = status === 'ended';
  const isRunning = status === 'running';
  const isBreak = !!stats.isBreak;

  const timerColor = remaining <= 30
    ? 'text-red-500 animate-pulse'
    : remaining <= 60
      ? 'text-amber-400'
      : 'text-gold-400';

  const totalSeconds = isBreak
    ? (stats.breakMinutes || 0) * 60
    : (stats.levelMinutes || 0) * 60;
  const progress = totalSeconds > 0
    ? Math.min(100, Math.max(0, (remaining / totalSeconds) * 100))
    : 0;

  const nextBreakSeconds = (isRunning || isPaused) && !isBreak
    ? secondsUntilNextBreak(tournament, remaining)
    : null;

  const reentries = entries.filter(e => e.entry_number > 1).length;
  const orderedEntries = [
    ...entries.filter(e => !e.is_eliminated),
    ...entries.filter(e => e.is_eliminated)
  ];
  const payouts = (stats.payouts || [])
    .map((amount, i) => ({ place: i + 1, amount }))
    .filter(p => p.amount > 0);

  const statusLabel = isPending
    ? t('display.waiting')
    : isPaused
      ? t('display.paused')
      : isEnded
        ? t('display.ended')
        : null;

  const currentBlind = stats.currentBlind;
  const nextBlind = stats.nextBlind;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-casino-dark to-casino-black">
      {/* En-tête */}
      <header className="border-b border-white/5 bg-casino-black/50 backdrop-blur-sm">
        <div className="max-w-[1920px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {leading}
            <div className="card px-4 py-2 font-display text-xl sm:text-2xl font-bold text-white">
              {formatClock(now)}
            </div>
          </div>

          <div className="flex-1 min-w-0 text-center">
            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold gold-text truncate">
              {tournament.name}
            </h1>
            <p className="text-gray-500 text-sm mt-1 capitalize">
              {t('type.' + tournament.type)} • {t('display.speedFull.' + tournament.speed)}
              {statusLabel && <span className="ml-3 text-amber-400">{statusLabel}</span>}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="card px-4 py-2 text-center min-w-[9rem]">
              <div className="text-[10px] sm:text-xs uppercase tracking-widest text-gray-500">
                {isBreak ? t('display.breakTime') : t('screen.nextBreakIn')}
              </div>
              <div className="font-display text-xl sm:text-2xl font-bold text-white">
                {isBreak
                  ? formatTime(remaining)
                  : nextBreakSeconds !== null
                    ? t('form.minutes', { n: Math.ceil(nextBreakSeconds / 60) })
                    : '—'}
              </div>
            </div>
            {actions}
          </div>
        </div>
      </header>

      {/* Corps */}
      <main className="flex-1 w-full max-w-[1920px] mx-auto p-4 grid grid-cols-1 lg:grid-cols-[minmax(200px,1fr)_minmax(0,2fr)_minmax(260px,1fr)] gap-4">
        {/* Colonne gauche : repères et chiffres */}
        <aside className="flex flex-col gap-4">
          <div className="card p-6 text-center">
            <div className="font-display text-2xl gold-text">♠ {t('app.title')}</div>
          </div>

          <div className="card p-4 text-center">
            <div className="text-xs uppercase tracking-widest text-gray-500">{t('common.players')}</div>
            <div className="font-display text-4xl font-bold mt-1">
              <span className="text-gold-400">{stats.activeEntries || 0}</span>
              <span className="text-gray-600 mx-1">/</span>
              <span className="text-gray-400">{stats.totalEntries || 0}</span>
            </div>
          </div>

          <div className="card p-4 text-center">
            <div className="text-xs uppercase tracking-widest text-gray-500">{t('screen.reentries')}</div>
            <div className="font-display text-4xl font-bold text-white mt-1">{reentries}</div>
          </div>

          <div className="card p-4 text-center">
            <div className="text-xs uppercase tracking-widest text-gray-500">{t('common.avgStack')}</div>
            <div className="font-mono text-3xl font-bold text-white mt-1 break-words">
              {formatNumber(stats.averageStack || tournament.starting_stack)}
            </div>
            {currentBlind?.bb > 0 && (
              <div className="text-gold-400 text-sm font-semibold">
                ({Math.round((stats.averageStack || tournament.starting_stack) / currentBlind.bb)} BB)
              </div>
            )}
          </div>

          <div className="card p-4 text-center">
            <div className="text-xs uppercase tracking-widest text-gray-500">{t('common.prizePool')}</div>
            <div className="font-display text-3xl font-bold text-emerald-400 mt-1 break-words">
              {formatCurrency(stats.totalPrizePool || 0)}
            </div>
          </div>
        </aside>

        {/* Colonne centrale : minuteur, niveau, contrôles */}
        <section className="flex flex-col gap-4">
          <div className="card p-6 sm:p-8 text-center">
            <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-500 mb-2">
              {isBreak ? t('display.breakTime') : t('screen.timeLeft')}
            </div>
            <div className={`timer-display text-6xl sm:text-7xl md:text-8xl xl:text-9xl font-bold ${timerColor}`}>
              {formatTime(remaining)}
            </div>
            <div className="mt-3 h-2 w-full max-w-md mx-auto bg-casino-black rounded-full overflow-hidden">
              <div
                className="h-full bg-gold-500 transition-all duration-1000 ease-linear"
                style={{ width: `${progress}%` }}
              />
            </div>
            {isPaused && (
              <span className="inline-block mt-3 px-3 py-1 rounded-full bg-gold-500/80 text-casino-black text-sm font-bold">
                {t('display.paused')}
              </span>
            )}
          </div>

          {controls && <div className="card p-4">{controls}</div>}

          <div className="card p-5 sm:p-6 text-center">
            <div className="text-xs sm:text-sm uppercase tracking-widest text-gray-500 mb-2">
              {t('common.level', { n: tournament.current_level })}
            </div>
            <div className="flex items-baseline gap-2 sm:gap-4 justify-center flex-wrap">
              <span className="font-mono text-4xl sm:text-5xl md:text-6xl font-bold text-gold-400">
                {formatNumber(currentBlind?.sb || 0)}
              </span>
              <span className="text-2xl sm:text-3xl text-gray-600">/</span>
              <span className="font-mono text-4xl sm:text-5xl md:text-6xl font-bold text-gold-300">
                {formatNumber(currentBlind?.bb || 0)}
              </span>
            </div>
            {currentBlind?.ante > 0 && (
              <div className="mt-2 text-lg">
                <span className="text-gray-500">{t('display.ante')} </span>
                <span className="font-mono text-emerald-400 font-bold">{formatNumber(currentBlind.ante)}</span>
              </div>
            )}
          </div>

          {nextBlind && (
            <div className="card p-4 text-center opacity-80">
              <div className="text-xs uppercase tracking-widest text-gray-600 mb-1">{t('common.nextLevel')}</div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-gray-300">
                {formatNumber(nextBlind.sb)} <span className="text-gray-600">/</span> {formatNumber(nextBlind.bb)}
                {nextBlind.ante > 0 && (
                  <span className="text-base text-gray-500 ml-3">{t('display.ante')} {formatNumber(nextBlind.ante)}</span>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Colonne droite : joueurs ou classement final */}
        <aside className="flex flex-col gap-4">
          {isEnded && tournament.leaderboard ? (
            <Leaderboard
              leaderboard={tournament.leaderboard}
              tournamentStatus={tournament.status}
              tournamentType={tournament.type}
            />
          ) : (
            <div className="card p-4 flex flex-col min-h-[300px]">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
                <h2 className="font-display text-lg font-bold text-white">{t('common.players')}</h2>
                <span className="text-sm text-gray-500">{t('screen.inPlay', { n: stats.activeEntries || 0 })}</span>
              </div>

              {playerActions && <div className="mb-3">{playerActions}</div>}

              <div className="flex-1 overflow-y-auto max-h-[60vh] space-y-1">
                {orderedEntries.length === 0 && (
                  <p className="text-center text-gray-500 py-6">{t('game.noEntries')}</p>
                )}
                {orderedEntries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`flex items-center gap-3 p-2 rounded-lg bg-casino-black/40 ${entry.is_eliminated ? 'opacity-50' : ''}`}
                  >
                    <span className="text-gray-600 text-sm w-6 text-right">{idx + 1}</span>
                    <span className="w-8 h-8 rounded-full bg-casino-gray border border-white/10 flex items-center justify-center text-xs font-bold text-gold-400">
                      {initials(entry.player_name)}
                    </span>
                    <span className={`flex-1 truncate ${entry.is_eliminated ? 'line-through text-gray-500' : 'text-white'}`}>
                      {entry.player_name}
                    </span>
                    {entry.entry_number > 1 && (
                      <span className="text-xs px-1.5 py-0.5 bg-amber-600/30 text-amber-400 rounded">
                        {t('leaderboard.reentry', { n: entry.entry_number })}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </main>

      {/* Barre des gains */}
      {payouts.length > 0 && (
        <footer className="border-t border-white/5 bg-casino-black/50 backdrop-blur-sm">
          <div className="max-w-[1920px] mx-auto px-4 py-3 flex flex-wrap items-center justify-center gap-x-8 gap-y-1 text-sm sm:text-base">
            {payouts.map(p => (
              <span key={p.place} className="text-gray-400">
                <span className="text-gray-500">{ordinal(p.place, lang)} :</span>{' '}
                <span className="font-mono font-bold text-gold-400">{formatCurrency(p.amount)}</span>
              </span>
            ))}
          </div>
        </footer>
      )}
    </div>
  );
}

// Bouton plein écran, partagé par l'hôte et l'affichage TV
export function FullscreenButton({ className = 'btn btn-outline py-2' }) {
  const { t } = useLanguage();
  const toggle = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      document.documentElement.requestFullscreen?.();
    }
  };
  return (
    <button type="button" onClick={toggle} className={className} title={t('screen.fullscreen')}>
      ⤢
    </button>
  );
}
