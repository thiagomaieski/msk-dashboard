import { useId, useLayoutEffect, useRef } from 'react';
import { Sector } from 'recharts';
import { useMotionPreference } from './motion';
import { whenVisible } from './whenVisible';

// Reveal the original Recharts sector along its arc, keeping its tooltip and hit area.
export default function ChartSector({ index, count, ...shape }) {
  const id = useId();
  const group = useRef(null);
  const stroke = useRef(null);
  const reduced = useMotionPreference();
  const { startAngle, endAngle, cx, cy, innerRadius = 0, outerRadius } = shape;
  const sweep = Math.min(360, Math.abs(endAngle - startAngle));

  useLayoutEffect(() => {
    if (reduced || !sweep || !stroke.current?.animate) return;
    const element = group.current;
    element.setAttribute('mask', 'url(#' + id + ')');
    let animation;
    const stop = whenVisible(element, () => {
      animation = stroke.current.animate(
        [{ strokeDashoffset: '360' }, { strokeDashoffset: String(360 - sweep) }],
        { id: 'plot-sector', duration: 650, delay: 140 + index * Math.min(70, 480 / Math.max(1, count - 1)),
          easing: 'cubic-bezier(.165,.84,.44,1)', fill: 'both' }
      );
      animation.onfinish = () => {
        element.removeAttribute('mask');
        animation.cancel();
      };
    });
    return () => { stop(); animation?.cancel(); element.removeAttribute('mask'); };
  }, [id, index, count, sweep, startAngle, reduced]);

  return <>
    <defs><mask id={id} maskUnits="userSpaceOnUse" x={cx - outerRadius - 2} y={cy - outerRadius - 2}
      width={2 * outerRadius + 4} height={2 * outerRadius + 4}>
      <circle ref={stroke} r={(innerRadius + outerRadius) / 2} fill="none" stroke="white"
        strokeWidth={outerRadius - innerRadius + 4} pathLength={360} strokeDasharray="360 360" strokeDashoffset={360}
        transform={`translate(${cx} ${cy}) rotate(${-startAngle}) scale(1 ${endAngle > startAngle ? -1 : 1})`} />
    </mask></defs>
    <g ref={group}><Sector {...shape} /></g>
  </>;
}