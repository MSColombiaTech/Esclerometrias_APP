import React, { useEffect, useId, useRef, useState } from 'react';
import {
  MoreHorizontal,
  Sun,
  Moon,
  Calculator,
  BookOpen,
  Download,
  Upload,
  LogIn,
  LogOut,
  Cloud,
  UserCheck
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

/**
 * Menú desplegable "Más opciones" de la barra superior.
 * Agrupa las acciones secundarias (tema, calculadora, normativa, copias de respaldo y sesión)
 * para que la cabecera sólo muestre 2 acciones principales.
 *
 * Accesibilidad: patrón "menu button" de WAI-ARIA
 * - aria-haspopup / aria-expanded / aria-controls en el botón
 * - role="menu" + role="menuitem"
 * - Flechas ↑/↓, Inicio/Fin para navegar, Esc para cerrar y devolver el foco
 * - Cierre al hacer clic fuera
 */

interface HeaderMoreMenuProps {
  onOpenCalculator: () => void;
  onOpenNorms: () => void;
  onExportBackup: () => void;
  onImportBackup: (e: React.ChangeEvent<HTMLInputElement>) => void;
  user: { displayName?: string | null; email?: string | null; photoURL?: string | null } | null;
  isSyncing: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const HeaderMoreMenu: React.FC<HeaderMoreMenuProps> = ({
  onOpenCalculator,
  onOpenNorms,
  onExportBackup,
  onImportBackup,
  user,
  isSyncing,
  onSignIn,
  onSignOut
}) => {
  const { isDark, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getItems = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') || []);

  useEffect(() => {
    if (!open) return;
    // Foco al primer elemento al abrir
    const t = window.setTimeout(() => getItems()[0]?.focus(), 0);
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const close = (returnFocus = true) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  const run = (fn: () => void) => () => {
    close();
    fn();
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const items = getItems();
    const idx = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

  // Ítems estilo menú contextual iOS: texto a la izquierda, icono a la derecha, 44px de alto,
  // resaltado gris translúcido al pasar/enfocar.
  const itemClass =
    'w-full min-h-11 px-4 py-2.5 text-left text-[15px] font-normal flex flex-row-reverse items-center justify-between gap-3 text-black dark:text-white hover:bg-slate-500/15 focus:bg-slate-500/15 focus:outline-none transition-colors';

  const userName = user ? user.displayName || user.email?.split('@')[0] || 'Usuario' : '';

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Más opciones"
        title="Más opciones"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="ios-press relative h-10 min-w-10 px-2.5 rounded-full bg-brand-500/10 hover:bg-brand-500/20 dark:bg-brand-500/20 dark:hover:bg-brand-500/30 text-brand-600 dark:text-brand-400 inline-flex items-center justify-center gap-1.5 text-[15px] font-medium transition"
      >
        {user?.photoURL ? (
          <img src={user.photoURL} alt="" className="h-6 w-6 rounded-full border border-emerald-400" />
        ) : (
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        )}
        <span className="hidden lg:inline">Más opciones</span>
        {user && (
          <span
            className={`absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900 ${
              isSyncing ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
            }`}
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Más opciones"
          onKeyDown={handleMenuKeyDown}
          className="ios-glass ios-list absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] z-50 origin-top-right animate-menu-in rounded-[14px] overflow-hidden shadow-[0_10px_40px_-6px_rgb(0_0_0/0.3)] ring-1 ring-black/5 dark:ring-white/10"
        >
          {/* Sesión */}
          {user && (
            <div className="px-4 py-2.5 bg-emerald-500/10 flex items-center gap-2" role="presentation">
              <UserCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200 truncate">{userName}</p>
                <p className="text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-1" role="status">
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                  {isSyncing ? 'Sincronizando…' : 'Datos guardados en la nube'}
                </p>
              </div>
            </div>
          )}

          <button type="button" role="menuitem" className={itemClass} onClick={run(toggleTheme)}>
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-sky-700" aria-hidden="true" />
            )}
            <span>{isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}</span>
          </button>

          <button type="button" role="menuitem" className={itemClass} onClick={run(onOpenCalculator)}>
            <Calculator className="h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <span>Calculadora rápida de campo</span>
          </button>

          <button type="button" role="menuitem" className={itemClass} onClick={run(onOpenNorms)}>
            <BookOpen className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <span>Guía de normativa (NTC 3692 / NSR-10)</span>
          </button>

          <div className="h-2 bg-black/[0.08] dark:bg-black/40" role="separator" />

          <button type="button" role="menuitem" className={itemClass} onClick={run(onExportBackup)}>
            <Download className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span>Descargar copia de seguridad</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => {
              close(false);
              fileInputRef.current?.click();
            }}
          >
            <Upload className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span>Restaurar copia de seguridad</span>
          </button>

          <div className="h-2 bg-black/[0.08] dark:bg-black/40" role="separator" />

          {user ? (
            <button
              type="button"
              role="menuitem"
              className={`${itemClass} !text-rose-600 dark:!text-rose-400`}
              onClick={run(onSignOut)}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Cerrar sesión</span>
            </button>
          ) : (
            <button type="button" role="menuitem" className={itemClass} onClick={run(onSignIn)}>
              <LogIn className="h-4 w-4 text-brand-700 dark:text-brand-300" aria-hidden="true" />
              <span className="flex flex-col">
                <span>Iniciar sesión</span>
                <span className="text-xs font-normal text-slate-600 dark:text-slate-400">Guarda tus datos en la nube</span>
              </span>
            </button>
          )}
        </div>
      )}

      {/* Input de archivo fuera del menú para que siga montado tras cerrarlo */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={onImportBackup}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />
    </div>
  );
};
