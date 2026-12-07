// Resumo diário por e-mail: a hospedagem (alerts-cron.php) só agrupa por data o que o app manda.
// As regras são as mesmas da central de notificações (notificationRules), então o e-mail e o sino
// sempre concordam. Envia com debounce e só quando o conteúdo mudou.
import { buildEmailDigest, notifPrefs } from './notificationRules';

const DEBOUNCE_MS = 5000;
const LAST_KEY = 'notif-email-ultimo-envio';
let timer = null;

export function syncAlertsWithHostinger(getFn) {
  clearTimeout(timer);
  timer = setTimeout(() => send(getFn).catch(e => console.warn('Falha ao sincronizar o resumo por e-mail:', e)), DEBOUNCE_MS);
}

async function send(getFn) {
  const { data, configData, currentUser, demoMode, notifState } = getFn();
  if (!currentUser || demoMode) return;
  const prefs = notifPrefs(configData);
  const payload = {
    userId: currentUser.uid,
    email: import.meta.env.VITE_ADMIN_EMAIL || currentUser.email,
    emailEnabled: prefs.enabled && prefs.email,
    antecedencia: prefs.antecedencia,
    itens: prefs.enabled && prefs.email ? buildEmailDigest({ data, configData, state: notifState }) : [],
  };
  const body = JSON.stringify(payload);
  const fingerprint = `${currentUser.uid}:${body.length}:${hash(body)}`;
  if (localStorage.getItem(LAST_KEY) === fingerprint) return;

  const token = await currentUser.getIdToken();
  const res = await fetch(`${import.meta.env.VITE_STORAGE_API_DOMAIN || ''}/sync-alerts.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Storage-API-Key': import.meta.env.VITE_STORAGE_API_KEY,
    },
    body: JSON.stringify({ ...payload, geradoEm: new Date().toISOString() }),
  });
  if (res.ok) localStorage.setItem(LAST_KEY, fingerprint);
}

function hash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
