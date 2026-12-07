import { useEffect, useMemo, useState } from 'react';
import { useDash } from '../store/useStore';
import { computeAlerts, applyNotifState, groupAlerts, notifPrefs } from '../utils/notificationRules';

/** Relógio de minuto: alertas por horário (lembretes, adiados) aparecem sem recarregar. */
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    const onVisible = () => { if (!document.hidden) setNow(new Date()); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, []);
  return now;
}

/** Alertas visíveis, agrupados, e os avisos enviados (coleção notificacoes). */
export function useNotifications() {
  const data = useDash(s => s.data);
  const configData = useDash(s => s.configData);
  const uptimeMonitors = useDash(s => s.uptimeMonitors);
  const notifState = useDash(s => s.notifState);
  const now = useMinuteClock();

  return useMemo(() => {
    const prefs = notifPrefs(configData);
    const alerts = applyNotifState(computeAlerts({ data, configData, uptimeMonitors, now }), notifState, now);
    const avisos = [...(data.notificacoes || [])].sort((a, b) => toMs(b.criadoEm) - toMs(a.criadoEm));
    const unreadAlerts = alerts.filter(a => !a.lida);
    const unreadAvisos = avisos.filter(n => !n.lida);
    return {
      prefs, alerts, avisos, groups: groupAlerts(alerts),
      unread: unreadAlerts.length + unreadAvisos.length,
      unreadUrgent: unreadAlerts.some(a => a.severity === 'danger'),
    };
  }, [data, configData, uptimeMonitors, notifState, now]);
}

function toMs(v) {
  if (!v) return 0;
  if (v.seconds) return v.seconds * 1000;
  if (typeof v.toMillis === 'function') return v.toMillis();
  return Date.parse(v) || 0;
}
