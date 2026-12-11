import React, { useState, useEffect, useMemo } from 'react';
import { Project, SclerometryTest, ImpactAngle, ElementType, TestStatus } from './types';
import { 
  getStoredProjects, 
  saveProjects, 
  getStoredTests, 
  saveTests, 
  getActiveProjectId, 
  setActiveProjectId,
  exportBackupJSON,
  importBackupJSON
} from './utils/storage';
import { useAuth } from './context/AuthContext';
import { 
  fetchProjectsFromCloud, 
  saveProjectToCloud, 
  deleteProjectFromCloud, 
  fetchTestsFromCloud, 
  saveTestToCloud, 
  deleteTestFromCloud 
} from './utils/cloudSync';
import { mergeEntities, splitDemo } from './utils/syncMerge';
import { CurveViewer } from './components/CurveViewer';
import { TestFormModal } from './components/TestFormModal';
import { QuickCalculatorModal } from './components/QuickCalculatorModal';
import { ProjectFormModal } from './components/ProjectFormModal';
import { ExportReportModal } from './components/ExportReportModal';
import { NormInfoModal } from './components/NormInfoModal';
import { HeaderMoreMenu } from './components/HeaderMoreMenu';
import { useConfirm } from './components/ui/ConfirmDialog';
import { ProjectAverageTable } from './components/ProjectAverageTable';
import { useTheme } from './context/ThemeContext';
import { generateSclerometryPDF } from './utils/pdfGenerator';
import { 
  Building2, 
  Layers, 
  Activity, 
  FileText, 
  Plus, 
  Search, 
  Filter, 
  Calculator, 
  BookOpen, 
  Download, 
  Upload, 
  Trash2, 
  Edit3, 
  Copy, 
  Camera, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  HelpCircle, 
  ChevronRight, 
  Sparkles,
  MapPin,
  Calendar,
  Compass,
  SlidersHorizontal,
  ArrowUpDown,
  FileDown,
  FileCode,
  Info,
  Award,
  Cloud,
  UserCheck,
  LogIn,
  LogOut
} from 'lucide-react';

