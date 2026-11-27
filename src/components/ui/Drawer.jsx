import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from './useDialogFocus';
import { AnimatePresence, useIsPresent } from 'framer-motion';
import MotionLayer from './MotionLayer';

export function Drawer({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  navigation,
  width = 460,
  centered = false,
  className = '',
}) {
  const present = useIsPresent();
  const drawerRef = useRef(null);

  const titleId = useId();
  const restoreFocus = useDialogFocus(isOpen && present, drawerRef, onClose);

  return createPortal(
    <AnimatePresence propagate onExitComplete={restoreFocus}>
      {isOpen && present && (
        <MotionLayer kind="scrim"
          className="ui-drawer-portal"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 'var(--z-drawer, 60)',
            display: 'flex',
            justifyContent: centered ? 'center' : 'flex-end',
            alignItems: centered ? 'center' : undefined,
          }}
        >
          {/* Backdrop */}
          <div
            onClick={onClose}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'var(--scrim)',
              backdropFilter: 'blur(8px)',
            }}
          />

          {/* Drawer Panel */}
          <MotionLayer ref={drawerRef} kind={centered ? 'panel' : 'side'}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={`ui-drawer-panel ${className}`}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: width,
              height: centered ? 'min(840px, calc(100dvh - 48px))' : 'calc(100dvh - 24px)',
              margin: 12,
              background: 'var(--surface-floating)',
              border: '1px solid var(--border-light)',
              borderRadius: 'var(--radius-drawer)',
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
                padding: '20px 24px',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div>
                <h2
                  id={titleId}
                  style={{
                    fontSize: 22,
                    fontWeight: 600,
                    color: 'var(--text)',
                    margin: 0,
                  }}
                >
                  {title}
                </h2>
                {description && (
                  <p
                    style={{
                      fontSize: 'var(--font-meta, 12px)',
                      color: 'var(--text3)',
                      margin: '4px 0 0 0',
                    }}
                  >
                    {description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar drawer"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 'var(--radius-pill)',
                  border: '1px solid var(--border-strong)',
                  background: 'transparent',
                  color: 'var(--text3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                  transition: 'background var(--t-fast, 120ms) ease',
                }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 16, height: 16 }}>
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {navigation}

            {/* Content Body */}
            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
              }}
            >
              {children}
            </div>

            {/* Footer */}
            {footer && (
              <div
                style={{
                  padding: '16px 24px',
                  borderTop: '1px solid var(--border)',
                  background: 'var(--surface-floating)',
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

export default Drawer;
