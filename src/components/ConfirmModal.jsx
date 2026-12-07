import MotionLayer from './ui/MotionLayer';
import { useIsPresent } from 'framer-motion';
import { useId, useRef, useState, useEffect } from 'react';
import { useDialogFocus } from './ui/useDialogFocus';
import { useDash } from '../store/useStore';

export default function ConfirmModal({ confirm }) {
  const present = useIsPresent();
  const closeConfirm = useDash(s => s.closeConfirm);
  const overlayClickRef = useRef(false);
  const [inputText, setInputText] = useState('');
  const panelRef = useRef(null);
  const titleId = useId();
  useDialogFocus(present, panelRef, () => closeConfirm(false));

  // Reset input when modal opens/changes
  useEffect(() => {
    setInputText('');
  }, [confirm?.msg]);

  if (!confirm) return null;

  const { msg, sub, danger, requiredText, details } = confirm;
  const isMatch = !requiredText || inputText.trim().toUpperCase() === requiredText.toUpperCase();

  const handleMouseDown = (e) => {
    overlayClickRef.current = e.target === e.currentTarget;
  };

  const handleMouseUp = (e) => {
    if (e.target === e.currentTarget && overlayClickRef.current) {
      closeConfirm(false);
    }
    overlayClickRef.current = false;
  };

  return (
    <MotionLayer kind="scrim"
      id="confirm-overlay"
      style={{ display: 'flex' }}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
    >
      <MotionLayer className="confirm-box" ref={panelRef} role="alertdialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div
          className="confirm-icon"
          style={{ background: danger ? 'var(--red-bg)' : 'var(--accent-bg)', color: danger ? 'var(--red)' : 'var(--accent)' }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </div>
        
        <div id={titleId} className="confirm-msg">{msg}</div>
        {sub && <div className="confirm-sub">{sub}</div>}

        {Array.isArray(details) && details.length > 0 && (
          <ul className="confirm-details" style={{ listStyle: 'none', margin: '14px 0 0', padding: 0, width: '100%', maxHeight: 220, overflowY: 'auto', textAlign: 'left', border: '1px solid var(--border)', borderRadius: 10 }}>
            {details.map((d, i) => (
              <li key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 12px', fontSize: 12, borderTop: i ? '1px solid var(--border)' : 'none' }}>
                <span style={{ color: 'var(--text2)' }}>{d.label}</span>
                <span style={{ fontWeight: 600, color: d.tone || 'var(--text)', whiteSpace: 'nowrap' }}>{d.value}</span>
              </li>
            ))}
          </ul>
        )}

        {requiredText && (
          <div style={{ marginTop: 20, width: '100%' }}>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 8, textAlign: 'left' }}>
              Para confirmar, digite <strong>{requiredText}</strong> abaixo:
            </div>
            <input 
              className="form-input"
              style={{ textAlign: 'center', borderColor: inputText && !isMatch ? 'var(--red)' : '' }}
              placeholder={requiredText}
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              autoFocus
            />
          </div>
        )}

        <div className="confirm-btns" style={{ marginTop: requiredText ? 24 : 12 }}>
          <button className="btn btn-secondary" onClick={() => closeConfirm(false)}>Cancelar</button>
          <button
            className="btn"
            disabled={!isMatch}
            style={{ 
              background: danger ? 'var(--red)' : 'var(--color-accent)',
              color: danger ? 'var(--bg)' : 'var(--on-accent)',
              border: 'none',
              opacity: isMatch ? 1 : 0.5,
              cursor: isMatch ? 'pointer' : 'not-allowed'
            }}
            onClick={() => closeConfirm(true)}
          >
            {confirm.confirmLabel || 'Confirmar'}
          </button>
        </div>
      </MotionLayer>
    </MotionLayer>
  );
}
