// Central de notificações: alertas DERIVADOS dos dados, nunca gravados como documentos.
// Um alerta existe enquanto a pendência existe — pagou, emitiu, entregou ou concluiu, ele some sozinho.
// O que se guarda é só o estado do usuário sobre cada alerta (lido, adiado, dispensado), por chave.
import {
  localISO, diffDaysLocal, isLancamentoPago, isRecorrenciaAtiva, getRecorrenciaVencimento,
  isRecorrenciaDueInCompetencia, findRecorrenciaPagamentos, recorrenciaValorNaCompetencia,
  monthKeyOf, shiftMonthKey, dateInMonth,
} from './financeUtils.js';
import { isFollowUpDue } from './crmAnalyticsUtils.js';
import { isModuleOn } from '../config/modules.js';

export const NOTIF_CATEGORIES = [
  { id: 'lembretes', label: 'Lembretes', icon: 'bell', desc: 'Tarefas do calendário, no aviso que você definiu em cada uma.' },
  { id: 'recebimentos', label: 'Recebimentos e NF', icon: 'repeat', desc: 'Mensalidades, receitas a receber e notas fiscais pendentes.' },
  { id: 'contas', label: 'Contas a pagar', icon: 'dollar-sign', desc: 'Despesas pendentes, DAS e despesas fixas ainda não lançadas.' },
  { id: 'projetos', label: 'Prazos de projetos', icon: 'folder', desc: 'Entregas atrasadas, de hoje e dos próximos dias.', module: 'projetos' },
  { id: 'leads', label: 'Retornos de leads', icon: 'users', desc: 'Leads com retorno agendado para hoje ou atrasado.', module: 'leads' },
  { id: 'uptime', label: 'Sites fora do ar', icon: 'activity', desc: 'Sites monitorados que pararam de responder.', module: 'uptime' },
];
export const NOTIF_CATEGORY = Object.fromEntries(NOTIF_CATEGORIES.map(c => [c.id, c]));

export const ANTECEDENCIA_OPCOES = [1, 2, 3, 5, 7];
const SEVERITY_RANK = { info: 1, warning: 2, danger: 3 };
export const severityRank = (s) => SEVERITY_RANK[s] || 0;

/** Preferências com os padrões aplicados (tudo ligado, 3 dias de antecedência). */
export function notifPrefs(configData) {
  const c = configData || {};
  const n = parseInt(c.notifAntecedenciaDias, 10);
  return {
    enabled: c.notifEnabled !== false,
    antecedencia: Number.isFinite(n) ? Math.min(30, Math.max(0, n)) : 3,
    categorias: Object.fromEntries(NOTIF_CATEGORIES.map(k => [k.id, c.notifCategorias?.[k.id] !== false])),
    browser: !!c.notifBrowser,
    email: c.notifEmail !== false,
  };
}

/** Categorias que fazem sentido com os módulos ligados. */
export function availableCategories(modules) {
  return NOTIF_CATEGORIES.filter(c => isModuleOn(modules, c.module) && (
    c.id !== 'recebimentos' || isModuleOn(modules, 'recorrencia') || isModuleOn(modules, 'negocio')) && (
    c.id !== 'contas' || isModuleOn(modules, 'negocio') || isModuleOn(modules, 'pessoal')));
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtBRL = (v) => brl.format(Number(v) || 0);
const isoToDate = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
const validISO = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v);
const fmtMes = (key) => `${key.slice(5, 7)}/${key.slice(2, 4)}`;
const severityFor = (dias) => (dias < 0 ? 'danger' : dias === 0 ? 'warning' : 'info');
const PROJETO_INATIVO = ['Concluído', 'Cancelado', 'Aguardando Aprovação'];
const AVISO_MS = { m: 60000, h: 3600000, d: 86400000 };

/**
 * Lista de alertas ativos agora.
 * horizonDays: até quantos dias à frente olhar (o app usa a antecedência; o resumo por e-mail olha mais longe).
 * Cada alerta: { key, categoria, severity, titulo, detalhe, data, hora?, dias, action, actionLabel, quick? }
 */
