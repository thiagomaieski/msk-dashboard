import { useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { useMotionPreference } from './motion';

// Each batch starts when its items reach the viewport, including items added by filters or pagination.
export default function MotionSequence({ as = 'div', kind = 'row', ref, children, ...props }) {
  const group = useRef(null);
  const reduced = useMotionPreference();
  useImperativeHandle(ref, () => group.current);

  useLayoutEffect(() => {
    if (reduced || !window.IntersectionObserver || !Element.prototype.animate) return;
    const root = group.current;
    const seen = new WeakSet();
    const running = new Map();
    const card = kind === 'card';
    const observer = new IntersectionObserver(entries => {
      const batch = entries.filter(entry => entry.isIntersecting && entry.target.parentNode === root);
      batch.sort((a, b) => a.target.compareDocumentPosition(b.target) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      const interval = Math.min(card ? 70 : 45, 480 / Math.max(1, batch.length - 1));
      batch.forEach(({ target }, index) => {
        seen.add(target);
        observer.unobserve(target);
        target.removeAttribute('data-entry-pending');
        if (target.contains(document.activeElement)) return;
        const animation = target.animate(
          [{ opacity: 0, translate: card ? '0 34px' : '0 12px', scale: card ? '.985' : '1' },
           { opacity: 1, translate: '0 0', scale: '1' }],
          { id: 'sequence-' + kind, duration: card ? 900 : 550, delay: index * interval,
            fill: 'backwards', easing: 'cubic-bezier(.165,.84,.44,1)' }
        );
        running.set(target, animation);
        animation.onfinish = () => running.delete(target);
      });
    });

    function watch(item) {
      if (item.nodeType !== 1 || item.parentNode !== root || seen.has(item)) return;
      item.setAttribute('data-entry-pending', '');
      observer.observe(item);
    }
    function release(item) {
      observer.unobserve(item);
      item.removeAttribute('data-entry-pending');
      running.get(item)?.cancel();
      running.delete(item);
    }
    function revealFocused(event) {
      let item = event.target;
      while (item && item.parentNode !== root) item = item.parentElement;
      if (item) {
        seen.add(item);
        release(item);
      }
    }
    Array.from(root.children).forEach(watch);
    const changes = new MutationObserver(records => {
      for (const record of records) {
        for (const item of record.removedNodes) if (item.nodeType === 1 && item.parentNode !== root) release(item);
        record.addedNodes.forEach(watch);
      }
    });
    changes.observe(root, { childList: true });
    root.addEventListener('focusin', revealFocused);
    return () => {
      changes.disconnect();
      observer.disconnect();
      root.removeEventListener('focusin', revealFocused);
      Array.from(root.children).forEach(release);
    };
  }, [kind, reduced]);

  const Group = as;
  return <Group {...props} ref={group} data-motion-sequence={kind}>{children}</Group>;
}