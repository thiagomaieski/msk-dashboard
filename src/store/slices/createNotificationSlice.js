// Notificações: alertas derivados (utils/notificationRules) + estado do usuário por alerta
// (lido / adiado / dispensado) num único documento, settings/notificacoes.
// A coleção `notificacoes` guarda só avisos enviados (broadcast do admin, testes).
import { getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from '../../firebase';
import { uDoc } from '../storeUtils';
import {
  computeAlerts, applyNotifState, pruneNotifState, notifPrefs, severityRank, describeWhen,
} from '../../utils/notificationRules';

const ANNOUNCED_KEY = 'notif-anunciados-v2';
const SUMMARY_DAY_KEY = 'notif-resumo-dia';
// Prefixos dos alertas que o sistema antigo gravava como documentos.
const LEGACY_PREFIXES = ['rem-', 'nf-hoje-', 'nf-amanha-', 'desp-fixa-venc-', 'das-reajuste-', 'proj-atrasado-', 'proj-prazo-hoje-', 'proj-prazo-prox-', 'rec-venc-', 'leads-weekly-'];

const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } };
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TOAST_TYPE = { danger: 'error', warning: 'warning', info: 'info' };
let saveTimer = null;

export const createNotificationSlice = (set, get) => ({
  notifState: {},
  notifStateLoaded: false,
  notifPanelSignal: 0,

  /** Alertas visíveis agora (já com lido/adiado/dispensado aplicados). */
  getAlerts: (now = new Date()) => {
    const { data, configData, uptimeMonitors, notifState } = get();
    return applyNotifState(computeAlerts({ data, configData, uptimeMonitors, now }), notifState, now);
  },

  openNotifPanel: () => set({ notifPanelSignal: Date.now() }),

  loadNotifState: async () => {
    try {
      const snap = await getDoc(uDoc('settings', 'notificacoes'));
      const itens = snap.exists() ? (snap.data().itens || {}) : {};
      set({ notifState: pruneNotifState(itens), notifStateLoaded: true });
    } catch {
      set({ notifStateLoaded: true });
    }
  },

  _patchNotifState: (keys, patchFor) => {
    const next = { ...get().notifState };
    for (const k of keys) next[k] = { ...(next[k] || {}), ...patchFor(k, next[k]) };
    set({ notifState: next });
    if (get().demoMode && !get().currentUser) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      setDoc(uDoc('settings', 'notificacoes'), { itens: pruneNotifState(get().notifState), atualizadoEm: serverTimestamp() })
        .catch(e => get().toast('Não foi possível salvar as notificações: ' + e.message, 'error'));
    }, 600);
  },

  /** Marca como lido no nível de urgência atual: se piorar (ex.: venceu), volta como não lido. */
  markNotifRead: (alerts) => {
    const list = (Array.isArray(alerts) ? alerts : [alerts]).filter(a => a && !a.lida);
    if (!list.length) return;
    const rank = Object.fromEntries(list.map(a => [a.key, severityRank(a.severity)]));
    const at = new Date().toISOString();
    get()._patchNotifState(list.map(a => a.key), k => ({ lida: at, lidaNivel: rank[k], adiadaAte: null }));
  },

  snoozeNotif: (alert) => {
    const amanha = new Date(); amanha.setDate(amanha.getDate() + 1); amanha.setHours(8, 0, 0, 0);
    get()._patchNotifState([alert.key], () => ({ adiadaAte: amanha.toISOString(), lida: null }));
    get().toast('Adiado para amanhã às 8h.', 'info', 5000, { label: 'Desfazer', onClick: () => get()._patchNotifState([alert.key], () => ({ adiadaAte: null })) });
  },

  dismissNotif: (alert) => {
    get()._patchNotifState([alert.key], () => ({ dispensada: new Date().toISOString() }));
    get().toast('Notificação dispensada.', 'info', 5000, { label: 'Desfazer', onClick: () => get()._patchNotifState([alert.key], () => ({ dispensada: null })) });
  },

  /** Abre o que o alerta pede: modal, página (com filtro) ou projeto. */
  runNotifAction: (alert) => {
    const a = alert?.action;
    if (!a) return;
    get().markNotifRead(alert);
    if (a.type === 'modal') get().openModal(a.modal, a.id, a.extra || null);
    else if (a.type === 'project') get().openProjectView(a.id);
    else if (a.type === 'page') {
      if (a.intent) get().setNavIntent(a.intent);
      get().goTo(a.page);
    }
  },

  /** Resolve direto do painel: concluir, marcar paga/recebida, NF emitida, lançar fixas. */
  runNotifQuick: async (alert) => {
    const q = alert?.quick;
    if (!q) return;
    const s = get();
    if (q.type === 'concluirLembrete') s.toggleLembrete(q.id, false);
    else if (q.type === 'pago') {
      s.setLancamentoPago(q.col, q.id, true);
      s.toast(q.col === 'negocio' && alert.categoria === 'recebimentos' ? 'Receita marcada como recebida.' : 'Despesa marcada como paga.', 'success', 5000,
        { label: 'Desfazer', onClick: () => get().setLancamentoPago(q.col, q.id, false) });
    } else if (q.type === 'nfEmitida') {
      await s.updateRecorrenciaCompetenciaNf(q.id, q.competencia, { nfEmitida: true });
      s.toast('NF marcada como emitida.', 'success', 5000,
        { label: 'Desfazer', onClick: () => get().updateRecorrenciaCompetenciaNf(q.id, q.competencia, { nfEmitida: false }) });
    } else if (q.type === 'nfReceita') {
      s.setReceitaNf(q.id, 'sim');
      s.toast('NF marcada como emitida.', 'success', 5000, { label: 'Desfazer', onClick: () => get().setReceitaNf(q.id, 'pendente') });
    } else if (q.type === 'lancarFixas') await s.lancarDespesasMensais(q.contexto);
  },

  /**
   * Roda a cada minuto (App). Anuncia sem spam:
   * - 1º acesso do dia: um resumo só ("2 atrasadas e 3 para hoje");
   * - depois: só o que é novo ou piorou (próximo → hoje → atrasado), agrupado num toast.
   * Com a aba em segundo plano e permissão dada, também vira notificação do sistema.
   */
  checkNotifications: () => {
    const { configData, notifStateLoaded, appReady } = get();
    const prefs = notifPrefs(configData);
    if (!prefs.enabled || !notifStateLoaded || !appReady) return;
    const now = new Date();
    const nowMs = now.getTime();
    const alerts = get().getAlerts(now);
    const due = alerts.filter(a => !a.anunciarEm || nowMs >= a.anunciarEm);
    const urgent = due.filter(a => !a.lida && severityRank(a.severity) >= 2);

    const announced = readJSON(ANNOUNCED_KEY) || {};
    const fresh = urgent.filter(a => (announced[a.key] || 0) < severityRank(a.severity));
    const nextAnnounced = {};
    for (const a of due) nextAnnounced[a.key] = Math.max(announced[a.key] || 0, severityRank(a.severity));
    writeJSON(ANNOUNCED_KEY, nextAnnounced);

    const today = localDay(now);
    const firstOfDay = localStorage.getItem(SUMMARY_DAY_KEY) !== today;
    if (firstOfDay) try { localStorage.setItem(SUMMARY_DAY_KEY, today); } catch { /* modo privado */ }

    let title = '', body = '', type = 'info', action = null, tag = 'msk-resumo';
    if (firstOfDay && urgent.length) {
      const atrasados = urgent.filter(a => a.dias < 0).length;
      const hoje = urgent.length - atrasados;
      title = 'Pendências de hoje';
      body = [atrasados && `${atrasados} atrasada${atrasados > 1 ? 's' : ''}`, hoje && `${hoje} para hoje`].filter(Boolean).join(' e ');
      type = atrasados ? 'error' : 'warning';
      action = { label: 'Ver', onClick: () => get().openNotifPanel() };
    } else if (fresh.length === 1) {
      const a = fresh[0];
      title = a.titulo; body = describeWhen(a); type = TOAST_TYPE[a.severity]; tag = a.key;
      action = a.action ? { label: a.actionLabel || 'Abrir', onClick: () => get().runNotifAction(a) } : null;
    } else if (fresh.length > 1) {
      title = `${fresh.length} novas pendências`;
      body = `${fresh[0].titulo} e mais ${fresh.length - 1}`;
      type = fresh.some(a => a.severity === 'danger') ? 'error' : 'warning';
      action = { label: 'Ver', onClick: () => get().openNotifPanel() };
    }
    if (!title) return;

    get().toast(body ? `${title} — ${body}` : title, type, 9000, action);
    if (prefs.browser && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
      try {
        const n = new Notification(title, { body, tag, icon: '/favicon-dashboard.png' });
        n.onclick = () => { window.focus(); action?.onClick?.(); n.close(); };
      } catch { /* navegador sem suporte a Notification() direto */ }
    }
  },

  /** Pede permissão ao navegador e liga as notificações do sistema. */
  enableBrowserNotifications: async () => {
    if (typeof Notification === 'undefined') { get().toast('Este navegador não suporta notificações.', 'error'); return 'unsupported'; }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm === 'granted') {
      await get().setConfigFlag('notifBrowser', true);
      try { new Notification('Notificações ativadas', { body: 'Você será avisado aqui quando algo vencer.', icon: '/favicon-dashboard.png' }); } catch { /* idem */ }
      get().toast('Notificações do navegador ativadas.');
    } else if (perm === 'denied') {
      get().toast('O navegador bloqueou as notificações. Libere nas permissões do site.', 'error', 6000);
    }
    return perm;
  },

  /** Uma vez por conta: apaga os alertas que o sistema antigo gravava (agora são calculados). */
  migrateLegacyNotifs: async () => {
    const { data, configData, currentUser } = get();
    if (!currentUser || configData.notifMigradoV2) return;
    const legacy = (data.notificacoes || []).filter(n => typeof n.reminderId === 'string' && LEGACY_PREFIXES.some(p => n.reminderId.startsWith(p)));
    await Promise.all(legacy.map(n => deleteDoc(uDoc('notificacoes', n.id)).catch(() => {})));
    if (legacy.length) {
      const ids = new Set(legacy.map(n => n.id));
      set(s => ({ realData: { ...s.realData, notificacoes: s.realData.notificacoes.filter(n => !ids.has(n.id)) } }));
      get()._refreshData();
    }
    await get().setConfigFlag('notifMigradoV2', true);
  },

  // ── Avisos enviados (coleção notificacoes) ────────────────────────────────
  markAsRead: async (id) => {
    set(s => ({ realData: { ...s.realData, notificacoes: s.realData.notificacoes.map(n => n.id === id ? { ...n, lida: true } : n) } }));
    get()._refreshData();
    updateDoc(uDoc('notificacoes', id), { lida: true }).catch(() => {});
  },

  deleteAviso: async (id) => {
    set(s => ({ realData: { ...s.realData, notificacoes: s.realData.notificacoes.filter(n => n.id !== id) } }));
    get()._refreshData();
    deleteDoc(uDoc('notificacoes', id)).catch(e => get().toast('Não foi possível remover: ' + e.message, 'error'));
  },

  /** "Marcar tudo como lido": alertas visíveis e avisos. */
  markAllAsRead: async () => {
    const alerts = get().getAlerts();
    get().markNotifRead(alerts);
    const unread = (get().data.notificacoes || []).filter(n => !n.lida);
    if (unread.length) {
      set(s => ({ realData: { ...s.realData, notificacoes: s.realData.notificacoes.map(n => ({ ...n, lida: true })) } }));
      get()._refreshData();
      for (const n of unread) updateDoc(uDoc('notificacoes', n.id), { lida: true }).catch(() => {});
    }
  },
});
