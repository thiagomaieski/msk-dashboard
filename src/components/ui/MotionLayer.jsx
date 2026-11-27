import { motion as Motion, useIsPresent } from 'framer-motion';
import { layerMotion, useMotionPreference } from './motion';

// The outgoing surface remains visible while keyboard and pointer input pass to the active UI.
export default function MotionLayer({ kind = 'panel', ...props }) {
  const present = useIsPresent();
  const reduced = useMotionPreference();
  return <Motion.div {...props} {...layerMotion(kind, reduced)} inert={present ? undefined : true} aria-hidden={present ? props['aria-hidden'] : true}
    style={present ? props.style : { ...props.style, pointerEvents: 'none' }} />;
}
