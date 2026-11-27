import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from './useDialogFocus';
import { AnimatePresence, useIsPresent } from 'framer-motion';
import MotionLayer from './MotionLayer';

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  className = '',
}) {
  const present = useIsPresent();
  const overlayClickRef = useRef(false);

  const titleId = useId();
  const panelRef = useRef(null);
  const restoreFocus = useDialogFocus(isOpen && present, panelRef, onClose);

  const sizeWidths = {
    sm: 420,
    md: 560,
    lg: 760,
  };

  const maxWidth = sizeWidths[size] || sizeWidths.md;

  return createPortal(
    <AnimatePresence propagate onExitComplete={restoreFocus}>
      {isOpen && present && (
        <MotionLayer kind="scrim"
          className="ui-modal-portal"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 'var(--z-modal, 70)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onMouseDown={(e) => { overlayClickRef.current = e.target === e.currentTarget; }}
          onMouseUp={(e) => {
            if (e.target === e.currentTarget && overlayClickRef.current) {
              onClose?.();
            }
            overlayClickRef.current = false;
          }}
        >
          {/* Backdrop */}
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'var(--scrim)',
              backdropFilter: 'blur(8px)',
              pointerEvents: 'none',
            }}
          />

          {/* Modal Container */}
          <MotionLayer
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={`ui-modal-container ${className}`}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth,
              maxHeight: 'calc(100dvh - 32px)',
              background: 'var(--surface-floating)',
              border: '1px solid var(--border-light)',
              borderRadius: 'var(--radius-modal)',
              boxShadow: 'var(--shadow-3)',
              display: 'flex',
              flexDirection: 'column',
              zIndex: 1,
              overflow: 'hidden',
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '18px 22px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <h3
                  id={titleId}
                  style={{
                    fontSize: 20,
                    fontWeight: 600,
                    color: 'var(--text)',
                    margin: 0,
                  }}
                >
                  {title}
                </h3>
                {description && (
                  <p
                    style={{
                      fontSize: 'var(--font-meta, 12px)',
                      color: 'var(--text3)',
                      margin: '2px 0 0 0',
                    }}
                  >
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 'var(--radius-pill)',
                  border: 'none',
                  background: 'var(--bg3)',
                  color: 'var(--text3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}>
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Body */}
            <div
              style={{
                padding: '22px',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              {children}
            </div>

            {/* Footer */}
            {footer && (
              <div
                style={{
                  padding: '14px 22px',
                  borderTop: '1px solid var(--border)',
                  background: 'var(--bg3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 10,
                }}
              >
                {footer}
              </div>
            )}
          </MotionLayer>
        </MotionLayer>
      )}
    </AnimatePresence>,
    document.body
  );
}

export default Modal;