export function computeAlerts({ data = {}, configData = {}, uptimeMonitors = [], now = new Date(), horizonDays } = {}) {
  const prefs = notifPrefs(configData);
  if (!prefs.enabled) return [];
  const modules = configData.modules;
  const horizon = horizonDays ?? prefs.antecedencia;
  const today = localISO(now);
  const on = (cat) => prefs.categorias[cat] && availableCategories(modules).some(c => c.id === cat);
  const alerts = [];
  const push = (a) => alerts.push({ ...a, severity: a.severity || severityFor(a.dias) });

  // ── Lembretes ─────────────────────────────────────────────────────────────
  if (on('lembretes')) {
    for (const r of data.lembretes || []) {
      if (r.concluido || !validISO(r.prazo)) continue;
      const due = isoToDate(r.prazo);
      const dias = diffDaysLocal(due, now);
      if (dias < -90) continue;
      // Aviso configurado no lembrete (padrão 24h) conta a partir do horário, ou do início do dia.
      const quando = new Date(`${r.prazo.slice(0, 10)}T${r.horario || '09:00'}:00`);
      const avisoMs = (parseInt(r.avisoValor, 10) || 24) * (AVISO_MS[r.avisoUnidade] || AVISO_MS.h);
      const anunciarEm = quando.getTime() - avisoMs;
      // Na lista: hoje, atrasados ou dentro do aviso. O toast/push só dispara no aviso (anunciarEm).
      const ativo = dias <= 0 || now.getTime() >= anunciarEm || (horizonDays != null && dias <= horizon);
      if (!ativo) continue;
      push({
        key: `lembrete:${r.id}:${r.prazo.slice(0, 10)}${r.horario ? 'T' + r.horario : ''}`,
        categoria: 'lembretes', dias, data: r.prazo.slice(0, 10), hora: r.horario || '', anunciarEm,
        severity: dias < 0 ? 'danger' : (dias === 0 || r.prioridade === 'Alta') ? 'warning' : 'info',
        titulo: r.titulo || 'Lembrete',
        detalhe: r.prioridade === 'Alta' ? 'Prioridade alta' : (r.descricao || r.observacoes || '').slice(0, 90),
        action: { type: 'modal', modal: 'lembrete', id: r.id }, actionLabel: 'Abrir',
        quick: { type: 'concluirLembrete', id: r.id, label: 'Concluir' },
      });
    }
  }

  // ── Recebimentos: mensalidades, NF da competência, receitas a receber, NF avulsa ──
  if (on('recebimentos')) {
    const negocio = data.negocio || [];
    if (isModuleOn(modules, 'recorrencia')) {
      const compAtual = monthKeyOf(now);
      for (const r of data.recorrencia || []) {
        if (!isRecorrenciaAtiva(r)) continue;
        const venc = getRecorrenciaVencimento(r, negocio, now);
        if (venc) {
          const dias = diffDaysLocal(venc, now);
          if (dias <= horizon) {
            const comp = monthKeyOf(venc);
            const nfPendente = !r.competencias?.[comp]?.nfEmitida;
            push({
              key: `rec:${r.id}:${comp}`, categoria: 'recebimentos', dias, data: localISO(venc),
              titulo: `Mensalidade de ${r.cliente || 'cliente'}`,
              detalhe: [r.plano || 'Contrato', fmtBRL(recorrenciaValorNaCompetencia(r, comp)),
                comp !== compAtual && `competência ${fmtMes(comp)}`, nfPendente && 'NF pendente'].filter(Boolean).join(' · '),
              action: { type: 'modal', modal: 'pagarRecorrencia', id: r.id, extra: { competencia: comp } }, actionLabel: 'Registrar pagamento',
            });
          }
        }
        // NF: competência atual e a anterior (se recebida e esquecida).
        for (const comp of [shiftMonthKey(compAtual, -1), compAtual]) {
          if (!isRecorrenciaDueInCompetencia(r, comp)) continue;
          const pagamentos = findRecorrenciaPagamentos(r, comp, negocio);
          const emitida = !!r.competencias?.[comp]?.nfEmitida || pagamentos.some(n => n.nf === 'sim');
          if (emitida) continue;
          // Sem pagamento, a NF já aparece dentro do alerta da mensalidade; só vira alerta próprio
          // quando a competência está fechando (últimos 3 dias do mês) ou depois de receber.
          const fimComp = dateInMonth(comp, 31);
          const fimMes = diffDaysLocal(fimComp, now);
          if (!pagamentos.length && (comp < compAtual || fimMes > 2)) continue;
          // A data que importa para a NF é o fechamento da competência: aberta = para hoje; fechada = atrasada.
          push({
            key: `nf:${r.id}:${comp}`, categoria: 'recebimentos', data: localISO(fimComp),
            dias: Math.min(fimMes, 0),
            severity: fimMes <= 2 ? 'danger' : 'warning',
            titulo: `Emitir NF de ${r.cliente || 'cliente'} (${fmtMes(comp)})`,
            detalhe: [pagamentos.length ? 'Pagamento recebido, falta a nota fiscal' : `${r.plano || 'Contrato'} · ${fmtBRL(recorrenciaValorNaCompetencia(r, comp))}`,
              fimMes >= 0 && (fimMes === 0 ? 'competência fecha hoje' : `competência fecha em ${fimMes} dia${fimMes > 1 ? 's' : ''}`)].filter(Boolean).join(' · '),
            action: { type: 'page', page: 'recorrencia' }, actionLabel: 'Ver recorrência',
            quick: { type: 'nfEmitida', id: r.id, competencia: comp, label: 'Marcar emitida' },
          });
        }
      }
    }
    if (isModuleOn(modules, 'negocio')) {
      for (const n of negocio) {
        if (n.tipo !== 'Receita' || n.recorrenciaId || !validISO(n.data)) continue;
        const dias = diffDaysLocal(isoToDate(n.data), now);
        if (dias < -90) continue;
        const recebida = isLancamentoPago(n, today);
        if (!recebida && dias <= horizon) {
          push({
            key: `receber:${n.id}:${n.data.slice(0, 10)}`, categoria: 'recebimentos', dias, data: n.data.slice(0, 10),
            titulo: `A receber: ${n.descricao || 'Receita'}`,
            detalhe: [n.entidade, fmtBRL(n.valor)].filter(Boolean).join(' · '),
            action: { type: 'modal', modal: 'negocioReceita', id: n.id }, actionLabel: 'Abrir',
            quick: { type: 'pago', col: 'negocio', id: n.id, label: 'Marcar recebida' },
          });
        } else if (recebida && n.nf === 'pendente' && dias <= 0 && dias >= -45) {
          push({
            key: `nfavulsa:${n.id}`, categoria: 'recebimentos', dias, data: n.data.slice(0, 10), severity: 'warning',
            titulo: `Emitir NF: ${n.descricao || 'Receita'}`,
            detalhe: [n.entidade, fmtBRL(n.valor)].filter(Boolean).join(' · '),
            action: { type: 'modal', modal: 'negocioReceita', id: n.id }, actionLabel: 'Abrir',
            quick: { type: 'nfReceita', id: n.id, label: 'Marcar emitida' },
          });
        }
      }
    }
  }

  // ── Contas a pagar ────────────────────────────────────────────────────────
  if (on('contas')) {
    for (const col of ['negocio', 'pessoal']) {
      if (!isModuleOn(modules, col)) continue;
      for (const d of data[col] || []) {
        if (d.tipo !== 'Despesa' || d.cartao || d.investimento || !validISO(d.data) || isLancamentoPago(d, today)) continue;
        const dias = diffDaysLocal(isoToDate(d.data), now);
        if (dias > horizon || dias < -90) continue;
        push({
          key: `conta:${col}:${d.id}:${d.data.slice(0, 10)}`, categoria: 'contas', dias, data: d.data.slice(0, 10),
          titulo: d.descricao || 'Despesa',
          detalhe: `${fmtBRL(d.valor)} · ${col === 'negocio' ? 'Negócio' : 'Pessoal'}${d.categoria ? ` · ${d.categoria}` : ''}`,
          action: { type: 'modal', modal: col === 'negocio' ? 'negocioDespesa' : 'pessoalDespesa', id: d.id }, actionLabel: 'Abrir',
          quick: { type: 'pago', col, id: d.id, label: 'Marcar paga' },
        });
      }
    }
    const fixas = (data.despesasFixas || []).filter(d => d.ativo !== false && !d.isMock);
    // Despesas fixas pessoais sem lançamento no mês (só quando o lançamento automático está desligado).
    if (isModuleOn(modules, 'pessoal') && !configData.lancarDespesasAuto) {
      const mes = monthKeyOf(now);
      const faltando = fixas.filter(d => d.contexto !== 'negocio').filter(d => {
        const dia = dateInMonth(mes, d.dia || 1);
        if (diffDaysLocal(dia, now) > horizon) return false;
        return !(data.pessoal || []).some(p => p.tipo === 'Despesa' && (
          (p.despesaFixaId === d.id && p.referenciaMes === mes) ||
          ((p.descricao || '') === (d.descricao || '') && String(p.data || '').startsWith(mes))));
      });
      if (faltando.length) {
        const total = faltando.reduce((s, d) => s + (Number(d.valor) || 0), 0);
        push({
          key: `fixas:pessoal:${mes}:${faltando.map(d => d.id).sort().join(',')}`, categoria: 'contas', dias: 0, data: today, severity: 'info',
          titulo: faltando.length === 1 ? `Lançar despesa fixa: ${faltando[0].descricao}` : `${faltando.length} despesas fixas para lançar`,
          detalhe: `${fmtBRL(total)} · ${faltando.slice(0, 3).map(d => d.descricao).join(', ')}${faltando.length > 3 ? '…' : ''}`,
          action: { type: 'page', page: 'financas-pessoais' }, actionLabel: 'Ver despesas fixas',
          quick: { type: 'lancarFixas', contexto: 'pessoal', label: 'Lançar agora' },
        });
      }
    }
    // Janeiro: o DAS muda com o salário mínimo.
    if (isModuleOn(modules, 'negocio') && now.getMonth() === 0) {
      const ano = String(now.getFullYear());
      for (const d of fixas) {
        if (d.contexto !== 'negocio' || !(d.descricao || '').toUpperCase().includes('DAS') || String(d.valorReajustaEm || '') === ano) continue;
        push({
          key: `das:${d.id}:${ano}`, categoria: 'contas', dias: 0, data: today, severity: 'info',
          titulo: `Atualizar o valor do DAS de ${ano}`,
          detalhe: 'O salário mínimo mudou em janeiro: confira o valor da guia.',
          action: { type: 'modal', modal: 'despesaFixa', id: d.id }, actionLabel: 'Atualizar',
        });
      }
    }
  }

  // ── Projetos ──────────────────────────────────────────────────────────────
  if (on('projetos')) {
    for (const p of data.projetos || []) {
      if (PROJETO_INATIVO.includes(p.status) || !validISO(p.prazo)) continue;
      const dias = diffDaysLocal(isoToDate(p.prazo), now);
      if (dias > horizon) continue;
      push({
        key: `proj:${p.id}:${p.prazo.slice(0, 10)}`, categoria: 'projetos', dias, data: p.prazo.slice(0, 10),
        titulo: p.descricao || p.cliente || 'Projeto',
        detalhe: [p.cliente && p.cliente !== p.descricao ? p.cliente : '', p.status].filter(Boolean).join(' · '),
        action: { type: 'project', id: p.id }, actionLabel: 'Abrir projeto',
      });
    }
  }

  // ── Leads: um alerta só, com todos os retornos do dia ───────────────────
  if (on('leads')) {
    const due = (data.leads || []).filter(l => isFollowUpDue(l, today));
    if (due.length) {
      const atrasados = due.filter(l => l.proximoContato < today).length;
      push({
        key: `leads:${today}`, categoria: 'leads', dias: 0, data: today, severity: atrasados ? 'warning' : 'info',
        titulo: due.length === 1 ? `Retorno de lead: ${due[0].nome || 'lead'}` : `${due.length} retornos de leads para fazer`,
        detalhe: atrasados ? `${atrasados} atrasado(s)` : 'Agendados para hoje',
        action: { type: 'page', page: 'leads', intent: { page: 'leads', filters: { quickFilter: 'retornos' } } }, actionLabel: 'Ver retornos',
      });
    }
  }

  // ── Uptime (renova a cada dia enquanto o site continuar fora) ────────────
  if (on('uptime')) {
    for (const m of uptimeMonitors || []) {
      if (m.paused || m.status !== 'offline') continue;
      push({
        key: `uptime:${m.id}:${today}`, categoria: 'uptime', dias: 0, data: today, severity: 'danger',
        titulo: `${m.label || m.domain || 'Site'} está fora do ar`,
        detalhe: [m.domain && m.label ? m.domain : '', m.httpCode ? `HTTP ${m.httpCode}` : '', m.errorDetail].filter(Boolean).join(' · ').slice(0, 110),
        action: { type: 'page', page: 'uptime' }, actionLabel: 'Ver monitor',
      });
    }
  }

  return alerts.sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || a.dias - b.dias || (a.hora || '').localeCompare(b.hora || ''));
}

