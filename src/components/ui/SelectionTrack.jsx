import { useLayoutEffect, useRef } from 'react';

export default function SelectionTrack({ as = 'div', value, reveal = false, className, children, ...props }) {
  const trackRef = useRef(null);
  const inkRef = useRef(null);
  const last = useRef(null);

  useLayoutEffect(() => {
    const strip = trackRef.current;
    const ink = inkRef.current;
    const controls = Array.from(strip.children).filter(el => el !== ink);

    function measure(animate) {
      const active = controls.find(el => el.hasAttribute('aria-current') || el.getAttribute('aria-pressed') === 'true');
      strip.toggleAttribute('data-indicator', Boolean(active?.offsetWidth));
      if (!active?.offsetWidth) { last.current = null; return; }

      const boxes = controls.map(el => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }));
      const box = boxes[controls.indexOf(active)];
      // Measure the scrollable content independently of the absolutely positioned ink.
      const padding = parseFloat(getComputedStyle(strip).paddingRight);
      const width = Math.max(strip.clientWidth, ...boxes.map(b => b.x + b.w + padding));
      const previous = last.current;
      if (!previous || previous.width !== width || previous.x !== box.x || previous.w !== box.w ||
          previous.y !== box.y || previous.h !== box.h) {
        const currentLeft = parseFloat(getComputedStyle(ink).getPropertyValue('--ink-left'));
        strip.dataset.travel = animate && previous ? (box.x >= currentLeft ? 'right' : 'left') : 'snap';
        strip.style.setProperty('--ink-width', width + 'px');
        ink.style.setProperty('--ink-top', box.y + 'px');
        ink.style.setProperty('--ink-bottom', (strip.clientHeight - box.y - box.h) + 'px');
        strip.style.setProperty('--ink-left', box.x + 'px');
        strip.style.setProperty('--ink-right', (width - box.x - box.w) + 'px');
        last.current = { ...box, width };
      }
      if (reveal) controls.forEach((link, i) => {
        const textStart = boxes[i].x + parseFloat(getComputedStyle(link).paddingLeft);
        link.style.setProperty('--label-start', textStart + 'px');
      });
      if (reveal && (animate || previous?.width !== width) && (box.x < strip.scrollLeft || box.x + box.w > strip.scrollLeft + strip.clientWidth)) {
        const smooth = previous && animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        strip.scrollTo({ left: box.x - 24, behavior: smooth ? 'smooth' : 'instant' });
      }
    }
    measure(true);
    const observer = new ResizeObserver(() => measure(false));
    observer.observe(strip);
    controls.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [value, reveal]);

  const Track = as;
  return <Track {...props} ref={trackRef} className={'selection-track ' + className}>
    {children}
    <span aria-hidden="true" className="selection-ink" ref={inkRef} />
  </Track>;
}