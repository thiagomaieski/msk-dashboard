import { useLayoutEffect, useRef } from 'react';
import { whenVisible } from './whenVisible';
import { useMotionPreference } from './motion';

const integer = value => String(Math.round(value));

// Keep the exact formatted result in the DOM for layout, copying and assistive technology.
// Only the decorative face changes during the count.
export default function CountUp({ value, format, order = 0 }) {
  const face = useRef(null);
  const current = useRef(0);
  const reduced = useMotionPreference();
  const label = format ? format(value) : value;

  useLayoutEffect(() => {
    const node = face.current;
    const from = current.current;
    if (reduced || !Number.isFinite(value) || value === from) {
      current.current = value;
      return;
    }

    let frame;
    let start;
    // Urbanist uses proportional digits. Fit wider intermediate values to the final slot.
    const sizing = new ResizeObserver(() => {
      const scale = Math.min(1, node.parentElement.clientWidth / Math.max(1, node.offsetWidth));
      node.style.setProperty('--count-scale', String(scale));
    });
    const initial = Number.isFinite(from) ? from : 0;
    const paint = number => {
      const text = (format ?? integer)(Math.round(number * 100) / 100);
      if (node.dataset.countFace !== text) node.dataset.countFace = text;
    };
    function tick(time) {
      if (start === undefined) start = time + 150 + order * 60;
      const t = Math.max(0, Math.min(1, (time - start) / 1400));
      current.current = initial + (value - initial) * (1 - (1 - t) ** 4);
      if (t < 1) {
        paint(current.current);
        frame = requestAnimationFrame(tick);
      } else {
        current.current = value;
        sizing.disconnect();
        node.removeAttribute('data-count-face');
      }
    }

    paint(initial);
    const stop = whenVisible(node.parentElement, () => {
      sizing.observe(node);
      sizing.observe(node.parentElement);
      frame = requestAnimationFrame(tick);
    });
    return () => {
      stop();
      sizing.disconnect();
      node.style.removeProperty('--count-scale');
      cancelAnimationFrame(frame);
      node.removeAttribute('data-count-face');
    };
  }, [value, format, order, reduced]);

  return <span className="count-up"><span aria-hidden="true" ref={face} /><span>{label}</span></span>;
}