// ── Estado do usuário (lido / adiado / dispensado) ──────────────────────────
// state: { [key]: { lida?: ISO, lidaNivel?: 1-3, adiadaAte?: ISO, dispensada?: ISO } }

/** Aplica o estado: some com os dispensados e os adiados, marca `lida`. */
export function applyNotifState(alerts, state = {}, now = new Date()) {
  const nowMs = now.getTime();
  return alerts
    .filter(a => {
      const s = state[a.key];
      if (!s) return true;
      if (s.dispensada) return false;
      return !(s.adiadaAte && Date.parse(s.adiadaAte) > nowMs);
    })
    .map(a => {
      const s = state[a.key];
      // Adiado e de volta conta como novo; lido e depois piorou (ex.: venceu) também.
      const lida = !!s?.lida
        && !(s.adiadaAte && Date.parse(s.adiadaAte) > Date.parse(s.lida))
        && (s.lidaNivel ?? 3) >= severityRank(a.severity);
      return { ...a, lida };
    });
}

/** Remove do estado o que é antigo (45 dias) para o documento não crescer para sempre. */
export function pruneNotifState(state = {}, now = new Date(), maxDays = 45) {
  const limit = now.getTime() - maxDays * 86400000;
  return Object.fromEntries(Object.entries(state).filter(([, s]) => {
    const stamps = [s?.lida, s?.adiadaAte, s?.dispensada].filter(Boolean).map(Date.parse);
    return stamps.length && Math.max(...stamps) >= limit;
  }));
}

