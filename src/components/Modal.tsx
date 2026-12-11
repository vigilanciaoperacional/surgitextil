import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-xl',
}: ModalProps) {
  const startedOnBackdropRef = useRef(false);
  const selectActiveRef = useRef(false);
  const selectTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      startedOnBackdropRef.current = false;
      selectActiveRef.current = false;
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'SELECT' || selectActiveRef.current) return;
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (selectTimeoutRef.current !== null) {
        window.clearTimeout(selectTimeoutRef.current);
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const isSelectElement = (target: EventTarget | null) =>
    target instanceof HTMLElement && (target.tagName === 'SELECT' || target.tagName === 'OPTION' || Boolean(target.closest('select')));

  const markSelectActive = () => {
    if (selectTimeoutRef.current !== null) {
      window.clearTimeout(selectTimeoutRef.current);
      selectTimeoutRef.current = null;
    }
    selectActiveRef.current = true;
  };

  const scheduleSelectRelease = () => {
    if (selectTimeoutRef.current !== null) {
      window.clearTimeout(selectTimeoutRef.current);
    }
    selectTimeoutRef.current = window.setTimeout(() => {
      if (document.activeElement?.tagName !== 'SELECT') {
        selectActiveRef.current = false;
      }
      selectTimeoutRef.current = null;
    }, 300);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
      onPointerDown={(e) => {
        if (selectActiveRef.current || document.activeElement?.tagName === 'SELECT') {
          startedOnBackdropRef.current = false;
          return;
        }
        startedOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOnBackdrop = startedOnBackdropRef.current;
        startedOnBackdropRef.current = false;
        if (selectActiveRef.current || document.activeElement?.tagName === 'SELECT') {
          return;
        }
        if (startedOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${maxWidth} rounded-lg border border-slate-200 bg-white shadow-xl transition-transform duration-150`}
        onPointerDownCapture={(e) => {
          startedOnBackdropRef.current = false;
          if (isSelectElement(e.target)) {
            markSelectActive();
          }
        }}
        onFocusCapture={(e) => {
          if (isSelectElement(e.target)) {
            markSelectActive();
          }
        }}
        onChangeCapture={(e) => {
          if (isSelectElement(e.target)) {
            markSelectActive();
            scheduleSelectRelease();
          }
        }}
        onBlurCapture={(e) => {
          if (isSelectElement(e.target)) {
            scheduleSelectRelease();
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="modal-title" className="text-base font-semibold text-slate-900">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label="Fechar janela"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
