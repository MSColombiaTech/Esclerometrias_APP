import React from 'react';
import { SclerometryTest } from '../types';
import { calculateProjectAverageMetrics, ProjectAverageMetrics } from '../core/sclerometry';

// Re-export for any backward compatibility
export type { ProjectAverageMetrics };
export { calculateProjectAverageMetrics };

interface ProjectAverageTableProps {
  tests: SclerometryTest[];
  className?: string;
  showCaption?: boolean;
}

export const ProjectAverageTable: React.FC<ProjectAverageTableProps> = ({
  tests,
  className = '',
  showCaption = true,
}) => {
  const metrics = calculateProjectAverageMetrics(tests);

  return (
    <div className={`inline-block ${className}`}>
      {showCaption && (
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Cuadro Promedio del Proyecto
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
            {metrics.validCount} elemento{metrics.validCount === 1 ? '' : 's'} evaluado{metrics.validCount === 1 ? '' : 's'}
          </span>
        </div>
      )}

      {/* Tabla integrada con el sistema de diseño de la aplicación */}
      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
        <table className="border-collapse text-xs sm:text-sm font-sans min-w-[270px] sm:min-w-[300px]">
          <thead>
            <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
              <th className="font-semibold text-slate-600 dark:text-slate-300 px-3.5 py-2 text-left text-xs uppercase tracking-wider border-r border-slate-200 dark:border-slate-800 select-none">
                Promedio
              </th>
              <th className="font-semibold text-slate-600 dark:text-slate-300 px-3.5 py-2 text-center text-xs uppercase tracking-wider border-r border-slate-200 dark:border-slate-800 select-none w-24">
                Σ
              </th>
              <th className="font-bold text-sky-600 dark:text-sky-400 px-3.5 py-2 text-center text-xs uppercase tracking-wider select-none w-24">
                psi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {/* Fila 1: Resistencia (Suma y Promedio) */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
              <td className="text-slate-600 dark:text-slate-400 font-medium px-3.5 py-2.5 text-left border-r border-slate-200 dark:border-slate-800 capitalize">
                resistencia
              </td>
              <td className="text-slate-800 dark:text-slate-200 font-bold font-mono px-3.5 py-2.5 text-center border-r border-slate-200 dark:border-slate-800 text-xs sm:text-sm">
                {metrics.validCount > 0 ? metrics.sumPsi.toFixed(2) : '0.00'}
              </td>
              <td className="font-bold font-mono text-sky-600 dark:text-sky-400 px-3.5 py-2.5 text-center text-xs sm:text-sm">
                {metrics.validCount > 0 ? metrics.avgPsi.toFixed(2) : '0.00'}
              </td>
            </tr>

            {/* Fila 2: % f'c especificado y Cumplimiento Global */}
            <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
              <td className="text-slate-600 dark:text-slate-400 font-medium px-3.5 py-2.5 text-left border-r border-slate-200 dark:border-slate-800">
                % f'c espec.
              </td>
              <td className="font-bold font-mono text-slate-800 dark:text-slate-200 px-3.5 py-2.5 text-center border-r border-slate-200 dark:border-slate-800 text-xs sm:text-sm">
                {metrics.hasDesign ? metrics.ratioFcEspec.toFixed(2) : 'N/A'}
              </td>
              <td className="px-3.5 py-2.5 text-center">
                {metrics.complianceLabel === 'SÍ' ? (
                  <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-md font-bold text-xs bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 shadow-xs tracking-wide">
                    SÍ
                  </span>
                ) : metrics.complianceLabel === 'NO' ? (
                  <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-md font-bold text-xs bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 shadow-xs tracking-wide">
                    NO
                  </span>
                ) : (
                  <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md font-medium text-xs bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    N/A
                  </span>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
