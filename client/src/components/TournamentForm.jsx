import React, { useState, useEffect } from 'react';
import { createTournament, previewTournament, formatNumber, formatCurrency } from '../utils/api';
import { useLanguage } from '../contexts/LanguageContext';

const TYPES = [
  { value: 'icm', label: 'type.icm', desc: 'form.type.icm.desc' },
  { value: 'ko', label: 'type.ko', desc: 'form.type.ko.desc' },
  { value: 'mystery_ko', label: 'type.mystery_ko', desc: 'form.type.mystery_ko.desc' },
  { value: 'pko', label: 'type.pko', desc: 'form.type.pko.desc' }
];

const START_SB_OPTIONS = [5, 10, 25, 50, 100];
const STARTING_STACK_OPTIONS = [5000, 10000, 15000, 20000, 30000];
const LEVEL_MINUTES_OPTIONS = [10, 15, 20, 30];
const BLIND_SPEED_OPTIONS = ['slow', 'medium', 'fast'];

const ICM_PAYOUT_STRUCTURES = [
  { value: 'standard', text: '50 / 30 / 20' },
  { value: 'two_places', text: '60 / 40' },
  { value: 'winner_takes_all', key: 'form.struct.winner_takes_all' }
];

// Tableaux des structures prédéfinies (pour la note explicative)
const PRESET_TABLES = {
  standard: [50, 30, 20],
  two_places: [60, 40]
};

// Répartition personnalisée xx:yy[:zz...] : 2 à 10 nombres de 1 à 99, somme = 100
const parseCustomPayout = (value) => {
  const trimmed = value.trim();
  if (!/^\d{1,2}(:\d{1,2}){1,9}$/.test(trimmed)) return null;
  const parts = trimmed.split(':').map(Number);
  if (parts.some(p => p < 1 || p > 99)) return null;
  if (parts.reduce((sum, p) => sum + p, 0) !== 100) return null;
  return parts;
};

const selectedClass = (selected) => `
  p-3 rounded-lg border text-center transition-all
  ${selected
    ? 'border-gold-500 bg-gold-500/10 text-gold-400'
    : 'border-white/10 hover:border-white/30 text-gray-300'}
`;

