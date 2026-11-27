import { useSyncExternalStore } from 'react';

const media = typeof window === 'undefined' ? null : window.matchMedia('(prefers-reduced-motion: reduce)');
const subscribe = listener => {
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
};

export const useMotionPreference = () => useSyncExternalStore(subscribe, () => media.matches, () => false);
export const easeOut = [0.16, 1, 0.3, 1];
export const chartMotion = (order = 0) => ({
  animationDuration: 900, animationBegin: 140 + order * 90, animationEasing: 'ease-out', isAnimationActive: 'auto',
});

export const sectionEntry = {
  hidden: { opacity: 0, y: 34, scale: .985 },
  visible: (index = 0) => ({
    opacity: 1, y: 0, scale: 1,
    transition: { duration: .9, delay: .14 + index * .07, ease: t => 1 - (1 - t) ** 4 },
  }),
};

const settle = [0.34, 1.56, 0.64, 1];
const layers = {
  panel: { from: { y: 18, scale: .97 }, rest: { y: 0, scale: 1 }, to: { y: 12, scale: .98 }, enter: .45, leave: .22 },
  search: { from: { y: -14, scale: .97 }, rest: { y: 0, scale: 1 }, to: { y: -8 }, enter: .38, leave: .16 },
  side: { from: { x: 60 }, rest: { x: 0 }, to: { x: 40 }, enter: .45, leave: .22 },
  menu: { from: { y: -4, scale: .94 }, rest: { y: 0, scale: 1 }, to: { y: -3, scale: .97 }, enter: .32, leave: .12 },
  scrim: { enter: .18, leave: .16 },
};

export function layerMotion(kind, reduced) {
  const layer = layers[kind];
  return {
    initial: reduced ? false : { opacity: 0, ...layer.from },
    animate: { opacity: 1, ...layer.rest },
    transition: { duration: reduced ? 0 : layer.enter, ease: kind === 'scrim' ? easeOut : settle },
    exit: {
      opacity: 0, ...layer.to,
      transition: { duration: reduced ? 0 : layer.leave, ease: 'easeIn' },
    },
  };
}