/** Agrupa por quando: atrasados, hoje, próximos dias. */
export function groupAlerts(alerts) {
  const groups = { atrasados: [], hoje: [], proximos: [] };
  for (const a of alerts) (a.dias < 0 ? groups.atrasados : a.dias === 0 ? groups.hoje : groups.proximos).push(a);
  return groups;
}

/** Texto curto de quando: "Atrasado há 3 dias", "Hoje às 14:00", "Amanhã", "Em 3 dias · 10/12". */
export function describeWhen(a) {
  const hora = a.hora ? ` às ${a.hora}` : '';
  const dm = a.data ? `${a.data.slice(8, 10)}/${a.data.slice(5, 7)}` : '';
  if (a.categoria === 'uptime') return 'Agora';
  if (a.dias < 0) return a.dias === -1 ? `Atrasado desde ontem${hora}` : `Atrasado há ${-a.dias} dias · ${dm}`;
  if (a.dias === 0) return `Hoje${hora}`;
  if (a.dias === 1) return `Amanhã${hora}`;
  return `Em ${a.dias} dias · ${dm}${hora}`;
}

/** Itens para o resumo diário por e-mail (a hospedagem só agrupa por data). */
export function buildEmailDigest({ data, configData, now = new Date(), state = {} }) {
  const alerts = computeAlerts({ data, configData, now, horizonDays: 45 })
    .filter(a => a.categoria !== 'uptime' && !state[a.key]?.dispensada);
  return alerts.map(a => ({
    categoria: NOTIF_CATEGORY[a.categoria]?.label || a.categoria,
    titulo: a.titulo, detalhe: a.detalhe || '', data: a.data, hora: a.hora || '',
  }));
}
