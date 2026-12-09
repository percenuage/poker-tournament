import React, { useState, useEffect } from 'react';
import { previewTournament, formatNumber, formatCurrency } from '../utils/api';
import ChipStack from './ChipStack';
import BlindLevel from './BlindLevel';
import { useLanguage } from '../contexts/LanguageContext';

const SPEEDS = [
  { value: 'turbo', label: 'form.speed.turbo', desc: 'form.speed.turbo.desc' },
  { value: 'normal', label: 'form.speed.normal', desc: 'form.speed.normal.desc' },
  { value: 'slow', label: 'form.speed.slow', desc: 'form.speed.slow.desc' }
];

const TYPES = [
  { value: 'icm', label: 'type.icm', desc: 'form.type.icm.desc' },
  { value: 'ko', label: 'type.ko', desc: 'form.type.ko.desc' },
  { value: 'mystery_ko', label: 'type.mystery_ko', desc: 'form.type.mystery_ko.desc' },
  { value: 'pko', label: 'type.pko', desc: 'form.type.pko.desc' }
];

const BLIND_DEPTHS = [
  { value: 30, label: 'form.depth.30', desc: '30 BB' },
  { value: 50, label: 'form.depth.50', desc: '50 BB' },
  { value: 75, label: 'form.depth.75', desc: '75 BB' },
  { value: 100, label: 'form.depth.100', desc: '100 BB' },
  { value: 150, label: 'form.depth.150', desc: '150 BB' }
];

const BLIND_INCREASES = [
  { value: 1.15, label: 'form.inc.veryslow', desc: '1.15x' },
  { value: 1.2, label: 'form.inc.slow', desc: '1.2x' },
  { value: 1.25, label: 'form.inc.standard', desc: '1.25x' },
  { value: 1.3, label: 'form.inc.fast', desc: '1.3x' },
  { value: 1.4, label: 'form.inc.veryfast', desc: '1.4x' },
  { value: 1.5, label: 'form.inc.turbo', desc: '1.5x' },
  { value: 1.75, label: 'form.inc.hyper', desc: '1.75x' },
  { value: 2.0, label: 'form.inc.ultra', desc: '2.0x' }
];

const ICM_PAYOUT_PERCENTAGES = [
  { value: 10 },
  { value: 15 },
  { value: 20 },
  { value: 25 },
  { value: 30 },
  { value: 50 }
];

const ICM_PAYOUT_STRUCTURES = [
  { value: 'standard', label: 'form.struct.standard', desc: 'form.struct.standard.desc' },
  { value: 'steep', label: 'form.struct.steep', desc: 'form.struct.steep.desc' },
  { value: 'flat', label: 'form.struct.flat', desc: 'form.struct.flat.desc' },
  { value: 'winner_takes_all', label: 'form.struct.winner_takes_all', desc: 'form.struct.winner_takes_all.desc' }
];

const DEFAULT_SETTINGS = {
  name: '',
  speed: 'normal',
  max_players: 8,
  max_reentries: 1,
  type: 'icm',
  entry_price: 20,
  starting_blind_depth: 50,
  blind_increase_rate: 1.25,
  bba_start_level: 6,
  icm_payout_percentage: 20,
  icm_payout_structure: 'standard'
};

/**
 * Formulaire des paramètres d'un tournoi.
 * - initialData : valeurs de départ (défaut si absent)
 * - onSave(formData) : appelé à la validation
 * - readOnly : tous les champs sont désactivés (tournoi déjà lancé)
 */