export default function TournamentForm({ onCreated, onCancel, token }) {
  const { t, lang } = useLanguage();
  const [formData, setFormData] = useState({
    name: '',
    max_players: 8,
    max_recave: 0,
    type: 'icm',
    entry_price: 20,
    start_sb: 25,
    level_count: 12,
    break_every: 3,
    breaks_enabled: true,
    level_minutes: 20,
    starting_stack: 10000,
    bba_start_level: 0,
    blind_speed: 'medium',
    icm_payout_structure: 'winner_takes_all',
    custom_payout: ''
  });

  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch preview when form changes
  useEffect(() => {
    const fetchPreview = async () => {
      try {
        const data = await previewTournament({
          max_players: formData.max_players,
          max_recave: formData.max_recave,
          entry_price: formData.entry_price,
          start_sb: formData.start_sb,
          level_count: formData.level_count,
          break_every: formData.break_every,
          level_minutes: formData.level_minutes,
          breaks_enabled: formData.breaks_enabled,
          starting_stack: formData.starting_stack,
          bba_start_level: formData.bba_start_level,
          blind_speed: formData.blind_speed,
        });
        setPreview(data);
      } catch (err) {
        console.error('Preview error:', err);
      }
    };

    fetchPreview();
  }, [formData.max_players, formData.max_recave, formData.entry_price, formData.start_sb, formData.level_count, formData.break_every, formData.level_minutes, formData.breaks_enabled, formData.starting_stack, formData.bba_start_level, formData.blind_speed]);

  // BBA : du niveau 3 jusqu'à 2/3 du nombre de niveaux (arrondi inférieur), ou désactivé
  const levelCountValue = parseInt(formData.level_count) || 12;
  const maxBbaLevel = Math.floor((levelCountValue * 2) / 3);
  const bbaOptions = [0, ...Array.from({ length: Math.max(0, maxBbaLevel - 2) }, (_, i) => i + 3)];

  // Si le nombre de niveaux baisse, ramène le BBA dans la liste disponible
  useEffect(() => {
    setFormData(prev => {
      if (prev.bba_start_level <= maxBbaLevel) return prev;
      return { ...prev, bba_start_level: maxBbaLevel >= 3 ? maxBbaLevel : 0 };
    });
  }, [maxBbaLevel]);

  // Répartition personnalisée : active dès qu'un texte est saisi, valide seulement si le format est correct
  const customActive = formData.custom_payout.trim() !== '';
  const customValid = customActive && parseCustomPayout(formData.custom_payout) !== null;

  // Note explicative sous les structures de gains
  const ordinalLabel = (n) => {
    if (lang === 'fr') return n === 1 ? '1er' : `${n}e`;
    const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th' }[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)];
    return `${n}${suffix}`;
  };
  const payoutTableText = (parts) =>
    parts.map((pct, i) => t('form.payoutNote.place', { place: ordinalLabel(i + 1), pct })).join(' | ') + t('form.payoutNote.suffix');
  const payoutNote = () => {
    if (customValid) return payoutTableText(parseCustomPayout(formData.custom_payout));
    if (customActive) return t('form.customPayoutNote');
    if (formData.icm_payout_structure === 'winner_takes_all') return t('form.payoutNote.wta');
    return payoutTableText(PRESET_TABLES[formData.icm_payout_structure] || PRESET_TABLES.standard);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const tournament = await createTournament(formData, token);
      onCreated(tournament);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Tableau des blinds : une ligne pour chaque niveau, et une ligne de pause après les niveaux 3, 6, 9...
  const renderBlindTable = () => {
    const levels = preview.blindLevels;
    const rows = [];
    levels.forEach((level, i) => {
      const levelNumber = i + 1;
      rows.push(
        <tr key={`level-${levelNumber}`} className="border-t border-white/5">
          <td className="py-2 px-3 text-gray-500">{levelNumber}</td>
          <td className="py-2 px-3 text-gold-400">{formatNumber(level.sb)}</td>
          <td className="py-2 px-3 text-gold-300">{formatNumber(level.bb)}</td>
          <td className="py-2 px-3 text-emerald-400">{level.ante > 0 ? formatNumber(level.ante) : '—'}</td>
          <td className="py-2 px-3 text-white">{t('form.minutes', { n: preview.levelMinutes })}</td>
        </tr>
      );
      if (levelNumber % preview.breakFrequency === 0 && levelNumber < levels.length) {
        rows.push(
          <tr key={`break-${levelNumber}`} className="bg-amber-500/10 text-amber-300">
            <td className="py-1 px-3">-</td>
            <td colSpan={3} className="py-1 px-3 text-center text-xs font-semibold tracking-widest">
              {t('form.breakLabel')}
            </td>
            <td className="py-1 px-3">{t('form.minutes', { n: preview.breakMinutes })}</td>
          </tr>
        );
      }
    });

    return (
      <table className="w-full text-sm font-mono">
        <thead>
          <tr className="text-gray-500 text-xs uppercase tracking-wider">
            <th className="py-2 px-3 text-left">#</th>
            <th className="py-2 px-3 text-left">SB</th>
            <th className="py-2 px-3 text-left">BB</th>
            <th className="py-2 px-3 text-left">Ante</th>
            <th className="py-2 px-3 text-left">{t('form.duration')}</th>
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="p-4 bg-red-900/50 border border-red-500/50 rounded-lg text-red-200">
          {error}
        </div>
      )}

      {/* Tournament Name */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.name')}
        </label>
        <input
          type="text"
          value={formData.name}
          onChange={(e) => updateField('name', e.target.value)}
          className="input"
          placeholder={t('form.namePlaceholder')}
          required
        />
      </div>

      {/* Type Selection */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.type')}
        </label>
        <div className="grid grid-cols-2 gap-3">
          {TYPES.map(type => (
            <button
              key={type.value}
              type="button"
              onClick={() => updateField('type', type.value)}
              className={`
                p-4 rounded-lg border text-center transition-all
                ${formData.type === type.value
                ? 'border-gold-500 bg-gold-500/10 text-gold-400'
                : 'border-white/10 hover:border-white/30 text-gray-300'}
              `}
            >
              <div className="font-semibold">{t(type.label)}</div>
              <div className="text-xs text-gray-500 mt-1">{t(type.desc)}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Number inputs row */}
      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-400 mb-2">
            {t('common.maxPlayers')}
          </label>
          <select
            value={formData.max_players}
            onChange={(e) => updateField('max_players', parseInt(e.target.value))}
            className="select"
          >
            {[3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20].map(n => (
              <option key={n} value={n}>{t('form.playersOption', { n })}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-400 mb-2">
            {t('common.maxRecaves')}
          </label>
          <select
            value={formData.max_recave}
            onChange={(e) => updateField('max_recave', parseInt(e.target.value))}
            className="select"
          >
            {[0, 1, 2, 3, 4, 5, 6, 8, 10].map(n => (
              <option key={n} value={n}>{n === 0 ? t('form.none') : n}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-400 mb-2">
            {t('form.entryPrice')}
          </label>
          <input
            type="number"
            min={0}
            step={1}
            value={formData.entry_price}
            onChange={(e) => updateField('entry_price', e.target.value === '' ? '' : parseFloat(e.target.value))}
            className="input py-2"
          />
        </div>
      </div>

      {/* ICM Distribution Settings - show for ICM, KO, and PKO tournaments */}
      {(formData.type === 'icm' || formData.type === 'ko' || formData.type === 'pko') && (
        <>
          {/* ICM Payout Structure */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">
              {t('form.payoutStructure')}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {ICM_PAYOUT_STRUCTURES.map(option => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, icm_payout_structure: option.value, custom_payout: '' }))}
                  className={selectedClass(!customActive && formData.icm_payout_structure === option.value)}
                >
                  <div className="font-semibold text-sm font-mono">{option.key ? t(option.key) : option.text}</div>
                </button>
              ))}
              <input
                type="text"
                value={formData.custom_payout}
                onChange={(e) => updateField('custom_payout', e.target.value)}
                placeholder="xx:yy:zz"
                className={`input py-2 font-mono text-center ${
                  !customActive ? '' : customValid ? 'border-gold-500 bg-gold-500/10 text-gold-400' : 'border-red-500 text-red-300'
                }`}
              />
            </div>
            {customActive && !customValid && (
              <p className="text-xs text-red-400 mt-1">{t('form.customInvalid')}</p>
            )}
            <p className="text-xs text-gray-500 mt-1 truncate">{payoutNote()}</p>
          </div>
        </>
      )}

      {/* Starting stack */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('common.startingStack')}
        </label>
        <div className="grid grid-cols-5 gap-2">
          {STARTING_STACK_OPTIONS.map(stack => (
            <button
              key={stack}
              type="button"
              onClick={() => updateField('starting_stack', stack)}
              className={selectedClass(formData.starting_stack === stack)}
            >
              <div className="font-semibold text-sm font-mono">{stack / 1000}k</div>
            </button>
          ))}
        </div>
      </div>

      {/* Starting SB */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.startSb')}
        </label>
        <div className="grid grid-cols-5 gap-2">
          {START_SB_OPTIONS.map(sb => (
            <button
              key={sb}
              type="button"
              onClick={() => updateField('start_sb', sb)}
              className={selectedClass(formData.start_sb === sb)}
            >
              <div className="font-semibold text-sm font-mono">{formatNumber(sb)}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Level duration */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.levelDuration')}
        </label>
        <div className="grid grid-cols-4 gap-2">
          {LEVEL_MINUTES_OPTIONS.map(minutes => (
            <button
              key={minutes}
              type="button"
              onClick={() => updateField('level_minutes', minutes)}
              className={selectedClass(formData.level_minutes === minutes)}
            >
              <div className="font-semibold text-sm">{t('form.minutes', { n: minutes })}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Breaks toggle: a break lasts as long as a level */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.breaks')}
        </label>
        <button
          type="button"
          role="switch"
          aria-checked={formData.breaks_enabled}
          onClick={() => updateField('breaks_enabled', !formData.breaks_enabled)}
          className={`w-full ${selectedClass(formData.breaks_enabled)}`}
        >
          <div className="font-semibold text-sm">{t(formData.breaks_enabled ? 'form.breaksOn' : 'form.breaksOff')}</div>
        </button>
      </div>

      {/* Starting stack */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.blindSpeed')}
        </label>
        <div className="grid grid-cols-3 gap-2">
          {BLIND_SPEED_OPTIONS.map(speed => (
            <button
              key={speed}
              type="button"
              onClick={() => updateField('blind_speed', speed)}
              className={selectedClass(formData.blind_speed === speed)}
            >
              <div className="font-semibold text-sm font-mono capitalize">{speed}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Number of levels, break interval and BBA start level */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-400 mb-2">
            {t('form.levelCount')}
          </label>
          <input
            type="number"
            min={1}
            max={20}
            value={formData.level_count}
            onChange={(e) => updateField('level_count', e.target.value === '' ? '' : parseInt(e.target.value))}
            className="input py-2"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-400 mb-2">
            {t('form.breakEvery')}
          </label>
          <input
            type="number"
            min={1}
            max={20}
            value={formData.break_every}
            onChange={(e) => updateField('break_every', e.target.value === '' ? '' : parseInt(e.target.value))}
            disabled={!formData.breaks_enabled}
            className="input py-2 disabled:opacity-40"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-400 mb-2">
            {t('form.bba')}
          </label>
          <select
            value={formData.bba_start_level}
            onChange={(e) => updateField('bba_start_level', parseInt(e.target.value))}
            className="select py-2"
          >
            {bbaOptions.map(n => (
              <option key={n} value={n}>{n === 0 ? t('form.bbaDisabled') : t('common.level', { n })}</option>
            ))}
          </select>
        </div>
      </div>



      {/* Preview Section */}
      {!preview ? (
        <div className="p-5 bg-casino-black/50 rounded-xl border border-white/5 text-center text-gray-500">
          {t('form.loadingPreview')}
        </div>
      ) : (
        <div className="p-5 bg-casino-black/50 rounded-xl border border-white/5 space-y-4">
          <h3 className="font-display text-lg gold-text">{t('form.preview')}</h3>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-gray-500 text-xs uppercase tracking-wider">{t('common.totalStack')}</div>
              <div className="text-xl font-mono text-gold-400">{formatNumber(preview.startingStack * (formData.max_players + formData.max_recave) / 1000)}k</div>
            </div>
            <div>
              <div className="text-gray-500 text-xs uppercase tracking-wider">{t('common.prizePool')}</div>
              {(formData.type === 'ko' || formData.type === 'pko' || formData.type === 'mystery_ko') && (
                  <div className="text-xl font-mono text-emerald-400">{formatCurrency(preview.prizePool / 2)}</div>
              )}
              {(formData.type === 'icm') && (
                <div className="text-xl font-mono text-emerald-400">{formatCurrency(preview.prizePool)}</div>
              )}
            </div>
            {(formData.type === 'ko' || formData.type === 'pko' || formData.type === 'mystery_ko') && (
              <div>
                <div className="text-gray-500 text-xs uppercase tracking-wider">{t('display.bountiesPaid')}</div>
                <div className="text-xl font-mono text-emerald-400">{formatCurrency(preview.prizePool / 2)}</div>
              </div>
            )}

            <div>
              <div className="text-gray-500 text-xs uppercase tracking-wider">{t('form.estDuration')}</div>
              <div className="text-xl font-mono text-white">{preview.estimatedDuration}</div>
            </div>
          </div>

          <a
            href="https://www.pokerhomegames.app/repartition-jetons/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block text-sm text-gold-400 underline underline-offset-4 hover:text-gold-300"
          >
            {t('form.chipDistributionLink')} ↗
          </a>

          {/* Blind structure */}
          <div>
            <div className="text-gray-500 text-xs uppercase tracking-wider mb-2">{t('common.blindStructure')}</div>
            <div className="rounded-lg border border-white/5 overflow-hidden max-h-96 overflow-y-auto">
              {renderBlindTable()}
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-4 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="btn btn-outline flex-1"
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          disabled={loading || !formData.name || formData.entry_price === '' || (customActive && !customValid)}
          className="btn btn-gold flex-1"
        >
          {loading ? t('form.creating') : t('form.submit')}
        </button>
      </div>
    </form>
  );
}
