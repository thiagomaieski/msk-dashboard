import CountUp from './CountUp';
import Icon from './Icon';

export default function HeaderMetric({ icon, label, value, format, order, title, tone, description }) {
  return (
    <div className="header-metric" title={title}>
      <span className="header-metric-icon" style={{ color: tone }}>
        <Icon name={icon} size={18} />
      </span>
      <div>
        <strong><CountUp value={value} format={format} order={order} /></strong>
        <span className="header-metric-label">{label}</span>
        {description && <small>{description}</small>}
      </div>
    </div>
  );
}
