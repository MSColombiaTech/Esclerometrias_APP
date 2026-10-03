import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Trash2 } from 'lucide-react';
import { Modal, ModalAccent } from './Modal';

/**
 * Diálogo de confirmación / aviso consistente con el diseño de la app.
 * Sustituye a window.confirm() y window.alert().
 *
 * Uso:
 *   const { confirm, notify } = useConfirm();
 *   if (await confirm({ title: '¿Eliminar?', message: '...', tone: 'danger' })) { ... }
 *   await notify({ title: 'Listo', message: '...', tone: 'success' });
 */

export type ConfirmTone = 'danger' | 'warning' | 'info' | 'success';

export interface ConfirmOptions {
  title: string;
  message?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

interface ConfirmDialogProps extends ConfirmOptions {
  isOpen: boolean;
  /** Si es true sólo muestra un botón (modo aviso, equivalente a alert()). */
  alertOnly?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const TONE_ACCENT: Record<ConfirmTone, ModalAccent> = {
  danger: 'rose',
  warning: 'amber',
  info: 'sky',
  success: 'emerald'
};

const TONE_BUTTON: Record<ConfirmTone, string> = {
  // Texto coloreado como en iOS: rojo destructivo, azul del sistema para el resto.
  danger: 'text-rose-600 dark:text-rose-400 focus-visible:ring-rose-400',
  warning: 'text-amber-700 dark:text-amber-400 focus-visible:ring-amber-400',
  info: 'text-brand-600 dark:text-brand-400 focus-visible:ring-brand-400',
  success: 'text-brand-600 dark:text-brand-400 focus-visible:ring-emerald-400'
};

function ToneIcon({ tone }: { tone: ConfirmTone }) {
  if (tone === 'danger') return <Trash2 className="h-5 w-5" />;
  if (tone === 'warning') return <AlertTriangle className="h-5 w-5" />;
  if (tone === 'success') return <CheckCircle2 className="h-5 w-5" />;
  return <Info className="h-5 w-5" />;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  tone = 'info',
  alertOnly = false,
  onConfirm,
  onCancel
}) => {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  if (!isOpen) return null;

  // En acciones destructivas el foco inicial va a "Cancelar" para evitar borrados accidentales.
  const initialFocus = !alertOnly && tone === 'danger' ? cancelRef : confirmRef;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title={title}
      icon={<ToneIcon tone={tone} />}
      accent={TONE_ACCENT[tone]}
      size="sm"
      role="alertdialog"
      elevated
      hideCloseButton
      initialFocusRef={initialFocus as React.RefObject<HTMLElement>}
    >
      {message && (
        <div className="px-5 pt-4 pb-5 text-[15px] text-slate-700 dark:text-slate-200 leading-relaxed">{message}</div>
      )}
      {/* Botonera tipo UIAlertController: botones de texto a todo el ancho separados por hairlines */}
      <div className={`ios-hairline-t grid ${alertOnly ? 'grid-cols-1' : 'grid-cols-2'} mt-auto`}>
        {!alertOnly && (
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="ios-press min-h-12 px-4 py-3 text-[17px] font-normal text-brand-600 dark:text-brand-400 hover:bg-slate-500/10 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 shadow-[inset_-0.5px_0_0_rgb(60_60_67/0.29)] dark:shadow-[inset_-0.5px_0_0_rgb(84_84_88/0.65)]"
          >
            {cancelLabel}
          </button>
        )}
        <button
          ref={confirmRef}
          type="button"
          onClick={onConfirm}
          className={`ios-press min-h-12 px-4 py-3 text-[17px] font-semibold hover:bg-slate-500/10 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${TONE_BUTTON[tone]}`}
        >
          {confirmLabel || (alertOnly ? 'Entendido' : 'Confirmar')}
        </button>
      </div>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Provider + hook basado en promesas
// ---------------------------------------------------------------------------

interface PendingDialog extends ConfirmOptions {
  alertOnly: boolean;
  resolve: (value: boolean) => void;
}

interface ConfirmContextValue {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  notify: (opts: ConfirmOptions) => Promise<void>;
}

const ConfirmContext = createContext<ConfirmContextValue | undefined>(undefined);

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState<PendingDialog | null>(null);

  const confirm = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending({ ...opts, alertOnly: false, resolve });
      }),
    []
  );

  const notify = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<void>((resolve) => {
        setPending({ ...opts, alertOnly: true, resolve: () => resolve() });
      }),
    []
  );

  const close = (result: boolean) => {
    if (pending) pending.resolve(result);
    setPending(null);
  };

  return (
    <ConfirmContext.Provider value={{ confirm, notify }}>
      {children}
      {pending && (
        <ConfirmDialog
          isOpen
          title={pending.title}
          message={pending.message}
          confirmLabel={pending.confirmLabel}
          cancelLabel={pending.cancelLabel}
          tone={pending.tone}
          alertOnly={pending.alertOnly}
          onConfirm={() => close(true)}
          onCancel={() => close(false)}
        />
      )}
    </ConfirmContext.Provider>
  );
};

export const useConfirm = (): ConfirmContextValue => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm debe usarse dentro de <ConfirmProvider>');
  }
  return ctx;
};
