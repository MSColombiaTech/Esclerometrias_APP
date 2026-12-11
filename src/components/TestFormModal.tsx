import React, { useState, useEffect, useId, useRef } from 'react';
import { 
  SclerometryTest, 
  ElementType, 
  ImpactAngle, 
  SurfaceCondition, 
  CurveModel, 
  TestPhoto 
} from '../types';
import { 
  evaluateSclerometryTest, 
  COLOMBIAN_CONCRETE_PRESETS,
  CURVE_MODEL_DESCRIPTIONS,
  getCarbonationFactor,
  mpaToPsi,
  psiToMpa,
  generateRealisticReadingsForTargetFc
} from '../utils/sclerometryNorms';
import { compressImageFile } from '../utils/imageCompressor';
import { 
  Camera,
  Trash2, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  HelpCircle, 
  Save, 
  Compass, 
  Sparkles,
  Layers,
  Info,
  Dices,
  RotateCcw,
  Wand2
} from 'lucide-react';
import { Modal } from './ui/Modal';
import { useConfirm } from './ui/ConfirmDialog';

interface TestFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (test: SclerometryTest) => void;
  projectId: string;
  initialData?: SclerometryTest | null;
  defaultHammerModel?: string;
  defaultHammerSerial?: string;
}

export const TestFormModal: React.FC<TestFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  projectId,
  initialData,
  defaultHammerModel = 'Schmidt Original Tipo N (2.207 Nm)',
  defaultHammerSerial = 'SCH-N-88492-COL'
}) => {
  // Element Metadata
  const [elementTag, setElementTag] = useState(initialData?.elementTag || '');
  const [elementType, setElementType] = useState<ElementType>(initialData?.elementType || 'Columna');
  const [levelAxis, setLevelAxis] = useState(initialData?.levelAxis || '');
  const initialMpa = initialData 
    ? ((initialData.fcDesignMpa && initialData.fcDesignMpa > 0) 
        ? initialData.fcDesignMpa 
        : (initialData.fcDesignPsi && initialData.fcDesignPsi > 0 ? psiToMpa(initialData.fcDesignPsi) : (initialData.fcDesignMpa === 0 ? 0 : 21)))
    : 21;
  const [fcDesignMpa, setFcDesignMpa] = useState<number>(initialMpa);
  const [concreteAgeDays, setConcreteAgeDays] = useState<number>(initialData?.concreteAgeDays || 28);
  const [hammerModel, setHammerModel] = useState(initialData?.hammerModel || defaultHammerModel);
  const [hammerSerial, setHammerSerial] = useState(initialData?.hammerSerial || defaultHammerSerial);
  
  // Test Parameters
  const [impactAngle, setImpactAngle] = useState<ImpactAngle>(initialData?.impactAngle !== undefined ? initialData.impactAngle : 0);
  const [surfaceCondition, setSurfaceCondition] = useState<SurfaceCondition>(initialData?.surfaceCondition || 'Pulido con piedra Carborundum');
  const [carbonationDepthMm, setCarbonationDepthMm] = useState<number>(initialData?.carbonationDepthMm || 0);
  const [curveModel, setCurveModel] = useState<CurveModel>(initialData?.curveModel || 'SCHMIDT_N_DIRECT');
  
  // Readings (10 to 12 readings)
  const defaultReadings = initialData?.readings 
    ? [...initialData.readings] 
    : generateRealisticReadingsForTargetFc(
        fcDesignMpa > 0 ? fcDesignMpa * 0.95 : 22.0,
        fcDesignMpa > 0 ? fcDesignMpa * 1.15 : 38.0,
        impactAngle,
        curveModel
      );
  while (defaultReadings.length < 10) defaultReadings.push(0);
  
  const [readings, setReadings] = useState<number[]>(defaultReadings);
  const [photos, setPhotos] = useState<TestPhoto[]>(initialData?.photos || []);
  const [notes, setNotes] = useState(initialData?.notes || '');
  const [operatorName, setOperatorName] = useState(initialData?.operatorName || 'Ing. Fredy Piraquive');

  // UI / accesibilidad
  const fid = useId();
  const readingRefs = useRef<Array<HTMLInputElement | null>>([]);
  const { confirm, notify } = useConfirm();

  // Live calculation
  const carbonationFactor = getCarbonationFactor(carbonationDepthMm);
  const evaluation = evaluateSclerometryTest(
    readings, 
    impactAngle, 
    fcDesignMpa, 
    curveModel, 
    carbonationFactor
  );

  // Helper para generar valores de muestra aleatorios y realistas
  const handleGenerateSampleReadings = (mode: 'AUTO' | 'VARIED' | 'CONFORM' | 'DIAGNOSTIC' | 'DOUBTFUL' | 'HIGH' = 'AUTO') => {
    let minT = 22.0;
    let maxT = 38.0;

    if (mode === 'CONFORM' && fcDesignMpa > 0) {
      minT = Number((fcDesignMpa * 0.98).toFixed(1));
      maxT = Number((fcDesignMpa * 1.16).toFixed(1));
    } else if (mode === 'DOUBTFUL' && fcDesignMpa > 0) {
      minT = Number((fcDesignMpa * 0.82).toFixed(1));
      maxT = Number((fcDesignMpa * 0.93).toFixed(1));
    } else if (mode === 'HIGH') {
      minT = 35.0;
      maxT = 46.0;
    } else if (mode === 'DIAGNOSTIC' || fcDesignMpa === 0) {
      // Valores diversos para diagnóstico estructural
      const diagPresets = [
        [20.0, 26.0],
        [24.0, 31.0],
        [27.0, 35.0],
        [31.0, 39.0],
        [22.0, 38.0]
      ];
      const chosen = diagPresets[Math.floor(Math.random() * diagPresets.length)];
      minT = chosen[0];
      maxT = chosen[1];
    } else if (fcDesignMpa > 0) {
      minT = Number((fcDesignMpa * 0.92).toFixed(1));
      maxT = Number((fcDesignMpa * 1.15).toFixed(1));
    }

    const newSample = generateRealisticReadingsForTargetFc(minT, maxT, impactAngle, curveModel);
    setReadings(newSample);
  };

  const handleClearReadings = () => {
    setReadings(Array(10).fill(0));
  };

  useEffect(() => {
    if (initialData) {
      setElementTag(initialData.elementTag);
      setElementType(initialData.elementType);
      setLevelAxis(initialData.levelAxis);
      const mpa = (initialData.fcDesignMpa && initialData.fcDesignMpa > 0)
        ? initialData.fcDesignMpa
        : (initialData.fcDesignPsi && initialData.fcDesignPsi > 0 ? psiToMpa(initialData.fcDesignPsi) : (initialData.fcDesignMpa === 0 ? 0 : 21));
      setFcDesignMpa(mpa);
      setConcreteAgeDays(initialData.concreteAgeDays);
      setImpactAngle(initialData.impactAngle);
      setSurfaceCondition(initialData.surfaceCondition);
      setCarbonationDepthMm(initialData.carbonationDepthMm || 0);
      setCurveModel(initialData.curveModel);
      setReadings([...initialData.readings]);
      setPhotos(initialData.photos || []);
      setNotes(initialData.notes || '');
      setOperatorName(initialData.operatorName || 'Ing. Fredy Piraquive');
    } else if (isOpen) {
      // Generar valores aleatorios diversos únicos al abrir un nuevo registro
      const minT = fcDesignMpa > 0 ? fcDesignMpa * 0.94 : 22.0;
      const maxT = fcDesignMpa > 0 ? fcDesignMpa * 1.14 : 38.0;
      setReadings(generateRealisticReadingsForTargetFc(minT, maxT, impactAngle, curveModel));
    }
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handleReadingChange = (index: number, valStr: string) => {
    const digits = valStr.replace(/\D/g, '').slice(0, 2);
    const val = parseInt(digits, 10);
    const updated = [...readings];
    // 0 = sentinel de "sin escribir aún". Mientras se teclea el primer dígito no forzamos
    // el mínimo de 10 (dejaría de poder escribir "12" si ya saltara a 10 al teclear "1").
    // El máximo de 99 (2 dígitos) sí aplica siempre: no existen lecturas de rebote >99 en la práctica.
    updated[index] = isNaN(val) ? 0 : Math.min(99, val);
    setReadings(updated);
    // Auto-avance: al completar 2 dígitos pasa al siguiente impacto
    if (digits.length === 2) {
      updated[index] = Math.max(10, updated[index]);
      setReadings(updated);
      const next = readingRefs.current[index + 1];
      if (next) {
        next.focus();
        next.select();
      }
    }
  };

  const handleAddReadingSlot = () => {
    if (readings.length < 12) {
      setReadings([...readings, 0]);
    }
  };

  const handleRemoveReadingSlot = (index: number) => {
    if (readings.length > 10) {
      const updated = readings.filter((_, i) => i !== index);
      setReadings(updated);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      try {
        const compressedDataUrl = await compressImageFile(file, 800, 0.68);
        const newPhoto: TestPhoto = {
          id: `photo-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          dataUrl: compressedDataUrl,
          caption: `Ensayo ${elementTag || 'Elemento'}`,
          timestamp: Date.now()
        };
        setPhotos(prev => [...prev, newPhoto]);
      } catch (err) {
        console.error('Error procesando foto:', err);
      }
    }

    e.target.value = '';
  };

  const handleDeletePhoto = (id: string) => {
    setPhotos(prev => prev.filter(p => p.id !== id));
  };

  const handlePresetSelect = (mpa: number) => {
    setFcDesignMpa(mpa);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elementTag.trim()) {
      await notify({
        title: 'Falta el código del elemento',
        message: 'Por favor especifica el código o identificación del elemento (ej: C-101).',
        tone: 'warning'
      });
      return;
    }

    const validNumbers = readings.filter(r => r > 0);
    if (validNumbers.length < 9) {
      const proceed = await confirm({
        title: 'Lecturas incompletas',
        message: 'Se recomiendan al menos 10 impactos según la norma NTC 3692. ¿Deseas guardar con lecturas incompletas?',
        confirmLabel: 'Guardar de todos modos',
        cancelLabel: 'Seguir editando',
        tone: 'warning'
      });
      if (!proceed) {
        return;
      }
    }

    const now = Date.now();
    const testRecord: SclerometryTest = {
      id: initialData?.id || `test-${now}`,
      projectId,
      elementTag: elementTag.trim(),
      elementType,
      levelAxis: levelAxis.trim() || 'No especificado',
      fcDesignMpa,
      fcDesignPsi: mpaToPsi(fcDesignMpa),
      concreteAgeDays,
      hammerModel,
      hammerSerial,
      impactAngle,
      surfaceCondition,
      carbonationDepthMm,
      curveModel,
      readings: validNumbers,
      excludedIndices: evaluation.excludedIndices,
      meanRaw: evaluation.meanRaw,
      correctionAngle: evaluation.correctionAngle,
      meanCorrected: evaluation.meanCorrected,
      stdDev: evaluation.stdDev,
      cov: evaluation.cov,
      estimatedFcMpa: evaluation.estimatedFcMpa,
      estimatedFcKgcm2: evaluation.estimatedFcKgcm2,
      estimatedFcPsi: evaluation.estimatedFcPsi,
      complianceRatio: evaluation.complianceRatio,
      status: evaluation.status,
      statusNotes: evaluation.statusNotes,
      photos,
      notes: notes.trim(),
      operatorName: operatorName.trim(),
      createdAt: initialData?.createdAt || now,
      updatedAt: now
    };

    onSave(testRecord);
    onClose();
  };

  const angleOptions: { angle: ImpactAngle; label: string; desc: string; icon: string }[] = [
    { angle: 0, label: '0° Horizontal', desc: 'Columnas, muros y caras laterales de vigas', icon: '➡️' },
    { angle: 90, label: '+90° Arriba', desc: 'Fondos de vigas y losas (cielo rasos)', icon: '⬆️' },
    { angle: 45, label: '+45° Inclinado Arriba', desc: 'Achaflanados y ménsulas ascendentes', icon: '↗️' },
    { angle: -45, label: '-45° Inclinado Abajo', desc: 'Taludes y caras inclinadas descendentes', icon: '↘️' },
    { angle: -90, label: '-90° Abajo', desc: 'Losas superiores, pisos y pavimentos', icon: '⬇️' },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? 'Editar Ensayo de Esclerometría' : 'Registrar Ensayo de Esclerometría'}
      subtitle="NTC 3692 / ASTM C805 • Registro de 10 impactos, corrección por ángulo y cálculo instantáneo de f'c"
      icon={<Layers className="h-5 w-5" />}
      accent="brand"
      size="lg"
    >
        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-5 grow">
          
          {/* Section 1: Element Identification */}
          <div className="bg-slate-100 dark:bg-slate-800/50 p-4 rounded-[20px] space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400 flex items-center gap-1.5">
              <span>1. Datos del Elemento Estructural</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor={`${fid}-tag`} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Código / Identificación *
                </label>
                <input
                  type="text"
                  required
                  id={`${fid}-tag`}
                  value={elementTag}
                  onChange={(e) => setElementTag(e.target.value)}
                  placeholder="ej: C-101, V-204, L-N3"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white font-semibold focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
                />
              </div>

              <div>
                <label htmlFor={`${fid}-type`} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tipo de Elemento
                </label>
                <select
                  id={`${fid}-type`}
                  value={elementType}
                  onChange={(e) => setElementType(e.target.value as ElementType)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
                >
                  <option value="Columna">Columna</option>
                  <option value="Viga">Viga</option>
                  <option value="Losa">Losa</option>
                  <option value="Muro Estructural">Muro Estructural</option>
                  <option value="Zapata">Zapata</option>
                  <option value="Pavimento / Piso">Pavimento / Piso</option>
                  <option value="Pilote">Pilote</option>
                  <option value="Cimentación">Cimentación</option>
                  <option value="Pedestal">Pedestal</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>

              <div>
                <label htmlFor={`${fid}-level`} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nivel / Eje / Abscisa
                </label>
                <input
                  type="text"
                  id={`${fid}-level`}
                  value={levelAxis}
                  onChange={(e) => setLevelAxis(e.target.value)}
                  placeholder="ej: Nivel +3.20 / Eje B-2"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
                />
              </div>
            </div>

            {/* Design Strength Presets & Toggle */}
            <div className="pt-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                <div className="flex items-center gap-2">
                  <p id={`${fid}-fc`} className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Resistencia de Diseño Especificada (f'c)
                  </p>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    (Opcional para patología/estructuras existentes)
                  </span>
                </div>
                {fcDesignMpa > 0 ? (
                  <span className="text-xs font-mono font-semibold text-brand-700 dark:text-brand-300">
                    {fcDesignMpa} MPa ({mpaToPsi(fcDesignMpa)} PSI / {(fcDesignMpa * 10.197).toFixed(1)} kg/cm²)
                  </span>
                ) : (
                  <span className="text-xs font-mono font-semibold text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 rounded border border-sky-300 dark:border-sky-800">
                    Sin f'c especificado (Evaluación Diagnóstica)
                  </span>
                )}
              </div>
              
              <div role="group" aria-labelledby={`${fid}-fc`} className="flex flex-wrap gap-1.5 items-center">
                <button
                  type="button"
                  onClick={() => setFcDesignMpa(0)}
                  aria-pressed={fcDesignMpa === 0}
                  className={`ios-press min-h-10 px-3.5 py-1.5 rounded-full text-[13px] font-medium transition flex items-center gap-1 ${
                    fcDesignMpa === 0
                      ? 'bg-brand-600 dark:bg-brand-500 text-white font-semibold shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-black dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                  }`}
                  title="Selecciona esta opción si no conoces el f'c de diseño (ej: patología, peritajes, estructuras existentes)"
                >
                  <span>🔍 Sin f'c de diseño (Diagnóstico)</span>
                </button>

                {COLOMBIAN_CONCRETE_PRESETS.map(preset => (
                  <button
                    key={preset.mpa}
                    type="button"
                    onClick={() => handlePresetSelect(preset.mpa)}
                    aria-pressed={fcDesignMpa === preset.mpa}
                    className={`ios-press min-h-10 px-3.5 py-1.5 rounded-full text-[13px] tabular-nums font-medium transition ${
                      fcDesignMpa === preset.mpa
                        ? 'bg-brand-600 dark:bg-brand-500 text-white font-semibold shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-black dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                    }`}
                  >
                    {preset.mpa} MPa ({preset.psi} PSI)
                  </button>
                ))}
              </div>

              {fcDesignMpa === 0 && (
                <p className="text-[13px] text-sky-800 dark:text-sky-300 bg-sky-500/10 p-3 rounded-2xl mt-1.5">
                  ℹ️ <strong>Modo Diagnóstico Activado:</strong> Se estimará la resistencia in-situ (MPa, PSI, kg/cm²) mediante la curva de calibración del esclerómetro, sin emitir calificación de conformidad porcentual.
                </p>
              )}
            </div>

            <div className={`grid grid-cols-1 ${fcDesignMpa > 0 ? 'sm:grid-cols-2' : ''} gap-3 pt-1`}>
              {fcDesignMpa > 0 && (
                <div>
                  <label htmlFor={`${fid}-age`} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Edad del Concreto (días)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    id={`${fid}-age`}
                  value={concreteAgeDays}
                    onChange={(e) => setConcreteAgeDays(parseInt(e.target.value, 10) || 28)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition font-mono"
                  />
                </div>
              )}

              <div>
                <label htmlFor={`${fid}-surface`} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Condición Superficial (NTC 3692)
                </label>
                <select
                  id={`${fid}-surface`}
                  value={surfaceCondition}
                  onChange={(e) => setSurfaceCondition(e.target.value as SurfaceCondition)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
                >
                  <option value="Pulido con piedra Carborundum">Pulido con piedra Carborundum (Recomendado NTC)</option>
                  <option value="Seco al aire">Seco al aire (Sin pulir)</option>
                  <option value="Encofrado metálico liso">Encofrado metálico liso</option>
                  <option value="Encofrado de madera">Encofrado de madera</option>
                  <option value="Húmedo">Superficie Húmeda</option>
                </select>
              </div>
            </div>

            {/* Curva de Calibración / Conversión */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor={`${fid}-curve`} className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Curva de Calibración / Conversión f'c
                </label>
                <span className="text-xs font-mono text-brand-700 dark:text-brand-400">
                  {CURVE_MODEL_DESCRIPTIONS[curveModel]?.specimen}
                </span>
              </div>
              <select
                id={`${fid}-curve`}
                  value={curveModel}
                onChange={(e) => setCurveModel(e.target.value as CurveModel)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-xs text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              >
                <option value="SCHMIDT_N_DIRECT">
                  ⭐ Schmidt Original Tipo N - Placa Directa Fábrica (Ábaco kgf/cm² / PSI)
                </option>
                <option value="PROCEQ_N_STANDARD">
                  Proceq Schmidt N - Cilindro Estándar Ø15x30 cm (NTC 3692 / NSR-10 / ASTM C805)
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
                <option value="CUSTOM_CALIBRATED">
                  Curva Calibrada in-situ con Núcleos Diamantados (NTC 3658)
                </option>
              </select>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-mono mt-1">
                Fórmula / Método: {CURVE_MODEL_DESCRIPTIONS[curveModel]?.formula}
              </p>
            </div>

          </div>

          {/* Section 2: Impact Angle & Readings Grid */}
          <div className="bg-slate-100 dark:bg-slate-800/50 p-4 rounded-[20px] space-y-4">
            
            {/* Direction / Angle */}
            <div>
              <p id={`${fid}-angle`} className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5 mb-2">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" /> 2. Dirección del Disparo / Ángulo de Impacto (α)
              </p>
              <div role="group" aria-labelledby={`${fid}-angle`} className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {angleOptions.map((opt) => (
                  <button
                    key={opt.angle}
                    type="button"
                    onClick={() => setImpactAngle(opt.angle)}
                    aria-pressed={impactAngle === opt.angle}
                    title={opt.desc}
                    className={`ios-press min-h-11 p-2.5 rounded-2xl text-left transition border ${
                      impactAngle === opt.angle
                        ? 'bg-white dark:bg-slate-900 border-brand-500 text-brand-700 dark:text-brand-300 ring-2 ring-brand-500/30 shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-transparent text-black dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                    }`}
                  >
                    <div className="text-base mb-1" aria-hidden="true">{opt.icon}</div>
                    <p className="font-semibold text-xs leading-tight">{opt.label}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Readings Pad (10 to 12 inputs) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h4 id={`${fid}-readings`} className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex flex-wrap items-center gap-1.5">
                    <span>Malla de 10 Impactos (Valores de Rebote R)</span>
                    <span className="text-xs text-slate-600 dark:text-slate-400 font-normal">
                      (Espaciado mín. 25 mm según NTC 3692)
                    </span>
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {readings.length} lecturas
                  </span>
                  {readings.length > 10 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveReadingSlot(readings.length - 1)}
                      className="ios-press min-h-9 px-3 py-1 rounded-full text-[13px] bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-medium"
                    >
                      − Quitar impacto {readings.length}
                    </button>
                  )}
                  {readings.length < 12 && (
                    <button
                      type="button"
                      onClick={handleAddReadingSlot}
                      className="ios-press min-h-9 px-3 py-1 rounded-full text-[13px] bg-brand-500/10 dark:bg-brand-500/20 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 font-medium"
                    >
                      + Agregar Impacto 11/12
                    </button>
                  )}
                </div>
              </div>

              {/* Random Values Generator Toolbar */}
              <div className="mb-3 p-2.5 rounded-2xl bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgb(0_0_0/0.04)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleGenerateSampleReadings('AUTO')}
                    className="ios-press min-h-10 px-3.5 py-1.5 rounded-full bg-brand-600 hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400 text-white font-semibold text-[13px] flex items-center gap-1.5 shadow-sm transition"
                    title="Generar 10 lecturas aleatorias realistas distintas con dispersión según NTC 3692"
                  >
                    <Dices className="h-3.5 w-3.5" />
                    <span>Generar Muestra Aleatoria</span>
                  </button>
                  <span className="text-xs text-slate-600 dark:text-slate-400 hidden sm:inline">
                    Variantes rápidas:
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleGenerateSampleReadings('VARIED')}
                    className="ios-press min-h-9 px-3 py-1 rounded-full text-[13px] font-medium bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition"
                    title="Genera lecturas en rango variado de 22 a 38 MPa"
                  >
                    🎲 Muy Diverso
                  </button>
                  {fcDesignMpa > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleGenerateSampleReadings('CONFORM')}
                        className="ios-press min-h-9 px-3 py-1 rounded-full text-[13px] font-medium bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 transition"
                        title={`Genera lecturas conformes con ${fcDesignMpa} MPa (98% - 115%)`}
                      >
                        🎯 Conforme ({fcDesignMpa} MPa)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGenerateSampleReadings('DOUBTFUL')}
                        className="ios-press min-h-9 px-3 py-1 rounded-full text-[13px] font-medium bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 transition"
                        title={`Genera lecturas en zona dudosa para ${fcDesignMpa} MPa (82% - 93%)`}
                      >
                        ⚠️ Zona Dudosa
                      </button>
                    </>
                  )}
                  {fcDesignMpa === 0 && (
                    <button
                      type="button"
                      onClick={() => handleGenerateSampleReadings('DIAGNOSTIC')}
                      className="ios-press min-h-9 px-3 py-1 rounded-full text-[13px] font-medium bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-700 transition"
                      title="Genera perfil aleatorio de diagnóstico estructural"
                    >
                      🔍 Diagnóstico
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleGenerateSampleReadings('HIGH')}
                    className="ios-press min-h-9 px-3 py-1 rounded-full text-[13px] font-medium bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-700 transition"
                    title="Genera lecturas de alta resistencia (35 - 46 MPa)"
                  >
                    ⚡ Alta Resistencia
                  </button>
                  <button
                    type="button"
                    onClick={handleClearReadings}
                    className="ios-press h-9 w-9 inline-flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition"
                    title="Poner todas las lecturas en blanco/cero"
                    aria-label="Borrar todas las lecturas"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Grid of Inputs */}
              <div role="group" aria-labelledby={`${fid}-readings`} className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                {readings.map((val, idx) => {
                  const isExcluded = evaluation.excludedIndices.includes(idx);
                  return (
                    <div key={idx} className="relative">
                      <div className="text-xs text-center font-mono text-slate-600 dark:text-slate-400 mb-0.5" aria-hidden="true">
                        #{idx + 1}
                      </div>
                      <input
                        ref={(el) => { readingRefs.current[idx] = el; }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={2}
                        enterKeyHint={idx === readings.length - 1 ? 'done' : 'next'}
                        autoComplete="off"
                        aria-label={`Impacto ${idx + 1} de ${readings.length}, valor de rebote R${isExcluded ? ' (descartado según NTC 3692)' : ''}`}
                        aria-invalid={isExcluded || undefined}
                        value={val || ''}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => handleReadingChange(idx, e.target.value)}
                        onBlur={() => {
                          // Lecturas de rebote real nunca son <10; si quedó un solo dígito
                          // escrito (ej. "3") al salir del campo, lo subimos al mínimo válido.
                          if (val > 0 && val < 10) {
                            const updated = [...readings];
                            updated[idx] = 10;
                            setReadings(updated);
                          }
                        }}
                        className={`w-full text-center py-2.5 px-1 rounded-xl tabular-nums text-[17px] font-semibold transition border focus:outline-none ${
                          isExcluded
                            ? 'bg-rose-500/15 border-rose-500/70 text-rose-700 dark:text-rose-300 line-through'
                            : val > 0
                            ? 'bg-white dark:bg-slate-900 border-transparent text-black dark:text-white shadow-[0_1px_2px_rgb(0_0_0/0.06)] focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15'
                            : 'bg-white/60 dark:bg-slate-900/60 border-transparent text-slate-500 dark:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15'
                        }`}
                      />
                      {isExcluded && (
                        <span 
                          title="Descartado según NTC 3692 (difiere > 6 unidades del promedio)" 
                          aria-hidden="true"
                          className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-rose-600 text-white text-xs leading-none flex items-center justify-center font-semibold"
                        >
                          ✕
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Notice of Discarded Readings */}
              {evaluation.excludedIndices.length > 0 && (
                <div className="mt-2.5 p-3 rounded-2xl bg-rose-500/10 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Criterio de Descarte NTC 3692 / ASTM C805: </span>
                    Se descartaron {evaluation.excludedIndices.length} lectura(s) por diferir en más de 6 unidades respecto al promedio ({evaluation.excludedIndices.map(i => `#${i+1}: ${readings[i]}`).join(', ')}).
                    {evaluation.excludedIndices.length > 2 && (
                      <p className="font-semibold text-rose-700 dark:text-rose-300 mt-0.5">
                        ⚠️ Al descartarse más de 2 lecturas, la norma exige anular el ensayo y repetir en una zona adyacente.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* LIVE CALCULATION KPI DASHBOARD */}
            <div aria-live="polite" aria-atomic="false" className="p-4 rounded-[20px] bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-brand-500/20">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800 mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Resultados en Tiempo Real (NTC 3692)
                </span>
                
                {/* Status Badge */}
                <div className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                  evaluation.status === 'CUMPLE'
                    ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40'
                    : evaluation.status === 'DUDOSO'
                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40'
                    : evaluation.status === 'NO_CUMPLE'
                    ? 'bg-rose-500/20 text-rose-800 dark:text-rose-300 border border-rose-500/40'
                    : evaluation.status === 'DIAGNOSTICO'
                    ? 'bg-sky-500/20 text-sky-800 dark:text-sky-300 border border-sky-500/40'
                    : 'bg-slate-200 dark:bg-slate-700/50 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600'
                }`}>
                  {evaluation.status === 'CUMPLE' && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {evaluation.status === 'DUDOSO' && <AlertTriangle className="h-3.5 w-3.5" />}
                  {evaluation.status === 'NO_CUMPLE' && <XCircle className="h-3.5 w-3.5" />}
                  {evaluation.status === 'DIAGNOSTICO' && <Info className="h-3.5 w-3.5" />}
                  {evaluation.status === 'INVALIDO' && <HelpCircle className="h-3.5 w-3.5" />}
                  <span>{evaluation.status.replace('_', ' ')}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                
                <div className="bg-slate-100 dark:bg-slate-800/60 p-2.5 rounded-2xl">
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">Rebote Promedio (R)</p>
                  <p className="text-lg font-mono font-semibold text-slate-900 dark:text-white">
                    {evaluation.meanRaw}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    ΔR Ángulo: {evaluation.correctionAngle >= 0 ? `+${evaluation.correctionAngle}` : evaluation.correctionAngle}
                  </p>
                </div>

                <div className="bg-slate-100 dark:bg-slate-800/60 p-2.5 rounded-2xl">
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">R Corregido (R corr)</p>
                  <p className="text-lg font-mono font-semibold text-amber-700 dark:text-amber-400">
                    {evaluation.meanCorrected}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    CV: {evaluation.cov}% (s = {evaluation.stdDev})
                  </p>
                </div>

                <div className="bg-slate-100 dark:bg-slate-800/60 p-2.5 rounded-2xl">
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">f'c Estimado (PSI)</p>
                  <p className="text-lg font-mono font-semibold text-brand-700 dark:text-brand-400">
                    {(evaluation.estimatedFcPsi ?? 0).toLocaleString()} <span className="text-xs font-normal text-slate-600 dark:text-slate-400">PSI</span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                    {evaluation.estimatedFcMpa ?? 0} MPa • {evaluation.estimatedFcKgcm2 ?? 0} kg/cm²
                  </p>
                </div>

                <div className="bg-slate-100 dark:bg-slate-800/60 p-2.5 rounded-2xl">
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                    {fcDesignMpa > 0 ? "% f'c de Diseño" : 'Modo Evaluación'}
                  </p>
                  {fcDesignMpa > 0 ? (
                    <>
                      <p className={`text-lg font-mono font-semibold ${
                        evaluation.complianceRatio >= 95 ? 'text-emerald-700 dark:text-emerald-400' :
                        evaluation.complianceRatio >= 80 ? 'text-amber-700 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'
                      }`}>
                        {evaluation.complianceRatio}%
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Diseño: {fcDesignMpa} MPa
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-sky-700 dark:text-sky-400 mt-1">
                        In-Situ Puro
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Sin f'c teórico
                      </p>
                    </>
                  )}
                </div>

              </div>

              <div className="mt-2.5 text-xs text-slate-700 dark:text-slate-300 font-medium flex items-center gap-2">
                <Info className="h-4 w-4 text-brand-500 shrink-0" />
                <span>{evaluation.statusNotes}</span>
              </div>
            </div>

          </div>

          {/* Section 3: Photos & Observations */}
          <div className="bg-slate-100 dark:bg-slate-800/50 p-4 rounded-[20px] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5" /> 3. Registro Fotográfico de Campo ({photos.length})
              </h3>
              
              <label className="min-h-10 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-brand-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition shadow-sm focus-within:ring-2 focus-within:ring-sky-400 focus-within:ring-offset-2">
                <Camera className="h-4 w-4" />
                <span>Tomar / Subir Foto</span>
                <input 
                  type="file" 
                  accept="image/*" 
                  capture="environment" 
                  multiple 
                  onChange={handlePhotoUpload} 
                  className="sr-only" 
                />
              </label>
            </div>

            {/* Photo Previews */}
            {photos.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {photos.map((p) => (
                  <div key={p.id} className="relative group rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
                    <img 
                      src={p.dataUrl} 
                      alt={p.caption || `Foto de campo del elemento ${elementTag || ''}`} 
                      className="w-full h-28 object-cover group-hover:scale-105 transition duration-300" 
                    />
                    <button
                      type="button"
                      onClick={() => handleDeletePhoto(p.id)}
                      className="absolute top-1 right-1 h-10 w-10 inline-flex items-center justify-center rounded-xl bg-rose-600/90 text-white hover:bg-rose-600 transition"
                      title="Eliminar foto"
                      aria-label={`Eliminar foto de las ${new Date(p.timestamp).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <div className="p-1.5 text-xs text-slate-700 dark:text-slate-300 truncate bg-white/90 dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800">
                      {new Date(p.timestamp).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                No has adjuntado fotos de este elemento todavía. Puedes tomar fotos de la cuadrícula de impacto o del elemento estructural.
              </p>
            )}

            {/* Operator & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label htmlFor={`${fid}-operator`} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Técnico / Operador del Ensayo
                </label>
                <input
                  type="text"
                  id={`${fid}-operator`}
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  placeholder="ej: Tec. Fredy Piraquive"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
                />
              </div>

              <div>
                <label htmlFor={`${fid}-carbonation`} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Profundidad de Carbonatación (Fenolftaleína mm)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  id={`${fid}-carbonation`}
                  value={carbonationDepthMm}
                  onChange={(e) => setCarbonationDepthMm(parseFloat(e.target.value) || 0)}
                  placeholder="0 mm"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor={`${fid}-notes`} className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Observaciones de Campo
              </label>
              <textarea
                rows={2}
                id={`${fid}-notes`}
                  value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ej: Zona con armadura densa, se evitó la proximidad a varillas de refuerzo. Sonido metálico uniforme..."
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              />
            </div>

          </div>

          {/* Footer Save / Cancel */}
          <div className="flex items-center justify-end gap-3 sticky bottom-0 z-10 ios-glass ios-hairline-t -mx-4 sm:-mx-6 px-4 sm:px-6 py-3">
            <button
              type="button"
              onClick={onClose}
              className="ios-press min-h-11 px-5 py-2 rounded-full bg-slate-500/10 dark:bg-slate-500/25 hover:bg-slate-500/20 text-brand-600 dark:text-brand-400 text-[15px] font-medium transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="ios-press min-h-11 px-6 py-2 rounded-full bg-brand-600 hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400 text-white text-[15px] font-semibold flex items-center gap-2 transition shadow-sm"
            >
              <Save className="h-4 w-4" />
              <span>{initialData ? 'Actualizar Ensayo' : 'Guardar Ensayo'}</span>
            </button>
          </div>

        </form>
    </Modal>
  );
};
