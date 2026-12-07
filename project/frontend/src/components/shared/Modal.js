import React, { useEffect, useId, useRef } from 'react';
import { FaTimes } from 'react-icons/fa';

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

const BUTTON_VARIANTS = {
  primary: 'bg-primary-600 hover:bg-primary-700 text-white shadow-sm',
  success: 'bg-healthcare-600 hover:bg-healthcare-700 text-white shadow-sm',
  danger: 'bg-red-600 hover:bg-red-700 text-white shadow-sm',
  warning: 'bg-abha-600 hover:bg-abha-700 text-white shadow-sm',
  secondary: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300',
};

const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  actions,
  footer,
  size = 'md',
  closeOnBackdrop = true,
}) => {
  const dialogRef = useRef(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (isOpen && onClose) {
        onClose();
      }
    };

    const handleCancel = (e) => {
      if (!closeOnBackdrop) {
        e.preventDefault();
        return;
      }
      if (onClose) {
        e.preventDefault();
        onClose();
      }
    };

    const isOutside = (e) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e) => {
      pressedOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e) => {
      if (
        closeOnBackdrop &&
        !('closedBy' in HTMLDialogElement.prototype) &&
        pressedOutsideRef.current &&
        isOutside(e)
      ) {
        onClose?.();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isOpen, onClose, closeOnBackdrop]);

  if (!isOpen) return null;

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      closedby={closeOnBackdrop ? 'any' : 'closerequest'}
      className={`app-dialog w-[calc(100%-2rem)] ${sizeClass} rounded-2xl bg-white p-0 shadow-2xl border border-slate-200 text-slate-900 animate-scale-in open:flex open:flex-col overflow-hidden`}
    >
      {/* Modal Header */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 bg-slate-50/70">
        <h1 id={titleId} className="text-lg font-bold text-slate-900 leading-snug">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 transition-colors"
        >
          <FaTimes className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Modal Body */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5 text-sm text-slate-700">
        {children}
      </div>

      {/* Modal Footer */}
      {footer || (actions && actions.length > 0) ? (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50/70 px-6 py-4">
          {footer ||
            actions.map((action, idx) => {
              const btnVariant = BUTTON_VARIANTS[action.variant] || BUTTON_VARIANTS.secondary;
              return (
                <button
                  key={action.label || idx}
                  type={action.type || 'button'}
                  onClick={action.onClick}
                  disabled={action.disabled || action.loading}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${btnVariant}`}
                >
                  {action.loading ? (
                    <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                  ) : null}
                  {action.label}
                </button>
              );
            })}
        </div>
      ) : null}
    </dialog>
  );
};

export default Modal;
