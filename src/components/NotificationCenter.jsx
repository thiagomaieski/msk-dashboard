import { useEffect, useRef, useState } from 'react';
import { useIsPresent } from 'framer-motion';
import MotionLayer from './ui/MotionLayer';
import Icon from './ui/Icon';
import { useDash } from '../store/useStore';
import { useNotifications } from '../hooks/useNotifications';
import { NOTIF_CATEGORY, describeWhen } from '../utils/notificationRules';
import './NotificationCenter.css';

const BANNER_KEY = 'notif-banner-navegador-fechado';

function timeAgo(v) {
  const ms = v?.seconds ? v.seconds * 1000 : typeof v?.toMillis === 'function' ? v.toMillis() : Date.parse(v);
  if (!ms) return '';
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return 'Agora';
  if (min < 60) return `Há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'Ontem' : `Há ${d} dias`;
}

function AlertRow({ alert, onDone }) {
  const runNotifAction = useDash(s => s.runNotifAction);
  const runNotifQuick = useDash(s => s.runNotifQuick);
  const snoozeNotif = useDash(s => s.snoozeNotif);
  const dismissNotif = useDash(s => s.dismissNotif);
  const cat = NOTIF_CATEGORY[alert.categoria];
  const open = () => { runNotifAction(alert); onDone(); };

  return (
    <article className={`notif-row sev-${alert.severity}${alert.lida ? '' : ' is-unread'}`}>
      <button type="button" className="notif-row-main" onClick={open} aria-label={`${alert.titulo}. ${describeWhen(alert)}. ${alert.actionLabel || 'Abrir'}`}>
        <span className="notif-row-icon" aria-hidden="true"><Icon name={cat?.icon || 'bell'} size={15} /></span>
        <span className="notif-row-body">
          <span className="notif-row-title">{alert.titulo}</span>
          {alert.detalhe && <span className="notif-row-detail">{alert.detalhe}</span>}
          <span className="notif-row-when">{cat?.label} · {describeWhen(alert)}</span>
        </span>
      </button>
      <div className="notif-row-actions">
        {alert.quick && (
          <button type="button" className="notif-chip is-primary" onClick={() => runNotifQuick(alert)}>
            <Icon name="check" size={13} />{alert.quick.label}
          </button>
        )}
        {alert.action && <button type="button" className="notif-chip" onClick={open}>{alert.actionLabel || 'Abrir'}</button>}
        <span className="notif-row-spacer" />
        <button type="button" className="notif-icon-btn is-sm" title="Adiar para amanhã" aria-label={`Adiar "${alert.titulo}" para amanhã`} onClick={() => snoozeNotif(alert)}>
          <Icon name="clock" size={14} />
        </button>
        <button type="button" className="notif-icon-btn is-sm" title="Dispensar" aria-label={`Dispensar "${alert.titulo}"`} onClick={() => dismissNotif(alert)}>
          <Icon name="x" size={14} />
        </button>
      </div>
    </article>
  );
}

function AvisoRow({ aviso }) {
  const markAsRead = useDash(s => s.markAsRead);
  const deleteAviso = useDash(s => s.deleteAviso);
  return (
    <article className={`notif-row sev-info${aviso.lida ? '' : ' is-unread'}`}>
      <button type="button" className="notif-row-main" onClick={() => !aviso.lida && markAsRead(aviso.id)}>
        <span className="notif-row-icon" aria-hidden="true"><Icon name="info" size={15} /></span>
        <span className="notif-row-body">
          <span className="notif-row-title">{aviso.title || 'Aviso'}</span>
          {aviso.message && <span className="notif-row-detail is-full">{aviso.message}</span>}
          <span className="notif-row-when">{timeAgo(aviso.criadoEm)}</span>
        </span>
      </button>
      <div className="notif-row-actions">
        <span className="notif-row-spacer" />
        <button type="button" className="notif-icon-btn is-sm" title="Remover" aria-label={`Remover aviso "${aviso.title || ''}"`} onClick={() => deleteAviso(aviso.id)}>
          <Icon name="trash" size={14} />
        </button>
      </div>
    </article>
  );
}

export default function NotificationCenter({ onClose, toggleRef }) {
  const { prefs, alerts, avisos, groups, unread } = useNotifications();
  const markAllAsRead = useDash(s => s.markAllAsRead);
  const goTo = useDash(s => s.goTo);
  const setConfigTab = useDash(s => s.setConfigTab);
  const setConfigFlag = useDash(s => s.setConfigFlag);
  const enableBrowserNotifications = useDash(s => s.enableBrowserNotifications);
  const present = useIsPresent();
  const panelRef = useRef(null);
  const [filter, setFilter] = useState('todas');
  const [bannerClosed, setBannerClosed] = useState(() => localStorage.getItem(BANNER_KEY) === '1');

  useEffect(() => {
    if (!present) return;
    const onDown = (e) => {
      if (panelRef.current?.contains(e.target) || toggleRef?.current?.contains(e.target)) return;
      onClose();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [onClose, toggleRef, present]);

  const openSettings = () => {
    onClose();
    goTo('configuracoes');
    setConfigTab('cfg-sistema');
    setTimeout(() => document.getElementById('config-notificacoes')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
  };

  const showBanner = prefs.enabled && !prefs.browser && !bannerClosed
    && typeof Notification !== 'undefined' && Notification.permission === 'default';
  const closeBanner = () => { localStorage.setItem(BANNER_KEY, '1'); setBannerClosed(true); };

  const pick = (list) => (filter === 'todas' ? list : list.filter(a => !a.lida));
  const sections = [
    ['atrasados', 'Atrasados', pick(groups.atrasados)],
    ['hoje', 'Hoje', pick(groups.hoje)],
    ['proximos', prefs.antecedencia === 1 ? 'Amanhã' : `Próximos ${prefs.antecedencia} dias`, pick(groups.proximos)],
  ].filter(([, , list]) => list.length);
  const avisosVisiveis = pick(avisos);
  const total = alerts.length + avisos.length;
  const atrasados = groups.atrasados.length;
  const resumo = !prefs.enabled ? 'Desligadas'
    : !alerts.length ? 'Tudo em dia'
    : [atrasados && `${atrasados} atrasado${atrasados > 1 ? 's' : ''}`, groups.hoje.length && `${groups.hoje.length} para hoje`, groups.proximos.length && `${groups.proximos.length} em breve`].filter(Boolean).join(' · ');

  return (
    <MotionLayer kind="menu" className="notif-dropdown notif-panel" ref={panelRef} role="dialog" aria-label="Notificações">
      <header className="notif-head">
        <div>
          <h3>Notificações</h3>
          <p className="notif-sub">{resumo}</p>
        </div>
        <div className="notif-head-actions">
          <button type="button" className="notif-icon-btn" title="Marcar tudo como lido" aria-label="Marcar tudo como lido" onClick={markAllAsRead} disabled={!unread}>
            <Icon name="check-circle" size={16} />
          </button>
          <button type="button" className="notif-icon-btn" title="Configurar notificações" aria-label="Configurar notificações" onClick={openSettings}>
            <Icon name="settings" size={16} />
          </button>
          <button type="button" className="notif-icon-btn" aria-label="Fechar notificações" onClick={onClose}>
            <Icon name="x" size={16} />
          </button>
        </div>
      </header>

      {total > 0 && (
        <div className="notif-tabs" role="tablist" aria-label="Filtro">
          <button type="button" role="tab" aria-selected={filter === 'todas'} onClick={() => setFilter('todas')}>Todas <span>{total}</span></button>
          <button type="button" role="tab" aria-selected={filter === 'naoLidas'} onClick={() => setFilter('naoLidas')}>Não lidas <span>{unread}</span></button>
        </div>
      )}

      {showBanner && (
        <div className="notif-banner">
          <Icon name="bell" size={15} />
          <span>Receba os avisos mesmo com o sistema em segundo plano.</span>
          <button type="button" className="notif-chip is-primary" onClick={() => enableBrowserNotifications()}>Ativar</button>
          <button type="button" className="notif-icon-btn is-sm" aria-label="Agora não" title="Agora não" onClick={closeBanner}><Icon name="x" size={13} /></button>
        </div>
      )}

      <div className="notif-scroll">
        {!prefs.enabled ? (
          <div className="notif-empty-state">
            <span className="notif-empty-icon"><Icon name="bell" size={22} /></span>
            <strong>Notificações desligadas</strong>
            <p>Você não recebe avisos de vencimentos, prazos e lembretes.</p>
            <button type="button" className="notif-chip is-primary" onClick={() => setConfigFlag('notifEnabled', true)}>Ligar notificações</button>
          </div>
        ) : !sections.length && !avisosVisiveis.length ? (
          <div className="notif-empty-state">
            <span className="notif-empty-icon is-ok"><Icon name="check" size={22} /></span>
            <strong>{filter === 'naoLidas' && total ? 'Nada novo' : 'Tudo em dia'}</strong>
            <p>{filter === 'naoLidas' && total
              ? 'Você já viu todas as notificações.'
              : `Nada atrasado nem vencendo ${prefs.antecedencia === 1 ? 'até amanhã' : `nos próximos ${prefs.antecedencia} dias`}.`}</p>
          </div>
        ) : (
          <>
            {sections.map(([id, label, list]) => (
              <section key={id} className={`notif-section is-${id}`} aria-label={label}>
                <h4>{label} <span>{list.length}</span></h4>
                {list.map(a => <AlertRow key={a.key} alert={a} onDone={onClose} />)}
              </section>
            ))}
            {avisosVisiveis.length > 0 && (
              <section className="notif-section" aria-label="Avisos">
                <h4>Avisos <span>{avisosVisiveis.length}</span></h4>
                {avisosVisiveis.map(n => <AvisoRow key={n.id} aviso={n} />)}
              </section>
            )}
          </>
        )}
      </div>
    </MotionLayer>
  );
}
