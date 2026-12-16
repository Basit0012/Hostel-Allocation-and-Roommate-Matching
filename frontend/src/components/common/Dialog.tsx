import React, { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { lockScroll } from '@/lib/scroll';
import { cn } from '@/lib/utils';

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Accessible name. */
  label: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

const OpenDialog: React.FC<DialogProps> = ({ onClose, label, className, style, children }) => {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const unlock = lockScroll();
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => {
      dialog.close();
      unlock();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      data-lenis-prevent
      className={cn('dialog', className)}
      style={style}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
};

/**
 * Modal surface on the native <dialog>: focus stays inside, Escape and the backdrop close it,
 * and focus returns to the control that opened it.
 */
export const Dialog: React.FC<DialogProps> = (props) => (props.isOpen ? <OpenDialog {...props} /> : null);

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  maxWidth?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  maxWidth = '540px',
  footer,
  children,
}) => (
  <Dialog isOpen={isOpen} onClose={onClose} label={title} style={{ maxWidth }}>
    <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-3 sm:px-6">
        <div className="min-w-0 py-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      {footer && <div className="border-t border-border bg-card px-5 py-4 sm:px-6">{footer}</div>}
    </div>
  </Dialog>
);