export function App() {
  const { isDark } = useTheme();
  const { user, token, signInWithGoogle, signOut, loading: authLoading } = useAuth();
  const { confirm, notify } = useConfirm();

  // State
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveId] = useState<string | null>(null);
  const [tests, setTests] = useState<SclerometryTest[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  
  // Active Navigation Tab
  const [activeTab, setActiveTab] = useState<'tests' | 'curves' | 'report'>('tests');

  // Search and Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterElementType, setFilterElementType] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'date' | 'element' | 'fc' | 'rebound'>('date');

  // Modals state
  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [editingTest, setEditingTest] = useState<SclerometryTest | null>(null);
  const [selectedCurveTestId, setSelectedCurveTestId] = useState<string | null>(null);

  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [isQuickCalcOpen, setIsQuickCalcOpen] = useState(false);
  const [isExportReportOpen, setIsExportReportOpen] = useState(false);
  const [isNormInfoOpen, setIsNormInfoOpen] = useState(false);

  // Initialize storage
  useEffect(() => {
    const loadedProjects = getStoredProjects();
    const loadedTests = getStoredTests();
    const currentActiveId = getActiveProjectId() || loadedProjects[0]?.id || null;

    setProjects(loadedProjects);
    setTests(loadedTests);
    setActiveId(currentActiveId);
  }, []);

  // Sync with Cloud SQL when authenticated
  useEffect(() => {
    if (!token) return;

    let isSubscribed = true;
    const performCloudSync = async () => {
      setIsSyncing(true);
      try {
        const remoteProjects = await fetchProjectsFromCloud(token);
        const remoteTests = await fetchTestsFromCloud(token);

        if (!isSubscribed) return;

        // Si alguna lectura falla no se toca nada (antes, un fallo de red subia todo lo local).
        if (remoteProjects && remoteTests) {
          // Fusion por dispositivo: gana la edicion mas reciente y los borrados de otros dispositivos
          // se aplican aqui (antes "la nube gana" reemplazaba todo y perdia lo creado sin conexion).
          // Los datos de ejemplo sin editar (isDemo) no participan: no se suben a la cuenta ni pueden
          // ganarle a un borrado hecho desde otro equipo (nacen con un updatedAt reciente).
          const { realProjects, realTests } = splitDemo(getStoredProjects(), getStoredTests());
          const projectMerge = mergeEntities(realProjects, remoteProjects);
          const liveProjectIds = new Set(projectMerge.merged.map(p => p.id));
          const testMerge = mergeEntities(realTests, remoteTests);
          // Un ensayo solo vive si su proyecto sigue vivo.
          const mergedTests = testMerge.merged.filter(t => liveProjectIds.has(t.projectId));

          // Nada real ni aqui ni en la nube: se dejan los datos de ejemplo tal cual, sin tocar nada.
          if (projectMerge.merged.length === 0) return;

          setProjects(projectMerge.merged);
          saveProjects(projectMerge.merged);
          setTests(mergedTests);
          saveTests(mergedTests);

          if (!activeProjectId || !liveProjectIds.has(activeProjectId)) {
            const firstId = projectMerge.merged[0]?.id ?? null;
            setActiveId(firstId);
            if (firstId) setActiveProjectId(firstId);
          }

          // Primero proyectos y despues ensayos: el servidor exige que el proyecto exista.
          for (const prj of projectMerge.toPush) await saveProjectToCloud(prj, token);
          for (const t of testMerge.toPush) {
            if (liveProjectIds.has(t.projectId)) await saveTestToCloud(t, token);
          }
        }
      } catch (err) {
        console.warn('Cloud sync background notice:', err);
      } finally {
        if (isSubscribed) setIsSyncing(false);
      }
    };

    performCloudSync();

    return () => {
      isSubscribed = false;
    };
  }, [token]);

  // Sync projects and tests to storage and Cloud SQL
  const handleSaveProjects = (newProjects: Project[]) => {
    setProjects(newProjects);
    saveProjects(newProjects);
  };

  const handleSaveTests = (newTests: SclerometryTest[]) => {
    setTests(newTests);
    saveTests(newTests);
  };

  // Active Project object
  const activeProject = useMemo(() => {
    return projects.find(p => p.id === activeProjectId) || projects[0] || null;
  }, [projects, activeProjectId]);

  // Project Tests
  const activeProjectTests = useMemo(() => {
    if (!activeProject) return [];
    return tests.filter(t => t.projectId === activeProject.id);
  }, [tests, activeProject]);

  // Filtered & Sorted Tests
  const filteredTests = useMemo(() => {
    return activeProjectTests.filter(t => {
      const matchesSearch = 
        t.elementTag.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.levelAxis.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.elementType.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.operatorName.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesElement = filterElementType === 'ALL' || t.elementType === filterElementType;
      const matchesStatus = filterStatus === 'ALL' || t.status === filterStatus;

      return matchesSearch && matchesElement && matchesStatus;
    }).sort((a, b) => {
      if (sortBy === 'date') return b.createdAt - a.createdAt;
      if (sortBy === 'element') return a.elementTag.localeCompare(b.elementTag);
      if (sortBy === 'fc') return b.estimatedFcPsi - a.estimatedFcPsi;
      if (sortBy === 'rebound') return b.meanCorrected - a.meanCorrected;
      return 0;
    });
  }, [activeProjectTests, searchTerm, filterElementType, filterStatus, sortBy]);

  // Project KPI statistics
  const stats = useMemo(() => {
    const total = activeProjectTests.length;
    if (total === 0) {
      return { total: 0, cumple: 0, dudoso: 0, noCumple: 0, diagnostico: 0, invalido: 0, compliancePct: 0, avgR: 0, avgFc: 0, avgFcPsi: 0 };
    }
    const cumple = activeProjectTests.filter(t => t.status === 'CUMPLE').length;
    const dudoso = activeProjectTests.filter(t => t.status === 'DUDOSO').length;
    const noCumple = activeProjectTests.filter(t => t.status === 'NO_CUMPLE').length;
    const diagnostico = activeProjectTests.filter(t => t.status === 'DIAGNOSTICO').length;
    const invalido = activeProjectTests.filter(t => t.status === 'INVALIDO').length;
    const testsWithDesign = activeProjectTests.filter(t => t.fcDesignMpa > 0 || (t.fcDesignPsi && t.fcDesignPsi > 0));
    const compliancePct = testsWithDesign.length > 0 ? Math.round((cumple / testsWithDesign.length) * 100) : 100;

    const validTests = activeProjectTests.filter(t => t.status !== 'INVALIDO' && t.meanCorrected > 0);
    const avgR = validTests.length > 0 
      ? Number((validTests.reduce((acc, t) => acc + t.meanCorrected, 0) / validTests.length).toFixed(1)) 
      : 0;
    const avgFc = validTests.length > 0 
      ? Number((validTests.reduce((acc, t) => acc + t.estimatedFcMpa, 0) / validTests.length).toFixed(1)) 
      : 0;
    const avgFcPsi = validTests.length > 0
      ? Math.round(validTests.reduce((acc, t) => acc + (t.estimatedFcPsi || 0), 0) / validTests.length)
      : 0;

    return { total, cumple, dudoso, noCumple, diagnostico, invalido, compliancePct, avgR, avgFc, avgFcPsi };
  }, [activeProjectTests]);

  // Handlers for Project CRUD
  const handleSelectProject = (id: string) => {
    setActiveId(id);
    setActiveProjectId(id);
  };

  const handleSaveProjectModal = async (prj: Project) => {
    const exists = projects.some(p => p.id === prj.id);
    let updated: Project[];
    if (exists) {
      updated = projects.map(p => p.id === prj.id ? prj : p);
    } else {
      updated = [prj, ...projects];
    }
    handleSaveProjects(updated);
    setActiveId(prj.id);
    setActiveProjectId(prj.id);

    if (token) {
      await saveProjectToCloud(prj, token);
    }
  };

  const handleDeleteProject = async (id: string) => {
    if (projects.length <= 1) {
      await notify({
        title: 'No se puede eliminar',
        message: 'Debe existir al menos un proyecto en el sistema.',
        tone: 'warning'
      });
      return;
    }
    const prj = projects.find(p => p.id === id);
    const prjTestsCount = tests.filter(t => t.projectId === id).length;
    const accepted = await confirm({
      title: '¿Eliminar este proyecto?',
      message: (
        <>
          Se eliminará <strong>{prj ? `${prj.code} - ${prj.name}` : 'el proyecto'}</strong> junto con sus{' '}
          <strong>{prjTestsCount}</strong> ensayo(s) asociado(s). Esta acción no se puede deshacer.
        </>
      ),
      confirmLabel: 'Eliminar proyecto',
      tone: 'danger'
    });
    if (accepted) {
      const updatedProjects = projects.filter(p => p.id !== id);
      const updatedTests = tests.filter(t => t.projectId !== id);
      handleSaveProjects(updatedProjects);
      handleSaveTests(updatedTests);
      const nextId = updatedProjects[0]?.id || null;
      setActiveId(nextId);
      if (nextId) setActiveProjectId(nextId);

      if (token) {
        await deleteProjectFromCloud(id, token);
      }
    }
  };

  // Handlers for Test CRUD
  const handleSaveTestModal = async (testRecord: SclerometryTest) => {
    const exists = tests.some(t => t.id === testRecord.id);
    let updated: SclerometryTest[];
    if (exists) {
      updated = tests.map(t => t.id === testRecord.id ? testRecord : t);
    } else {
      updated = [testRecord, ...tests];
    }
    handleSaveTests(updated);

    if (token) {
      await saveTestToCloud(testRecord, token);
    }
  };

  const handleDeleteTest = async (id: string) => {
    const t = tests.find(x => x.id === id);
    const accepted = await confirm({
      title: '¿Eliminar este ensayo?',
      message: (
        <>
          Se eliminará el registro del elemento <strong>{t?.elementTag || 'seleccionado'}</strong>
          {t?.levelAxis ? ` (${t.levelAxis})` : ''}. Esta acción no se puede deshacer.
        </>
      ),
      confirmLabel: 'Eliminar ensayo',
      tone: 'danger'
    });
    if (accepted) {
      const updated = tests.filter(t => t.id !== id);
      handleSaveTests(updated);

      if (token) {
        await deleteTestFromCloud(id, token);
      }
    }
  };

  const handleDuplicateTest = async (testToDup: SclerometryTest) => {
    const now = Date.now();
    const newTest: SclerometryTest = {
      ...testToDup,
      isDemo: false, // una copia es un dato del usuario, aunque el original sea de ejemplo
      id: `test-${now}`,
      elementTag: `${testToDup.elementTag}-Copia`,
      createdAt: now,
      updatedAt: now
    };
    handleSaveTests([newTest, ...tests]);

    if (token) {
      await saveTestToCloud(newTest, token);
    }
  };

  // Handle Quick Calculator Send to Project
  const handleQuickCalcSend = (calcReadings: number[], calcAngle: ImpactAngle, calcFcDesign: number) => {
    setEditingTest(null);
    setIsTestModalOpen(true);
  };

  // Backup Import Handler
  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content && importBackupJSON(content)) {
        setProjects(getStoredProjects());
        setTests(getStoredTests());
        setActiveId(getActiveProjectId());
        notify({
          title: 'Copia restaurada',
          message: 'La copia de seguridad se importó con éxito.',
          tone: 'success'
        });
      } else {
        notify({
          title: 'Archivo no válido',
          message: 'El archivo seleccionado no tiene un formato de copia de seguridad válido.',
          tone: 'danger',
          confirmLabel: 'Entendido'
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-black dark:text-white flex flex-col font-sans transition-colors duration-200">

      {/* Barra de navegación translúcida (UINavigationBar) */}
      <header className="sticky top-0 z-40 ios-glass ios-hairline-b pt-[env(safe-area-inset-top)] transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">

            {/* Marca */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-[9px] bg-gradient-to-b from-brand-400 to-brand-600 flex items-center justify-center text-white shadow-sm font-bold text-base tracking-tight shrink-0" aria-hidden="true">
                R
              </div>
              <div className="min-w-0">
                <h1 className="text-[17px] font-semibold text-black dark:text-white tracking-[-0.02em] leading-tight truncate">
                  Esclerometría Pro <span className="text-brand-600 dark:text-brand-400">Colombia</span>
                </h1>
                <p className="hidden md:block text-xs text-slate-600 dark:text-slate-400 leading-tight truncate">
                  Control no destructivo, calibración de curvas y dictamen normativo en concreto
                </p>
              </div>
            </div>

            {/* Acciones principales (2) + menú "Más opciones" */}
            <div className="flex items-center gap-2 shrink-0">
              {activeProject && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsExportReportOpen(true)}
                    className="ios-press h-10 px-3 sm:px-4 rounded-full bg-brand-500/10 hover:bg-brand-500/20 dark:bg-brand-500/20 dark:hover:bg-brand-500/30 text-brand-600 dark:text-brand-400 text-[15px] font-medium inline-flex items-center gap-1.5 transition"
                    title="Informes: PDF oficial, Word editable, Excel (CSV), texto e impresión"
                    aria-label="Informes"
                  >
                    <FileText className="h-[18px] w-[18px]" aria-hidden="true" />
                    <span className="hidden sm:inline">Informes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingTest(null);
                      setIsTestModalOpen(true);
                    }}
                    className="ios-press h-10 px-3 sm:px-4 rounded-full bg-brand-600 hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400 text-white text-[15px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition"
                    aria-label="Nuevo Ensayo"
                  >
                    <Plus className="h-[18px] w-[18px]" strokeWidth={2.5} aria-hidden="true" />
                    <span className="hidden sm:inline">Nuevo Ensayo</span>
                  </button>
                </>
              )}

              <HeaderMoreMenu
                onOpenCalculator={() => setIsQuickCalcOpen(true)}
                onOpenNorms={() => setIsNormInfoOpen(true)}
                onExportBackup={exportBackupJSON}
                onImportBackup={handleImportFile}
                user={user}
                isSyncing={isSyncing}
                onSignIn={() => signInWithGoogle()}
                onSignOut={() => signOut()}
              />
            </div>
        </div>
      </header>

      {/* Título grande (Large Title) + selector de proyecto en lista agrupada */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-6 sm:pt-8 transition-colors duration-200">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">

          {/* Proyecto activo */}
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                Proyecto activo
                <span className="ml-1 px-2 py-0.5 rounded-full text-[11px] font-semibold normal-case tracking-normal bg-brand-500/10 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                  NSR-10 / NTC 3692
                </span>
              </p>
              <h2 className="mt-1 text-[28px] sm:text-[34px] leading-[1.1] font-bold tracking-[-0.025em] text-black dark:text-white break-words">
                {activeProject ? activeProject.name : 'Sin proyecto'}
              </h2>
            </div>

            {/* Grupo inset: selector + acciones */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-[0_1px_2px_rgb(0_0_0/0.04)] overflow-hidden ios-list">
              <div className="flex items-center gap-3 px-4 min-h-12">
                <label htmlFor="active-project-select" className="text-[15px] text-black dark:text-white shrink-0">Proyecto</label>
                <select
                  id="active-project-select"
                  value={activeProjectId || ''}
                  onChange={(e) => handleSelectProject(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent border-0 h-12 pl-2 text-[15px] text-right text-slate-600 dark:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-lg truncate"
                >
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.code} - {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Metadatos del proyecto */}
              {activeProject && (
                <div className="px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600 dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    {activeProject.location}, {activeProject.municipality} ({activeProject.department})
                  </span>
                  <span>Cliente: <strong className="font-semibold text-black dark:text-white">{activeProject.client}</strong></span>
                  <span>Ing. Responsable: <strong className="font-semibold text-black dark:text-white">{activeProject.engineerInCharge}</strong></span>
                </div>
              )}

              {/* Acciones del proyecto */}
              <div className="px-2 py-1.5 flex flex-wrap items-center gap-1">
                <button
                  onClick={() => {
                    setEditingProject(activeProject);
                    setIsProjectModalOpen(true);
                  }}
                  type="button"
                  className="ios-press h-10 px-3 rounded-full text-brand-600 dark:text-brand-400 hover:bg-brand-500/10 transition text-[15px] flex items-center gap-1.5"
                  title="Editar datos del proyecto"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  <span>Editar</span>
                </button>

                <button
                  onClick={() => {
                    setEditingProject(null);
                    setIsProjectModalOpen(true);
                  }}
                  type="button"
                  className="ios-press h-10 px-3 rounded-full text-brand-600 dark:text-brand-400 hover:bg-brand-500/10 transition text-[15px] font-medium flex items-center gap-1.5"
                  title="Crear un nuevo proyecto"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Nuevo Proyecto</span>
                </button>

                {projects.length > 1 && (
                  <button
                    onClick={() => activeProjectId && handleDeleteProject(activeProjectId)}
                    type="button"
                    className="ios-press ml-auto h-10 w-10 inline-flex items-center justify-center rounded-full text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition"
                    title="Eliminar proyecto actual"
                    aria-label={`Eliminar proyecto ${activeProject?.name || ''}`.trim()}
                  >
                    <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Indicadores (estilo widgets iOS) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:w-[34rem] shrink-0">
            <div className="bg-white dark:bg-slate-900 rounded-2xl px-3.5 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              <p className="text-[12px] text-slate-600 dark:text-slate-400 font-medium">Total Ensayos</p>
              <p className="mt-0.5 text-[22px] font-bold tabular-nums tracking-tight text-black dark:text-white">{stats.total}</p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl px-3.5 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              <p className="text-[12px] text-slate-600 dark:text-slate-400 font-medium">Conformidad</p>
              <p className={`mt-0.5 text-[22px] font-bold tabular-nums tracking-tight ${
                stats.compliancePct >= 90 ? 'text-emerald-700 dark:text-emerald-400' :
                stats.compliancePct >= 75 ? 'text-amber-700 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'
              }`}>
                {stats.compliancePct}%
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl px-3.5 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              <p className="text-[12px] text-slate-600 dark:text-slate-400 font-medium">Promedio R</p>
              <p className="mt-0.5 text-[22px] font-bold tabular-nums tracking-tight text-amber-700 dark:text-amber-400">{stats.avgR}</p>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl px-3.5 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              <p className="text-[12px] text-slate-600 dark:text-slate-400 font-medium">f'c Promedio</p>
              <p className="mt-0.5 text-[22px] font-bold tabular-nums tracking-tight text-brand-600 dark:text-brand-400 leading-tight">{(stats.avgFcPsi ?? 0).toLocaleString()} <span className="text-xs font-medium">PSI</span></p>
              <p className="text-[12px] text-slate-600 dark:text-slate-400 tabular-nums">{stats.avgFc ?? 0} MPa</p>
            </div>
          </div>

        </div>
      </section>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grow w-full space-y-5">

        {/* Control segmentado (UISegmentedControl) para las secciones */}
        <div className="flex justify-center sm:justify-start">
          <div role="tablist" aria-label="Secciones del proyecto" className="ios-segmented w-full sm:w-auto">

            <button
              type="button"
              role="tab"
              id="tab-tests"
              aria-selected={activeTab === 'tests'}
              aria-controls="panel-tests"
              onClick={() => setActiveTab('tests')}
              className="ios-segment flex-1 sm:flex-none"
            >
              <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Ensayos de Obra ({activeProjectTests.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              id="tab-curves"
              aria-selected={activeTab === 'curves'}
              aria-controls="panel-curves"
              onClick={() => setActiveTab('curves')}
              className="ios-segment flex-1 sm:flex-none"
            >
              <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Curvas de Calibración & Gráfico</span>
            </button>

          </div>
        </div>

        {/* TAB 1: ENSAYOS DE OBRA */}
        {activeTab === 'tests' && (
          <div className="space-y-4 animate-fade-in" role="tabpanel" id="panel-tests" aria-labelledby="tab-tests">

            {/* Búsqueda (UISearchBar) + filtros en cápsulas */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">

              {/* Search */}
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Buscar ensayos"
                  placeholder="Buscar por elemento (C-101), eje, nivel, tipo o técnico..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-500/[0.12] dark:bg-slate-500/[0.24] border-0 rounded-[10px] pl-9 pr-3 h-10 text-[16px] sm:text-[15px] text-black dark:text-white placeholder-slate-600 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/60 transition"
                />
              </div>

              {/* Filters */}
              <div className="flex items-center gap-2 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 pb-0.5">

                {/* Element Type Filter */}
                <select
                  aria-label="Filtrar por tipo de elemento"
                  value={filterElementType}
                  onChange={(e) => setFilterElementType(e.target.value)}
                  className={`shrink-0 border-0 rounded-full pl-3.5 h-9 text-[14px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 transition ${
                    filterElementType !== 'ALL'
                      ? 'bg-brand-600 text-white dark:bg-brand-500'
                      : 'bg-white text-black dark:bg-slate-900 dark:text-white shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                  }`}
                >
                  <option value="ALL">Todos los Elementos</option>
                  <option value="Columna">Columnas</option>
                  <option value="Viga">Vigas</option>
                  <option value="Losa">Losas</option>
                  <option value="Muro Estructural">Muros</option>
                  <option value="Zapata">Zapatas</option>
                  <option value="Pavimento / Piso">Pavimentos</option>
                  <option value="Pilote">Pilotes</option>
                  <option value="Cimentación">Cimentaciones</option>
                </select>

                {/* Status Filter */}
                <select
                  aria-label="Filtrar por estado"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className={`shrink-0 border-0 rounded-full pl-3.5 h-9 text-[14px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 transition ${
                    filterStatus !== 'ALL'
                      ? 'bg-brand-600 text-white dark:bg-brand-500'
                      : 'bg-white text-black dark:bg-slate-900 dark:text-white shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                  }`}
                >
                  <option value="ALL">Todos los Estados</option>
                  <option value="CUMPLE">Cumple (≥95%)</option>
                  <option value="DUDOSO">Zona Dudosa (80-95%)</option>
                  <option value="NO_CUMPLE">No Cumple (&lt;80%)</option>
                  <option value="DIAGNOSTICO">Diagnóstico In-Situ</option>
                  <option value="INVALIDO">Anulado / Inválido</option>
                </select>

                {/* Sort Filter */}
                <select
                  aria-label="Ordenar ensayos"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="shrink-0 border-0 rounded-full pl-3.5 h-9 text-[14px] font-medium bg-white text-black dark:bg-slate-900 dark:text-white shadow-[0_1px_2px_rgb(0_0_0/0.06)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 transition"
                >
                  <option value="date">Más Recientes</option>
                  <option value="element">Código Elemento</option>
                  <option value="fc">Mayor Resistencia f'c</option>
                  <option value="rebound">Mayor Rebote R</option>
                </select>

              </div>

            </div>

            {/* Test Cards List */}
            {filteredTests.length === 0 ? (
              <div className="text-center py-16 px-6 bg-white dark:bg-slate-900 rounded-[22px] space-y-3 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
                <div className="h-14 w-14 rounded-full bg-slate-500/10 mx-auto flex items-center justify-center text-slate-500 dark:text-slate-400">
                  <Layers className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="text-[20px] font-semibold tracking-tight text-black dark:text-white">No se encontraron ensayos registrados</h3>
                <p className="text-[15px] text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  {searchTerm || filterElementType !== 'ALL' || filterStatus !== 'ALL'
                    ? 'No hay ensayos que coincidan con los filtros aplicados. Intenta restablecer los filtros de búsqueda.'
                    : 'Comienza registrando el primer ensayo de esclerometría para esta obra.'}
                </p>
                {activeProject && (
                  <button
                    onClick={() => {
                      setEditingTest(null);
                      setIsTestModalOpen(true);
                    }}
                    type="button"
                    className="ios-press mt-2 min-h-11 px-5 py-2.5 rounded-full bg-brand-600 hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400 text-white font-semibold text-[15px] inline-flex items-center gap-1.5 transition"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                    <span>Registrar Primer Ensayo</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTests.map((test) => {
                  return (
                    <article
                      key={test.id}
                      aria-label={`Ensayo ${test.elementTag}`}
                      className="bg-white dark:bg-slate-900 rounded-[22px] p-4 space-y-3.5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_4px_16px_-8px_rgb(0_0_0/0.08)] hover:shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_28px_-10px_rgb(0_0_0/0.18)] transition-shadow duration-200 flex flex-col justify-between"
                    >

                      {/* Card Header */}
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-[20px] font-semibold text-black dark:text-white tracking-[-0.02em] leading-tight">
                                {test.elementTag}
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[12px] font-medium bg-slate-500/10 dark:bg-slate-500/25 text-slate-700 dark:text-slate-300">
                                {test.elementType}
                              </span>
                            </div>
                            <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-0.5">{test.levelAxis}</p>
                          </div>

                          {/* Status Badge (cápsula) */}
                          <div className={`px-2.5 py-1 rounded-full text-[12px] font-semibold flex items-center gap-1 shrink-0 ${
                            test.status === 'CUMPLE' ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' :
                            test.status === 'DUDOSO' ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300' :
                            test.status === 'NO_CUMPLE' ? 'bg-rose-500/15 text-rose-800 dark:text-rose-300' :
                            test.status === 'DIAGNOSTICO' ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300' :
                            'bg-slate-500/15 text-slate-700 dark:text-slate-300'
                          }`}>
                            {test.status === 'CUMPLE' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                            {test.status === 'DUDOSO' && <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                            {test.status === 'NO_CUMPLE' && <XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                            {test.status === 'DIAGNOSTICO' && <Info className="h-3.5 w-3.5" aria-hidden="true" />}
                            {test.status === 'INVALIDO' && <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                            <span>{test.status.replace('_', ' ')}</span>
                          </div>
                        </div>

                        {/* Impact & Angle Info */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-2 text-[13px] text-slate-600 dark:text-slate-400">
                          <span className="flex items-center gap-1">
                            <Compass className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                            Ángulo: <strong className="font-semibold tabular-nums text-black dark:text-white">{test.impactAngle}°</strong>
                          </span>
                          {(test.fcDesignMpa > 0 || test.fcDesignPsi > 0) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Edad: <strong className="font-semibold tabular-nums text-black dark:text-white">{test.concreteAgeDays}d</strong></span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            f'c Diseño: <strong className="font-semibold tabular-nums text-black dark:text-white">{test.fcDesignPsi > 0 ? `${test.fcDesignPsi} PSI` : (test.fcDesignMpa > 0 ? `${test.fcDesignMpa} MPa` : 'Sin f\'c (Diagnóstico)')}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Card KPI Grid */}
                      <div className="grid grid-cols-3 gap-px bg-slate-200 dark:bg-slate-800 rounded-2xl overflow-hidden text-center">
                        <div className="bg-slate-100 dark:bg-slate-800/60 px-1.5 py-2.5">
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium uppercase tracking-wide">Rebote R_corr</p>
                          <p className="text-[18px] font-bold tabular-nums text-black dark:text-white">{test.meanCorrected}</p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">ΔR: {test.correctionAngle}</p>
                        </div>

                        <div className="bg-slate-100 dark:bg-slate-800/60 px-1.5 py-2.5">
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium uppercase tracking-wide">f'c Estimado</p>
                          <p className="text-[18px] font-bold tabular-nums text-amber-700 dark:text-amber-400">{(test.estimatedFcPsi ?? 0).toLocaleString()} <span className="text-[11px] font-medium">PSI</span></p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">{test.estimatedFcMpa ?? 0} MPa • {test.estimatedFcKgcm2 ?? 0} kg/cm²</p>
                        </div>

                        <div className="bg-slate-100 dark:bg-slate-800/60 px-1.5 py-2.5">
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium uppercase tracking-wide">
                            {(test.fcDesignMpa > 0 || test.fcDesignPsi > 0) ? "% Diseño" : "Modo"}
                          </p>
                          {(test.fcDesignMpa > 0 || test.fcDesignPsi > 0) ? (
                            <p className={`text-[18px] font-bold tabular-nums ${
                              test.complianceRatio >= 95 ? 'text-emerald-700 dark:text-emerald-400' :
                              test.complianceRatio >= 80 ? 'text-amber-700 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'
                            }`}>
                              {test.complianceRatio}%
                            </p>
                          ) : (
                            <p className="text-[13px] font-semibold text-sky-700 dark:text-sky-400 mt-1">
                              In-Situ
                            </p>
                          )}
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">CV: {test.cov}%</p>
                        </div>
                      </div>

                      {/* Readings & Discards preview */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[13px] text-slate-600 dark:text-slate-400">
                          <span>10 Impactos:</span>
                          {test.excludedIndices.length > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                              {test.excludedIndices.length} descarte(s) NTC
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">100% válidas</span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1 tabular-nums text-[12px]">
                          {test.readings.map((r, idx) => {
                            const isExcluded = test.excludedIndices.includes(idx);
                            return (
                              <span
                                key={idx}
                                className={`min-w-7 text-center px-1.5 py-0.5 rounded-md font-semibold ${
                                  isExcluded
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 line-through'
                                    : 'bg-slate-500/10 text-slate-800 dark:bg-slate-500/25 dark:text-slate-200'
                                }`}
                              >
                                {r}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* Photos & Notes info */}
                      {test.photos && test.photos.length > 0 && (
                        <div className="flex items-center gap-1 text-[13px] text-brand-600 dark:text-brand-400 font-medium">
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{test.photos.length} fotografía(s) de campo adjunta(s)</span>
                        </div>
                      )}

                      {/* Card Footer Actions */}
                      <div className="ios-hairline-t flex flex-wrap items-center justify-between gap-2 pt-2.5 -mx-4 px-4">
                        <span className="text-[12px] text-slate-600 dark:text-slate-400">
                          {new Date(test.createdAt).toLocaleDateString('es-CO')} • {test.operatorName}
                        </span>

                        <div className="flex items-center gap-0.5" role="group" aria-label={`Acciones del ensayo ${test.elementTag}`}>
                          <button
                            onClick={() => {
                              setSelectedCurveTestId(test.id);
                              setActiveTab('curves');
                            }}
                            type="button"
                            className="ios-press h-10 w-10 inline-flex items-center justify-center rounded-full text-brand-600 hover:bg-brand-500/10 dark:text-brand-400 transition"
                            title="Ver en Gráfico de Curvas"
                            aria-label={`Ver ${test.elementTag} en el gráfico de curvas`}
                          >
                            <Activity className="h-5 w-5" aria-hidden="true" />
                          </button>
                          <button
                            onClick={() => {
                              if (activeProject) {
                                generateSclerometryPDF(activeProject, [test]);
                              }
                            }}
                            type="button"
                            className="ios-press h-10 w-10 inline-flex items-center justify-center rounded-full text-brand-600 hover:bg-brand-500/10 dark:text-brand-400 transition"
                            title="Descargar Informe Técnico Oficial (PDF) de este elemento"
                            aria-label={`Descargar informe PDF de ${test.elementTag}`}
                          >
                            <FileDown className="h-5 w-5" aria-hidden="true" />
                          </button>
                          <button
                            onClick={() => handleDuplicateTest(test)}
                            type="button"
                            className="ios-press h-10 w-10 inline-flex items-center justify-center rounded-full text-brand-600 hover:bg-brand-500/10 dark:text-brand-400 transition"
                            title="Duplicar ensayo"
                            aria-label={`Duplicar ensayo ${test.elementTag}`}
                          >
                            <Copy className="h-5 w-5" aria-hidden="true" />
                          </button>
                          <button
                            onClick={() => {
                              setEditingTest(test);
                              setIsTestModalOpen(true);
                            }}
                            type="button"
                            className="ios-press h-10 w-10 inline-flex items-center justify-center rounded-full text-brand-600 hover:bg-brand-500/10 dark:text-brand-400 transition"
                            title="Editar ensayo"
                            aria-label={`Editar ensayo ${test.elementTag}`}
                          >
                            <Edit3 className="h-5 w-5" aria-hidden="true" />
                          </button>
                          <button
                            onClick={() => handleDeleteTest(test.id)}
                            type="button"
                            className="ios-press h-10 w-10 inline-flex items-center justify-center rounded-full text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 transition"
                            title="Eliminar ensayo"
                            aria-label={`Eliminar ensayo ${test.elementTag}`}
                          >
                            <Trash2 className="h-5 w-5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                    </article>
                  );
                })}
              </div>
            )}

            {/* Cuadro Promedio Resumen Global del Proyecto */}
            {activeProjectTests.length > 0 && (
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-5 transition-colors">
                <div className="space-y-1.5 max-w-xl">
                  <div className="flex items-center gap-2">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-sky-500 ring-4 ring-sky-500/10" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Cuadro Promedio del Proyecto (Resistencia Global)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Evaluación y balance global de resistencia según NTC 3692 y NSR-10 (Título C.5). Consolida la sumatoria acumulada (Σ) y la resistencia media estimada (psi), contrastada con el diseño estructural (% f'c espec.) para el dictamen final.
                  </p>
                </div>
                <div className="shrink-0 w-full md:w-auto flex justify-end">
                  <ProjectAverageTable tests={activeProjectTests} showCaption={false} />
                </div>
              </div>
            )}

          </div>
        )}

        {/* TAB 2: CURVAS DE CALIBRACIÓN & GRÁFICO INTERACTIVO */}
        {activeTab === 'curves' && (
          <div className="space-y-4 animate-fade-in" role="tabpanel" id="panel-curves" aria-labelledby="tab-curves">
            <CurveViewer
              tests={activeProjectTests}
              selectedTestId={selectedCurveTestId}
              onSelectTest={(testId) => setSelectedCurveTestId(testId)}
            />
          </div>
        )}

      </main>

      {/* Footer (texto de pie discreto, sin barra) */}
      <footer className="py-6 mt-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-1.5 text-[12px] text-slate-600 dark:text-slate-400 text-center">
          <p>
            Esclerometría Pro Colombia • Cumplimiento Normativo NTC 3692 / ASTM C805 / NSR-10 (Título C)
          </p>
          <p className="tabular-nums">
            Versión 2.0 • Antigravity Engineering
          </p>
        </div>
      </footer>

      {/* Modals */}
      {isTestModalOpen && (
        <TestFormModal
          isOpen={isTestModalOpen}
          onClose={() => {
            setIsTestModalOpen(false);
            setEditingTest(null);
          }}
          onSave={handleSaveTestModal}
          projectId={activeProjectId || 'default'}
          initialData={editingTest}
          defaultHammerModel={activeProject?.defaultHammerModel}
          defaultHammerSerial={activeProject?.defaultHammerSerial}
        />
      )}

      {isProjectModalOpen && (
        <ProjectFormModal
          isOpen={isProjectModalOpen}
          onClose={() => {
            setIsProjectModalOpen(false);
            setEditingProject(null);
          }}
          onSave={handleSaveProjectModal}
          initialData={editingProject}
        />
      )}

      {isQuickCalcOpen && (
        <QuickCalculatorModal
          isOpen={isQuickCalcOpen}
          onClose={() => setIsQuickCalcOpen(false)}
          onSendToProject={handleQuickCalcSend}
        />
      )}

      {isExportReportOpen && activeProject && (
        <ExportReportModal
          isOpen={isExportReportOpen}
          onClose={() => setIsExportReportOpen(false)}
          project={activeProject}
          tests={activeProjectTests}
        />
      )}

      {isNormInfoOpen && (
        <NormInfoModal
          isOpen={isNormInfoOpen}
          onClose={() => setIsNormInfoOpen(false)}
        />
      )}

    </div>
  );
}

export default App;

