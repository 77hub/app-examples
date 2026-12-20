import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface OverlayBaseProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  footer?: React.ReactNode;
  /** 点击遮罩关闭，默认 true */
  closeOnBackdrop?: boolean;
  /** 按 ESC 键关闭，默认 true */
  closeOnEsc?: boolean;
  className?: string;
  children: React.ReactNode;
}

export interface ModalProps extends OverlayBaseProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface DrawerProps extends OverlayBaseProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  side?: 'right' | 'left';
}

const MODAL_SIZE_CLASS: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
};

const DRAWER_SIZE_CLASS: Record<NonNullable<DrawerProps['size']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-xl',
  xl: 'max-w-3xl',
};

const overlayStack: symbol[] = [];
let savedBodyOverflow: string | null = null;

function useOverlayDismiss(open: boolean, closeOnEsc: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const token = Symbol('overlay');
    if (overlayStack.length === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    overlayStack.push(token);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (closeOnEsc && event.key === 'Escape' && overlayStack[overlayStack.length - 1] === token) {
        event.stopPropagation();
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      const idx = overlayStack.lastIndexOf(token);
      if (idx !== -1) overlayStack.splice(idx, 1);
      if (overlayStack.length === 0 && savedBodyOverflow !== null) {
        document.body.style.overflow = savedBodyOverflow;
        savedBodyOverflow = null;
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closeOnEsc]);
}

function renderInPortal(node: React.ReactNode): React.ReactPortal | React.ReactNode {
  if (typeof document !== 'undefined' && document.body) {
    return createPortal(node, document.body);
  }
  return node;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  description,
  footer,
  closeOnBackdrop = true,
  closeOnEsc = true,
  size = 'md',
  className = '',
  children,
}) => {
  useOverlayDismiss(open, closeOnEsc, onClose);
  if (!open) return null;

  return renderInPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={() => {
          if (closeOnBackdrop) onClose();
        }}
      />
      <div
        className={`relative z-10 flex max-h-[85vh] w-full flex-col overflow-hidden rounded-lg border border-border bg-background text-foreground shadow-xl ${MODAL_SIZE_CLASS[size]} ${className}`.trim()}
      >
        {(title || description) && (
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
            <div className="min-w-0 space-y-0.5">
              {title && <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>}
              {description && <p className="text-xs text-muted-foreground">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
  );
};

export const Drawer: React.FC<DrawerProps> = ({
  open,
  onClose,
  title,
  description,
  footer,
  closeOnBackdrop = true,
  closeOnEsc = true,
  size = 'md',
  side = 'right',
  className = '',
  children,
}) => {
  useOverlayDismiss(open, closeOnEsc, onClose);
  if (!open) return null;

  const sideClass = side === 'left' ? 'justify-start' : 'justify-end';
  const borderClass = side === 'left' ? 'border-r' : 'border-l';

  return renderInPortal(
    <div
      className={`fixed inset-0 z-50 flex ${sideClass}`}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={() => {
          if (closeOnBackdrop) onClose();
        }}
      />
      <div
        className={`relative z-10 flex h-full w-full flex-col bg-background text-foreground shadow-2xl ${borderClass} border-border ${DRAWER_SIZE_CLASS[size]} ${className}`.trim()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="min-w-0 space-y-0.5">
            {title && <h2 className="truncate text-sm font-semibold text-foreground">{title}</h2>}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭抽屉"
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
  );
};
