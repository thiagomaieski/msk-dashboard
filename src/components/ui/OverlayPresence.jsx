import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'framer-motion';

// Reopening during exit starts a fresh form and focus scope, even for the same type.
export default function OverlayPresence({ identity, children, container }) {
  const [session, setSession] = useState({ identity, sequence: identity ? 1 : 0 });
  if (session.identity !== identity) {
    setSession({ identity, sequence: session.sequence + (identity ? 1 : 0) });
  }
  if (!identity && !session.sequence) return null;
  const content = <AnimatePresence key={session.sequence}>{identity ? children : null}</AnimatePresence>;
  return container ? createPortal(content, container) : content;
}
