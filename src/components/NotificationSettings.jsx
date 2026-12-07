import { useState } from 'react';
import { useDash } from '../store/useStore';
import Icon from './ui/Icon';
import { notifPrefs, availableCategories, ANTECEDENCIA_OPCOES } from '../utils/notificationRules';
import { syncAlertsWithHostinger } from '../utils/syncAlerts';
import './NotificationCenter.css';

const browserPermission = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

/** Configurações → Sistema → Notificações. Cada opção salva na hora. */
export default function NotificationSettings() {
  const configData = useDash(s => s.configData);
  const currentUser = useDash(s => s.currentUser);
  const setConfigFlag = useDash(s => s.setConfigFlag);
  const enableBrowserNotifications = useDash(s => s.enableBrowserNotifications);
  const prefs = notifPrefs(configData);
  const categorias = availableCategories(configData.modules);
  const [perm, setPerm] = useState(browserPermission);
  const email = import.meta.env.VITE_ADMIN_EMAIL || currentUser?.email || '';

  const save = async (key, value) => {
    await setConfigFlag(key, value);
    syncAlertsWithHostinger(useDash.getState);
  };
  const toggleCategoria = (id) => save('notifCategorias', { ...prefs.categorias, [id]: !prefs.categorias[id] });
  const ativarNavegador = async () => setPerm(await enableBrowserNotifications());

  return (
    <div id="config-notificacoes" className="notif-settings">
      <div className="settings-row">
        <div className="settings-row-info">
          <div className="settings-row-title">Notificações</div>
          <div className="settings-row-desc">Vencimentos, prazos e lembretes no sino e em avisos rápidos. Somem sozinhas quando você resolve a pendência.</div>
        </div>
        <label className="switch-label">
          <input type="checkbox" aria-label="Ligar notificações" checked={prefs.enabled} onChange={e => save('notifEnabled', e.target.checked)} />
          <span className="switch-slider"></span>
        </label>
      </div>

      {prefs.enabled && (
        <div className="notif-settings-body">
          <div className="notif-settings-block">
            <div className="notif-settings-label">
              <strong>Avisar com antecedência</strong>
              <span>Contas, mensalidades e prazos entram no sino a partir de quantos dias antes.</span>
            </div>
            <div className="notif-segmented" role="radiogroup" aria-label="Antecedência">
              {ANTECEDENCIA_OPCOES.map(n => (
                <button key={n} type="button" role="radio" aria-checked={prefs.antecedencia === n} onClick={() => save('notifAntecedenciaDias', n)}>
                  {n === 1 ? '1 dia' : `${n} dias`}
                </button>
              ))}
            </div>
          </div>

          <div className="notif-settings-block">
            <div className="notif-settings-label">
              <strong>O que notificar</strong>
              <span>Só aparecem os módulos que estão ligados.</span>
            </div>
            <div className="notif-category-grid">
              {categorias.map(c => (
                <label key={c.id} className={`notif-category${prefs.categorias[c.id] ? ' is-on' : ''}`}>
                  <input type="checkbox" checked={prefs.categorias[c.id]} onChange={() => toggleCategoria(c.id)} />
                  <span className="notif-category-icon" aria-hidden="true"><Icon name={c.icon} size={15} /></span>
                  <span className="notif-category-text">
                    <strong>{c.label}</strong>
                    <span>{c.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="notif-settings-block is-inline">
            <div className="notif-settings-label">
              <strong>Notificações do navegador</strong>
              <span>
                {perm === 'unsupported' ? 'Este navegador não suporta notificações.'
                  : perm === 'denied' ? 'Bloqueadas pelo navegador. Libere em Permissões do site (cadeado ao lado do endereço).'
                  : 'Aparecem no sistema operacional quando o painel está aberto em segundo plano.'}
              </span>
            </div>
            {perm === 'granted' ? (
              <label className="switch-label">
                <input type="checkbox" aria-label="Notificações do navegador" checked={prefs.browser} onChange={e => save('notifBrowser', e.target.checked)} />
                <span className="switch-slider"></span>
              </label>
            ) : perm === 'default' ? (
              <button type="button" className="btn btn-sm btn-secondary" onClick={ativarNavegador}>Permitir</button>
            ) : null}
          </div>

          <div className="notif-settings-block is-inline">
            <div className="notif-settings-label">
              <strong>Resumo diário por e-mail</strong>
              <span>Atrasados, de hoje e dos próximos dias, toda manhã{email ? ` para ${email}` : ''}. Depende do agendamento do alerts-cron.php na hospedagem.</span>
            </div>
            <label className="switch-label">
              <input type="checkbox" aria-label="Resumo diário por e-mail" checked={prefs.email} onChange={e => save('notifEmail', e.target.checked)} />
              <span className="switch-slider"></span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
