import { useLayoutEffect, useRef } from 'react';
import { Rectangle } from 'recharts';
import { useMotionPreference } from './motion';
import { whenVisible } from './whenVisible';

export default function ChartBar({ index, count, series = 0, horizontal = false, ...shape }) {
  const group = useRef(null);
  const reduced = useMotionPreference();
  const negative = Number(shape.value) < 0;
  useLayoutEffect(() => {
    const node = group.current;
    if (reduced || !node.animate) return;
    node.setAttribute('data-entry-pending', '');
    let animation;
    const stop = whenVisible(node, () => {
      node.removeAttribute('data-entry-pending');
      animation = node.animate([{ scale: horizontal ? '0 1' : '1 0' }, { scale: '1 1' }], {
        id: 'plot-bar', duration: 900, delay: 140 + series * 90 + index * Math.min(45, 480 / Math.max(1, count - 1)),
        easing: 'cubic-bezier(.165,.84,.44,1)', fill: 'backwards',
      });
    });
    return () => {
      stop();
      animation?.cancel();
      node.removeAttribute('data-entry-pending');
    };
  }, [reduced, index, count, series, horizontal]);

  const origin = horizontal ? (negative ? 'right' : 'left') : (negative ? 'top' : 'bottom');
  return <g className="plot-bar" ref={group} style={{ transformBox: 'fill-box', transformOrigin: origin }}>
    <Rectangle {...shape} />
  </g>;
}