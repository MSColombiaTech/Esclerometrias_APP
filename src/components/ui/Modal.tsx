import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Modal accesible reutilizable.
 * - role="dialog" (o "alertdialog") + aria-modal + aria-labelledby/aria-describedby
 * - Cierre con tecla Esc (sólo el modal superior de la pila)
 * - Trap de foco (Tab / Shift+Tab ciclan dentro del diálogo)
 * - Devuelve el foco al elemento que abrió el modal al cerrarse
 * - Bloquea el scroll del <body> mientras haya algún modal abierto
 * - Header, anchos y estilos unificados para toda la app
 */

export type ModalSize = 'sm' | 'md' | 'lg';
export type ModalAccent = 'brand' | 'sky' | 'amber' | 'emerald' | 'rose' | 'slate';

interface ModalProps {
  isOpen?: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: ModalAccent;
  /** sm = 28rem (confirmaciones), md = 42rem (formularios cortos), lg = 56rem (formularios largos / informes) */
  size?: ModalSize;
  role?: 'dialog' | 'alertdialog';
  /** Elemento que recibe el foco al abrir. Por defecto: primer campo/botón del cuerpo. */
  initialFocusRef?: React.RefObject<HTMLElement>;
  /** Capa superior (p.ej. diálogos de confirmación sobre otro modal). */
  elevated?: boolean;
  closeLabel?: string;
  hideCloseButton?: boolean;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-2xl',
  lg: 'max-w-4xl'
};

const ACCENT_CLASSES: Record<ModalAccent, string> = {
  brand: 'bg-brand-500/15 text-brand-700 dark:text-brand-300 border-brand-500/30',
  sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  slate: 'bg-slate-500/15 text-slate-700 dark:text-slate-200 border-slate-500/30'
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

// Pila global de modales abiertos: sólo el superior responde a Esc / trap de foco.
const modalStack: string[] = [];

function getFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

export const Modal: React.FC<ModalProps> = ({
  isOpen = true,
  onClose,
  title,
  subtitle,
  icon,
  accent = 'brand',
  size = 'md',
  role = 'dialog',
  initialFocusRef,
  elevated = false,
  closeLabel = 'Cerrar ventana',
  hideCloseButton = false,
  children
}) => {
  const reactId = useId();
  const titleId = `modal-title-${reactId}`;
  const descId = `modal-desc-${reactId}`;
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const id = reactId;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    modalStack.push(id);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Foco inicial
    const panel = panelRef.current;
    const focusTimer = window.setTimeout(() => {
      if (!panel) return;
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
        return;
      }
      const focusables = getFocusable(panel).filter((el) => el !== closeBtnRef.current);
      (focusables[0] || closeBtnRef.current || panel).focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== id) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const focusables = getFocusable(panel);
        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey && (active === first || !panel.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      const idx = modalStack.lastIndexOf(id);
      if (idx >= 0) modalStack.splice(idx, 1);
      if (modalStack.length === 0) {
        document.body.style.overflow = prevOverflow === 'hidden' ? '' : prevOverflow;
      }
      if (previouslyFocused && typeof previouslyFocused.focus === 'function' && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  // Presentación estilo iOS:
  // - Móvil (< sm): "sheet" que sube desde abajo, esquinas superiores grandes, asa (grabber) y
  //   márgenes de área segura. Las alertas (alertdialog, size sm) se mantienen centradas como UIAlertController.
  // - Escritorio/tablet (>= sm): tarjeta centrada con esquinas de 28px y aparición "pop".
  // Tocar el fondo atenuado NO cierra la hoja a propósito (formularios largos de campo: evita
  // perder lecturas por un toque accidental). Cierre: botón X o Esc.
  const isAlert = role === 'alertdialog';
  const asSheet = !isAlert;

  return (
    <div
      className={`fixed inset-0 ${elevated ? 'z-[60]' : 'z-50'} flex ${
        asSheet ? 'items-end sm:items-center' : 'items-center'
      } justify-center ${asSheet ? 'p-0 pt-6 sm:p-6' : 'p-6'} bg-black/40 dark:bg-black/60 backdrop-blur-[2px] overflow-y-auto animate-fade-in`}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? descId : undefined}
        tabIndex={-1}
        className={`relative w-full ${SIZE_CLASSES[size]} bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 overflow-hidden flex flex-col focus:outline-none shadow-[0_20px_60px_-10px_rgb(0_0_0/0.35)] ${
          asSheet
            ? 'rounded-t-[28px] sm:rounded-[28px] max-h-[94dvh] sm:max-h-[90vh] sm:my-auto animate-sheet-up sm:animate-pop-in pb-[env(safe-area-inset-bottom)] sm:pb-0'
            : 'rounded-[22px] max-h-[85vh] animate-pop-in'
        }`}
      >
        {asSheet && (
          <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0" aria-hidden="true">
            <span className="h-[5px] w-9 rounded-full bg-slate-300 dark:bg-slate-600" />
          </div>
        )}

        {/* Barra de navegación de la hoja: título a la izquierda, botón cerrar circular a la derecha */}
        <div className="ios-glass ios-hairline-b px-4 sm:px-5 pt-2.5 pb-3 sm:pt-4 flex items-center justify-between gap-3 shrink-0 sticky top-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div className={`h-9 w-9 rounded-[10px] inline-flex items-center justify-center shrink-0 ${ACCENT_CLASSES[accent]} border-0`} aria-hidden="true">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 id={titleId} className="text-[17px] sm:text-xl font-semibold tracking-[-0.02em] text-black dark:text-white leading-snug">
                {title}
              </h2>
              {subtitle && (
                <p id={descId} className="text-[13px] sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          {!hideCloseButton && (
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              title={closeLabel}
              className="ios-press relative h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-full bg-slate-500/15 dark:bg-slate-500/30 text-slate-600 dark:text-slate-300 hover:bg-slate-500/25 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 before:absolute before:-inset-1.5 before:content-['']"
            >
              <X className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-col flex-1 min-h-0">{children}</div>
      </div>
    </div>
  );
};
