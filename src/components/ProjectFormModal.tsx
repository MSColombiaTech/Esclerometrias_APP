import React, { useState, useEffect, useId } from 'react';
import { Project, ProjectGpsLocation, CurveModel } from '../types';
import { Building2, Save, Camera, MapPin, Trash2, LocateFixed, Loader2 } from 'lucide-react';
import { Modal } from './ui/Modal';
import { useConfirm } from './ui/ConfirmDialog';
import { compressImageFile } from '../utils/imageCompressor';
import { MUNICIPIOS_POR_DEPARTAMENTO } from '../utils/municipiosColombia';

const DEPARTAMENTOS = Object.keys(MUNICIPIOS_POR_DEPARTAMENTO).sort((a, b) => a.localeCompare(b, 'es'));

interface ProjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (project: Project) => void;
  initialData?: Project | null;
}

export const ProjectFormModal: React.FC<ProjectFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData
}) => {
  const fid = useId();
  const { notify } = useConfirm();
  const [code, setCode] = useState(initialData?.code || '');
  const [name, setName] = useState(initialData?.name || '');
  const [client, setClient] = useState(initialData?.client || '');
  const [location, setLocation] = useState(initialData?.location || '');
  const [municipality, setMunicipality] = useState(initialData?.municipality || 'Bogotá D.C.');
  const [department, setDepartment] = useState(initialData?.department || 'Bogotá D.C.');
  const [contractor, setContractor] = useState(initialData?.contractor || '');
  const [supervision, setSupervision] = useState(initialData?.supervision || '');
  const [engineerInCharge, setEngineerInCharge] = useState(initialData?.engineerInCharge || '');
  const [licenseNumber, setLicenseNumber] = useState(initialData?.licenseNumber || '');
  const [defaultHammerModel, setDefaultHammerModel] = useState(initialData?.defaultHammerModel || 'Illinois IC-101 (Analógico, Tipo N)');
  const [defaultHammerSerial, setDefaultHammerSerial] = useState(initialData?.defaultHammerSerial || 'Serie 6942 · Cal. EC-978 (18-jul-2024)');
  const [defaultCurve, setDefaultCurve] = useState<CurveModel>(initialData?.defaultCurve || 'PROCEQ_N_STANDARD');
  const [notes, setNotes] = useState(initialData?.notes || '');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(initialData?.photoUrl);
  const [gpsLocation, setGpsLocation] = useState<ProjectGpsLocation | undefined>(initialData?.gpsLocation);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (initialData) {
      setCode(initialData.code);
      setName(initialData.name);
      setClient(initialData.client);
      setLocation(initialData.location);
      setMunicipality(initialData.municipality);
      setDepartment(initialData.department);
      setContractor(initialData.contractor);
      setSupervision(initialData.supervision);
      setEngineerInCharge(initialData.engineerInCharge);
      setLicenseNumber(initialData.licenseNumber || '');
      setDefaultHammerModel(initialData.defaultHammerModel);
      setDefaultHammerSerial(initialData.defaultHammerSerial);
      setDefaultCurve(initialData.defaultCurve);
      setNotes(initialData.notes || '');
      setPhotoUrl(initialData.photoUrl);
      setGpsLocation(initialData.gpsLocation);
    } else {
      setCode(`OBRA-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
      setName('');
      setClient('');
      setLocation('');
      setMunicipality('Bogotá D.C.');
      setDepartment('Bogotá D.C.');
      setContractor('');
      setSupervision('');
      setEngineerInCharge('');
      setLicenseNumber('');
      setDefaultHammerModel('Illinois IC-101 (Analógico, Tipo N)');
      setDefaultHammerSerial('Serie 6942 · Cal. EC-978 (18-jul-2024)');
      setDefaultCurve('PROCEQ_N_STANDARD');
      setNotes('');
      setPhotoUrl(undefined);
      setGpsLocation(undefined);
    }
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedDataUrl = await compressImageFile(file, 1000, 0.72);
      setPhotoUrl(compressedDataUrl);
    } catch (err) {
      console.error('Error procesando foto del proyecto:', err);
      notify({
        title: 'No se pudo procesar la foto',
        message: 'Intenta de nuevo con otra imagen.',
        tone: 'warning'
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      notify({
        title: 'GPS no disponible',
        message: 'Este dispositivo o navegador no soporta geolocalización.',
        tone: 'warning'
      });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: Date.now()
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        notify({
          title: 'No se pudo obtener la ubicación',
          message: err.message || 'Verifica que el GPS y los permisos de ubicación estén activados.',
          tone: 'warning'
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify({
        title: 'Falta el nombre de la obra',
        message: 'Por favor ingresa el nombre de la obra o proyecto.',
        tone: 'warning'
      });
      return;
    }

    const now = Date.now();
    const projectRecord: Project = {
      id: initialData?.id || `prj-${now}`,
      code: code.trim() || `OBRA-${new Date().getFullYear()}-01`,
      name: name.trim(),
      client: client.trim() || 'Constructora / Cliente',
      location: location.trim() || 'Dirección de obra',
      municipality: municipality.trim() || 'Bogotá D.C.',
      department: department.trim() || 'Cundinamarca',
      contractor: contractor.trim() || 'Contratista de Obra',
      supervision: supervision.trim() || 'Interventoría Técnica',
      engineerInCharge: engineerInCharge.trim() || 'Ingeniero Responsable',
      licenseNumber: licenseNumber.trim(),
      defaultHammerModel: defaultHammerModel.trim(),
      defaultHammerSerial: defaultHammerSerial.trim(),
      defaultCurve: defaultCurve,
      notes: notes.trim(),
      photoUrl,
      gpsLocation,
      createdAt: initialData?.createdAt || now,
      updatedAt: now
    };

    onSave(projectRecord);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialData ? 'Editar Proyecto de Esclerometría' : 'Crear Nuevo Proyecto / Obra'}
      subtitle="Información técnica y datos legales para informes bajo NSR-10"
      icon={<Building2 className="h-5 w-5" />}
      accent="sky"
      size="md"
    >
        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 grow text-sm">
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor={`${fid}-name`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Nombre de la Obra / Estructura *
              </label>
              <input
                type="text"
                required
                id={`${fid}-name`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ej: Torres de San Jerónimo - Etapa 2"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              />
            </div>

            <div>
              <label htmlFor={`${fid}-code`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Código de Proyecto
              </label>
              <input
                type="text"
                id={`${fid}-code`}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="OBRA-2026-01"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-sm font-mono text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor={`${fid}-client`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Cliente / Propietario
              </label>
              <input
                type="text"
                id={`${fid}-client`}
                value={client}
                onChange={(e) => setClient(e.target.value)}
                placeholder="ej: Constructora Bolívar S.A."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              />
            </div>

            <div>
              <label htmlFor={`${fid}-department`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Departamento
              </label>
              <select
                id={`${fid}-department`}
                value={department}
                onChange={(e) => {
                  const newDept = e.target.value;
                  setDepartment(newDept);
                  setMunicipality(MUNICIPIOS_POR_DEPARTAMENTO[newDept]?.[0] || '');
                }}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              >
                {DEPARTAMENTOS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${fid}-municipality`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Municipio / Ciudad
              </label>
              <select
                id={`${fid}-municipality`}
                value={municipality}
                onChange={(e) => setMunicipality(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              >
                {/* Si el proyecto tenía un municipio fuera de la lista oficial (dato antiguo), se conserva como opción extra */}
                {municipality && !(MUNICIPIOS_POR_DEPARTAMENTO[department] || []).includes(municipality) && (
                  <option value={municipality}>{municipality}</option>
                )}
                {(MUNICIPIOS_POR_DEPARTAMENTO[department] || []).map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={`${fid}-location`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Dirección / Ubicación en Obra
            </label>
            <input
              type="text"
              id={`${fid}-location`}
                value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="ej: Carrera 43A # 1-50, El Poblado"
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${fid}-contractor`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Contratista Constructor
              </label>
              <input
                type="text"
                id={`${fid}-contractor`}
                value={contractor}
                onChange={(e) => setContractor(e.target.value)}
                placeholder="ej: Consorcio Edificaciones SAS"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              />
            </div>

            <div>
              <label htmlFor={`${fid}-supervision`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Interventoría / Supervisión Técnica
              </label>
              <input
                type="text"
                id={`${fid}-supervision`}
                value={supervision}
                onChange={(e) => setSupervision(e.target.value)}
                placeholder="ej: Interventorías Colombianas SAS"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${fid}-engineer`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Ingeniero Especialista Responsable
              </label>
              <input
                type="text"
                id={`${fid}-engineer`}
                value={engineerInCharge}
                onChange={(e) => setEngineerInCharge(e.target.value)}
                placeholder="ej: Ing. Carlos Andrés Restrepo"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              />
            </div>

            <div>
              <label htmlFor={`${fid}-license`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                Matrícula Profesional (COPNIA)
              </label>
              <input
                type="text"
                id={`${fid}-license`}
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder="ej: TP 25202-18456 CND"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white font-mono focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="font-semibold text-sky-700 dark:text-sky-400">Equipo Esclerómetro & Curva Predeterminada</h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor={`${fid}-hammer-model`} className="block text-slate-600 dark:text-slate-400 mb-1">Modelo de Martillo</label>
                <input
                  type="text"
                  id={`${fid}-hammer-model`}
                value={defaultHammerModel}
                  onChange={(e) => setDefaultHammerModel(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono text-xs focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor={`${fid}-hammer-serial`} className="block text-slate-600 dark:text-slate-400 mb-1">Serial / Calibración</label>
                <input
                  type="text"
                  id={`${fid}-hammer-serial`}
                value={defaultHammerSerial}
                  onChange={(e) => setDefaultHammerSerial(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white font-mono text-xs focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor={`${fid}-curve`} className="block text-slate-600 dark:text-slate-400 mb-1">Curva por Defecto</label>
                <select
                  id={`${fid}-curve`}
                value={defaultCurve}
                  onChange={(e) => setDefaultCurve(e.target.value as CurveModel)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-900 dark:text-white text-xs focus:outline-none"
                >
                  <option value="PROCEQ_N_STANDARD">Proceq Tipo N (Cilindro Ø15x30)</option>
                  <option value="PROCEQ_N_CUBE">Proceq Tipo N (Cubo 150mm)</option>
                  <option value="NSR10_COLOMBIA">Ajuste Empírico A (no normativo)</option>
                  <option value="ASTM_POLYNOMIAL">Ajuste Empírico B (no normativo)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="font-semibold text-sky-700 dark:text-sky-400">Foto General y Ubicación GPS de la Obra</h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Foto general del proyecto */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Foto General del Proyecto</label>
                {photoUrl ? (
                  <div className="relative group rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
                    <img
                      src={photoUrl}
                      alt="Foto general del proyecto"
                      className="w-full h-32 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoUrl(undefined)}
                      className="absolute top-1 right-1 h-9 w-9 inline-flex items-center justify-center rounded-xl bg-rose-600/90 text-white hover:bg-rose-600 transition"
                      title="Eliminar foto"
                      aria-label="Eliminar foto general del proyecto"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <label className="min-h-20 w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-1 text-slate-500 dark:text-slate-400 cursor-pointer hover:border-brand-500 hover:text-brand-600 transition">
                    <Camera className="h-5 w-5" />
                    <span className="text-xs font-medium">Tomar / Subir Foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              {/* Punto GPS */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Punto GPS (para el informe)</label>
                <div className="h-32 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 flex flex-col items-center justify-center gap-1.5 text-center">
                  {gpsLocation ? (
                    <>
                      <MapPin className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                      <span className="font-mono text-xs text-slate-900 dark:text-white">
                        {gpsLocation.lat.toFixed(6)}, {gpsLocation.lng.toFixed(6)}
                      </span>
                      {gpsLocation.accuracy != null && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          ±{Math.round(gpsLocation.accuracy)} m de precisión
                        </span>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        <button
                          type="button"
                          onClick={handleCaptureGps}
                          disabled={locating}
                          className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline disabled:opacity-50"
                        >
                          Actualizar
                        </button>
                        <button
                          type="button"
                          onClick={() => setGpsLocation(undefined)}
                          className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Quitar
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCaptureGps}
                      disabled={locating}
                      className="flex flex-col items-center gap-1.5 text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition disabled:opacity-60"
                    >
                      {locating ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <LocateFixed className="h-5 w-5" />
                      )}
                      <span className="text-xs font-medium">
                        {locating ? 'Obteniendo ubicación…' : 'Capturar Ubicación Actual'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div>
            <label htmlFor={`${fid}-notes`} className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
              Notas Generales de la Obra
            </label>
            <textarea
              rows={2}
              id={`${fid}-notes`}
                value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Objetivos del estudio, especificaciones de la mezcla de concreto..."
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5 min-h-11 text-slate-900 dark:text-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 focus:outline-none transition"
            />
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-3 sticky bottom-0 z-10 ios-glass ios-hairline-t -mx-5 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="ios-press min-h-11 px-5 py-2 rounded-full bg-slate-500/10 dark:bg-slate-500/25 hover:bg-slate-500/20 text-brand-600 dark:text-brand-400 text-[15px] font-medium transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="ios-press min-h-11 px-6 py-2 rounded-full bg-brand-600 hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400 text-white text-[15px] font-semibold flex items-center gap-1.5 shadow-sm transition"
            >
              <Save className="h-4 w-4" />
              <span>{initialData ? 'Actualizar Proyecto' : 'Guardar Proyecto'}</span>
            </button>
          </div>

        </form>
    </Modal>
  );
};
