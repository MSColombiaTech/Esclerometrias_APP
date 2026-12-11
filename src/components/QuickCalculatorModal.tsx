import React, { useState, useId, useRef } from 'react';
import { Modal } from './ui/Modal';
import { ImpactAngle, CurveModel } from '../types';
import { 
  evaluateSclerometryTest, 
  mpaToPsi, 
  mpaToKgcm2,
  COLOMBIAN_CONCRETE_PRESETS,
  CURVE_MODEL_DESCRIPTIONS,
  generateRealisticReadingsForTargetFc
} from '../utils/sclerometryNorms';
import { 
  Calculator, 
  RotateCcw, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle,
  Compass,
  ArrowRight,
  Info
} from 'lucide-react';

interface QuickCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendToProject?: (readings: number[], angle: ImpactAngle, fcDesign: number) => void;
}

export const QuickCalculatorModal: React.FC<QuickCalculatorModalProps> = ({
  isOpen,
  onClose,
  onSendToProject
}) => {
  const [impactAngle, setImpactAngle] = useState<ImpactAngle>(0);
  const [curveModel, setCurveModel] = useState<CurveModel>('SCHMIDT_N_DIRECT');
  const [readings, setReadings] = useState<number[]>(() => generateRealisticReadingsForTargetFc(26.0, 33.0, 0, 'SCHMIDT_N_DIRECT'));
  const [fcDesignMpa, setFcDesignMpa] = useState<number>(28);
  const fid = useId();
  const readingRefs = useRef<Array<HTMLInputElement | null>>([]);

  if (!isOpen) return null;

  const evaluation = evaluateSclerometryTest(readings, impactAngle, fcDesignMpa, curveModel);

  const handleReadingChange = (index: number, valStr: string) => {
    const digits = valStr.replace(/\D/g, '').slice(0, 2);
    const val = parseInt(digits, 10);
    const updated = [...readings];
    updated[index] = isNaN(val) ? 0 : Math.min(70, Math.max(0, val));
    setReadings(updated);
    // Auto-avance al siguiente campo al completar 2 dígitos
    if (digits.length === 2) {
      const next = readingRefs.current[index + 1];
      if (next) {
        next.focus();
        next.select();
      }
    }
  };

  const handleReset = () => {
    const minT = fcDesignMpa > 0 ? fcDesignMpa * 0.93 : 22.0;
    const maxT = fcDesignMpa > 0 ? fcDesignMpa * 1.15 : 38.0;
    setReadings(generateRealisticReadingsForTargetFc(minT, maxT, impactAngle, curveModel));
  };

  const angleOptions: { angle: ImpactAngle; label: string; icon: string }[] = [
    { angle: 0, label: '0° Horizontal', icon: '➡️' },
    { angle: 90, label: '+90° Arriba', icon: '⬆️' },
    { angle: 45, label: '+45° Arriba', icon: '↗️' },
    { angle: -45, label: '-45° Abajo', icon: '↘️' },
    { angle: -90, label: '-90° Abajo', icon: '⬇️' },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Calculadora Rápida de Campo NTC 3692"
      subtitle="Verificación inmediata de resistencia y descarte estadístico"
      icon={<Calculator className="h-5 w-5" />}
      accent="amber"
      size="md"
    >
        {/* Content */}
        <div className="p-5 space-y-4 overflow-y-auto grow">
          
          {/* Angle Selection */}
          <div>
            <p id={`${fid}-angle`} className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1 mb-1.5">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" /> Ángulo de Disparo (α)
            </p>
            <div role="group" aria-labelledby={`${fid}-angle`} className="grid grid-cols-5 gap-1.5">
              {angleOptions.map((opt) => (
                <button
                  key={opt.angle}
                  type="button"
                  onClick={() => setImpactAngle(opt.angle)}
                  aria-pressed={impactAngle === opt.angle}
                  className={`ios-press min-h-11 p-2 rounded-2xl text-center transition border ${
                    impactAngle === opt.angle
                      ? 'bg-brand-600 dark:bg-brand-500 border-transparent text-white font-semibold shadow-sm'
                      : 'bg-slate-500/10 dark:bg-slate-500/20 border-transparent text-black dark:text-white hover:bg-slate-500/20'
                  }`}
                >
                  <div className="text-sm" aria-hidden="true">{opt.icon}</div>
                  <p className="text-xs mt-0.5 font-medium">{opt.label}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Curve Selection */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor={`${fid}-curve`} className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Curva de Calibración
              </label>
              <span className="text-xs font-mono text-amber-700 dark:text-amber-400 truncate max-w-[200px]">
                {CURVE_MODEL_DESCRIPTIONS[curveModel]?.specimen}
              </span>
            </div>
            <select
              id={`${fid}-curve`}
              value={curveModel}
              onChange={(e) => setCurveModel(e.target.value as CurveModel)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-2 text-sm text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
            >
              <option value="SCHMIDT_N_DIRECT">
                ⭐ Schmidt Original Tipo N - Placa Directa Fábrica (Ábaco kgf/cm² / PSI)
              </option>
              <option value="PROCEQ_N_STANDARD">
                Proceq Schmidt N - Cilindro Estándar Ø15x30 cm (NTC 3692 / NSR-10)
              </option>
              <option value="PROCEQ_N_CUBE">
                Proceq Schmidt N - Probeta Cúbica 150 mm (EN 12504-2 / DIN 1048)
              </option>
              <option value="NSR10_COLOMBIA">
                Ajuste Empírico A — Agregados Colombianos (fórmula propia, no normativa)
              </option>
              <option value="ASTM_POLYNOMIAL">
                Ajuste Empírico B — Polinomio Alternativo (fórmula propia, no normativa)
              </option>
            </select>
          </div>

          {/* Design Strength Preset */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p id={`${fid}-fc`} className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                f'c de Diseño de Referencia
              </p>
              {fcDesignMpa > 0 ? (
                <span className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-400">
                  {fcDesignMpa} MPa ({mpaToPsi(fcDesignMpa)} PSI)
                </span>
              ) : (
                <span className="text-xs font-mono font-semibold text-sky-700 dark:text-sky-400">
                  Sin f'c (Diagnóstico In-Situ)
                </span>
              )}
            </div>
            <div role="group" aria-labelledby={`${fid}-fc`} className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFcDesignMpa(0)}
                aria-pressed={fcDesignMpa === 0}
                className={`ios-press min-h-9 px-3 py-1 rounded-full text-[13px] font-medium transition ${
                  fcDesignMpa === 0
                    ? 'bg-brand-600 text-white font-semibold'
                    : 'bg-slate-500/10 dark:bg-slate-500/20 text-black dark:text-white hover:bg-slate-500/20'
                }`}
              >
                🔍 Sin f'c
              </button>
              {COLOMBIAN_CONCRETE_PRESETS.map(p => (
                <button
                  key={p.mpa}
                  type="button"
                  onClick={() => setFcDesignMpa(p.mpa)}
                  aria-pressed={fcDesignMpa === p.mpa}
                  className={`ios-press min-h-9 px-3 py-1 rounded-full text-[13px] tabular-nums transition ${
                    fcDesignMpa === p.mpa
                      ? 'bg-brand-600 dark:bg-brand-500 text-white font-semibold'
                      : 'bg-slate-500/10 dark:bg-slate-500/20 text-black dark:text-white hover:bg-slate-500/20'
                  }`}
                >
                  {p.mpa} MPa
                </button>
              ))}
            </div>
          </div>

          {/* 10 Readings Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p id={`${fid}-readings`} className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                10 Lecturas de Rebote (R)
              </p>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-9 px-2 rounded-xl text-xs text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 font-medium"
                title="Generar una nueva muestra de lecturas"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Nueva muestra
              </button>
            </div>

            <div role="group" aria-labelledby={`${fid}-readings`} className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {readings.map((val, idx) => {
                const isExcluded = evaluation.excludedIndices.includes(idx);
                return (
                  <div key={idx} className="relative">
                    <input
                      ref={(el) => { readingRefs.current[idx] = el; }}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={2}
                      enterKeyHint={idx === readings.length - 1 ? 'done' : 'next'}
                      autoComplete="off"
                      aria-label={`Lectura de rebote ${idx + 1} de ${readings.length}${isExcluded ? ' (descartada por la norma)' : ''}`}
                      aria-invalid={isExcluded || undefined}
                      value={val || ''}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => handleReadingChange(idx, e.target.value)}
                      className={`w-full text-center py-2 px-1 rounded-xl font-mono text-base font-semibold transition border ${
                        isExcluded
                          ? 'bg-rose-500/15 border-rose-500/60 text-rose-700 dark:text-rose-300 line-through'
                          : 'bg-slate-500/10 dark:bg-slate-500/20 border-transparent text-black dark:text-white focus:border-brand-500 focus:bg-white dark:focus:bg-slate-900'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Results Summary Card */}
          <div className="p-4 rounded-[20px] bg-slate-100 dark:bg-slate-800/50 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Resultado NTC 3692
              </span>
              <div className={`px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                evaluation.status === 'CUMPLE'
                  ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40'
                  : evaluation.status === 'DUDOSO'
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40'
                  : evaluation.status === 'NO_CUMPLE'
                  ? 'bg-rose-500/20 text-rose-800 dark:text-rose-300 border border-rose-500/40'
                  : evaluation.status === 'DIAGNOSTICO'
                  ? 'bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-500/40'
                  : 'bg-slate-200 dark:bg-slate-700/50 text-slate-700 dark:text-slate-300'
              }`}>
                {evaluation.status === 'CUMPLE' && <CheckCircle2 className="h-3.5 w-3.5" />}
                {evaluation.status === 'DUDOSO' && <AlertTriangle className="h-3.5 w-3.5" />}
                {evaluation.status === 'NO_CUMPLE' && <XCircle className="h-3.5 w-3.5" />}
                {evaluation.status === 'DIAGNOSTICO' && <Info className="h-3.5 w-3.5" />}
                <span>
                  {evaluation.status === 'DIAGNOSTICO'
                    ? 'DIAGNÓSTICO IN-SITU'
                    : `${evaluation.status.replace('_', ' ')} (${evaluation.complianceRatio}%)`}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
                <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">R Corregido</p>
                <p className="text-lg font-mono font-semibold text-slate-900 dark:text-white">{evaluation.meanCorrected}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400">ΔR: {evaluation.correctionAngle}</p>
              </div>

              <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
                <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">f'c Estimado</p>
                <p className="text-lg font-mono font-semibold text-amber-700 dark:text-amber-400">{(evaluation.estimatedFcPsi ?? 0).toLocaleString()} PSI</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">{evaluation.estimatedFcMpa ?? 0} MPa • {evaluation.estimatedFcKgcm2 ?? 0} kg/cm²</p>
              </div>

              <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
                <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">kg/cm²</p>
                <p className="text-lg font-mono font-semibold text-sky-700 dark:text-sky-400">{evaluation.estimatedFcKgcm2}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400">CV: {evaluation.cov}%</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">
              {evaluation.statusNotes}
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={onClose}
              className="ios-press min-h-11 px-5 py-2 rounded-full bg-slate-500/10 dark:bg-slate-500/25 hover:bg-slate-500/20 text-brand-600 dark:text-brand-400 text-[15px] font-medium transition"
            >
              Cerrar
            </button>

            {onSendToProject && (
              <button
                type="button"
                onClick={() => {
                  onSendToProject(readings, impactAngle, fcDesignMpa);
                  onClose();
                }}
                className="ios-press min-h-11 px-5 py-2 rounded-full bg-brand-600 hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400 text-white text-[15px] font-semibold flex items-center gap-1.5 shadow-sm transition"
              >
                <span>Usar en Nuevo Ensayo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

        </div>
    </Modal>
  );
};