export default function TournamentForm({ initialData, onSave, onCancel, readOnly = false }) {
  const { t } = useLanguage();
  const [formData, setFormData] = useState(() => ({ ...DEFAULT_SETTINGS, ...initialData }));

  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch preview when form changes
  useEffect(() => {
    const fetchPreview = async () => {
      try {
        const data = await previewTournament({
          speed: formData.speed,
          max_players: formData.max_players,
          max_reentries: formData.max_reentries,
          entry_price: formData.entry_price,
          starting_blind_depth: formData.starting_blind_depth,
          blind_increase_rate: formData.blind_increase_rate,
          bba_start_level: formData.bba_start_level
        });
        setPreview(data);
      } catch (err) {
        console.error('Preview error:', err);
      }
    };

    fetchPreview();
  }, [formData.speed, formData.max_players, formData.max_reentries, formData.entry_price, formData.starting_blind_depth, formData.blind_increase_rate, formData.bba_start_level]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await onSave(formData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <fieldset disabled={readOnly} className="space-y-6">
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

      {/* Speed Selection */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('common.speed')}
        </label>
        <div className="grid grid-cols-3 gap-3">
          {SPEEDS.map(speed => (
            <button
              key={speed.value}
              type="button"
              onClick={() => updateField('speed', speed.value)}
              className={`
                p-4 rounded-lg border text-center transition-all
                ${formData.speed === speed.value
                ? 'border-gold-500 bg-gold-500/10 text-gold-400'
                : 'border-white/10 hover:border-white/30 text-gray-300'}
              `}
            >
              <div className="font-semibold">{t(speed.label)}</div>
              <div className="text-xs text-gray-500 mt-1">{t(speed.desc)}</div>
            </button>
          ))}
        </div>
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

      {/* Starting Blind Depth Selection */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.depth')}
        </label>
        <div className="grid grid-cols-5 gap-2">
          {BLIND_DEPTHS.map(depth => (
            <button
              key={depth.value}
              type="button"
              onClick={() => updateField('starting_blind_depth', depth.value)}
              className={`
                p-3 rounded-lg border text-center transition-all
                ${formData.starting_blind_depth === depth.value
                ? 'border-gold-500 bg-gold-500/10 text-gold-400'
                : 'border-white/10 hover:border-white/30 text-gray-300'}
              `}
            >
              <div className="font-semibold text-sm">{t(depth.label)}</div>
              <div className="text-xs text-gray-500 mt-1">{depth.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Blind Increase Rate Selection */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.increase')}
        </label>
        <div className="grid grid-cols-4 gap-2">
          {BLIND_INCREASES.map(increase => (
            <button
              key={increase.value}
              type="button"
              onClick={() => updateField('blind_increase_rate', increase.value)}
              className={`
                p-3 rounded-lg border text-center transition-all
                ${formData.blind_increase_rate === increase.value
                ? 'border-gold-500 bg-gold-500/10 text-gold-400'
                : 'border-white/10 hover:border-white/30 text-gray-300'}
              `}
            >
              <div className="font-semibold text-sm">{t(increase.label)}</div>
              <div className="text-xs text-gray-500 mt-1">{increase.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* BBA Start Level */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-2">
          {t('form.bba')}
        </label>
        <select
          value={formData.bba_start_level}
          onChange={(e) => updateField('bba_start_level', parseInt(e.target.value))}
          className="select"
        >
          {[3, 4, 5, 6, 7, 8, 9, 10, 12, 15].map(n => (
            <option key={n} value={n}>{t('common.level', { n })}</option>
          ))}
        </select>
        <p className="text-xs text-gray-500 mt-1">
          {t('form.bbaNote')}
        </p>
      </div>

      {/* ICM Distribution Settings - show for ICM, KO, and PKO tournaments */}
      {(formData.type === 'icm' || formData.type === 'ko' || formData.type === 'pko') && (
        <>
          {/* ICM Payout Percentage */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">
              {t('form.payoutPct')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {ICM_PAYOUT_PERCENTAGES.map(option => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => updateField('icm_payout_percentage', option.value)}
                  className={`
                    p-3 rounded-lg border text-center transition-all
                    ${formData.icm_payout_percentage === option.value
                    ? 'border-gold-500 bg-gold-500/10 text-gold-400'
                    : 'border-white/10 hover:border-white/30 text-gray-300'}
                  `}
                >
                  <div className="font-semibold text-sm">{t('form.payoutPct.label', { pct: option.value })}</div>
                  <div className="text-xs text-gray-500 mt-1">{t('form.payoutPct.desc', { pct: option.value })}</div>
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {t('form.payoutPctNote')}
              {(formData.type === 'ko' || formData.type === 'pko') && (
                <span className="block mt-1 text-amber-400">
                  {t('form.koNote')}
                </span>
              )}
            </p>
          </div>

          {/* ICM Payout Structure */}
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">
              {t('form.payoutStructure')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {ICM_PAYOUT_STRUCTURES.map(option => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => updateField('icm_payout_structure', option.value)}
                  className={`
                    p-3 rounded-lg border text-center transition-all
                    ${formData.icm_payout_structure === option.value
                    ? 'border-gold-500 bg-gold-500/10 text-gold-400'
                    : 'border-white/10 hover:border-white/30 text-gray-300'}
                  `}
                >
                  <div className="font-semibold text-sm">{t(option.label)}</div>
                  <div className="text-xs text-gray-500 mt-1">{t(option.desc)}</div>
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {t('form.payoutStructureNote')}
            </p>
          </div>
        </>
      )}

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
            {[4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20].map(n => (
              <option key={n} value={n}>{t('form.playersOption', { n })}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-400 mb-2">
            {t('common.maxReentries')}
          </label>
          <select
            value={formData.max_reentries}
            onChange={(e) => updateField('max_reentries', parseInt(e.target.value))}
            className="select"
          >
            {[0, 1, 2, 3, 5, 10].map(n => (
              <option key={n} value={n}>{n === 0 ? t('form.none') : n}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-400 mb-2">
            {t('form.entryPrice')}
          </label>
          <select
            value={formData.entry_price}
            onChange={(e) => updateField('entry_price', parseFloat(e.target.value))}
            className="select"
          >
            {[5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200].map(n => (
              <option key={n} value={n}>{formatCurrency(n)}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Preview Section */}
      {preview && (
        <div className="p-5 bg-casino-black/50 rounded-xl border border-white/5 space-y-4">
          <h3 className="font-display text-lg gold-text">{t('form.preview')}</h3>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-gray-500 text-xs uppercase tracking-wider">{t('common.startingStack')}</div>
              <div className="text-xl font-mono text-gold-400">{formatNumber(preview.startingStack)}</div>
            </div>
            <div>
              <div className="text-gray-500 text-xs uppercase tracking-wider">{t('common.prizePool')}</div>
              <div className="text-xl font-mono text-emerald-400">{formatCurrency(preview.prizePool)}</div>
            </div>
            <div>
              <div className="text-gray-500 text-xs uppercase tracking-wider">{t('form.levelDuration')}</div>
              <div className="text-xl font-mono text-white">{t('form.minutes', { n: preview.levelMinutes })}</div>
            </div>
            <div>
              <div className="text-gray-500 text-xs uppercase tracking-wider">{t('form.estDuration')}</div>
              <div className="text-xl font-mono text-white">{preview.estimatedDuration}</div>
            </div>
          </div>

          {/* Chip Distribution */}
          <div>
            <div className="text-gray-500 text-xs uppercase tracking-wider mb-2">{t('common.chipDistribution')}</div>
            <ChipStack distribution={preview.chipDistribution} />
          </div>

          {/* Blind levels */}
          <div>
            <div className="text-gray-500 text-xs uppercase tracking-wider mb-2">{t('common.blindStructure')}</div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {preview.blindLevels.map((level, i) => (
                <div key={i} className="p-2 bg-casino-gray/50 rounded text-center">
                  <div className="text-xs text-gray-500">{t('common.level', { n: i + 1 })}</div>
                  <div className="font-mono text-sm">
                    <span className="text-gold-400">{level.sb}</span>
                    <span className="text-gray-600">/</span>
                    <span className="text-gold-300">{level.bb}</span>
                  </div>
                  {level.ante > 0 && (
                    <div className="text-xs text-emerald-500">A: {level.ante}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      </fieldset>

      {/* Actions */}
      <div className="flex gap-4 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="btn btn-outline flex-1"
        >
          {readOnly ? t('common.close') : t('common.cancel')}
        </button>
        {!readOnly && (
          <button
            type="submit"
            disabled={loading || !formData.name}
            className="btn btn-gold flex-1"
          >
            {loading ? t('form.saving') : t('common.save')}
          </button>
        )}
      </div>
    </form>
  );
}
