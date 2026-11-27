import MotionLayer from './MotionLayer';
import OverlayPresence from './OverlayPresence';

export default function MenuPortal({ position, ...props }) {
  return (
    <OverlayPresence identity={position} container={document.body}>
      <MotionLayer {...props} kind="menu" role="menu" style={position} />
    </OverlayPresence>
  );
}
