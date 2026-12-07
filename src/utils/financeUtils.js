// Regras financeiras centrais (puras, sem imports): Finanças PJ/PF, Recorrência,
// Dashboard, Sidebar e Projetos usam as mesmas funções para que os números batam.

// ── Datas (sempre no dia civil local, nunca UTC) ─────────────────────────────
const pad2 = (n) => String(n).padStart(2, '0');

export function localISO(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function monthKeyOf(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

const isMonthKey = (key) => typeof key === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(key);

/** Diferença em meses entre duas chaves YYYY-MM (to - from). */
export function monthDiff(fromKey, toKey) {
  const [fy, fm] = fromKey.split('-').map(Number);
  const [ty, tm] = toKey.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export function shiftMonthKey(key, n) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return monthKeyOf(d);
}

/** Soma meses a uma data YYYY-MM-DD mantendo o dia (limitado ao fim do mês): 31/01 + 1 → 28/02. */
export function addMonthsClamped(iso, n) {
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y || !m) return iso;
  const target = new Date(y, m - 1 + n, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return `${target.getFullYear()}-${pad2(target.getMonth() + 1)}-${pad2(Math.min(d || 1, lastDay))}`;
}

/** Data (Date local, meio-dia) do dia `day` no mês `monthKey`, limitada ao fim do mês. */
export function dateInMonth(monthKey, day) {
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return new Date(y, m - 1, Math.min(Math.max(1, parseInt(day, 10) || 1), lastDay), 12);
}

/** Dias corridos entre hoje e `date` (0 = hoje, negativo = atrasado), por dia civil. */
export function diffDaysLocal(date, today = new Date()) {
  if (!date) return null;
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86400000);
}

export const toNumber = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
export const sumValor = (list) => list.reduce((s, m) => s + toNumber(m.valor), 0);
const round2 = (v) => Math.round(v * 100) / 100;

// ── Lançamentos ──────────────────────────────────────────────────────────────
/**
 * Pago/recebido é sempre explícito (campo `pago`). Só receitas antigas, salvas
 * antes do campo existir, usam a data como fallback para não reabrir o histórico.
 */
export function isLancamentoPago(m, today = localISO()) {
  if (!m) return false;
  if (typeof m.pago === 'boolean') return m.pago;
  if (m.tipo === 'Receita') return String(m.data || '') <= today;
  return false;
}
export const isReceitaRecebida = isLancamentoPago;

export function isReceitaDeRecorrencia(m) {
  return !!(m?.recorrenciaId || m?.origemAutomatica === 'recorrencia');
}

export function getReceitaTipo(m) {
  if (!m || m.tipo !== 'Receita') return null;
  if (isReceitaDeRecorrencia(m)) return 'Recorrência';
  if (m.projetoId) return 'Projeto';
  return 'Avulso';
}

/** Chave para detectar lançamentos repetidos (importação). */
export function financeDuplicateKey(m) {
  const desc = String(m?.descricao || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return `${m?.tipo || ''}|${m?.data || ''}|${toNumber(m?.valor).toFixed(2)}|${desc}`;
}

export function availableYears(lists, currentYear = new Date().getFullYear()) {
  const years = new Set([currentYear]);
  for (const list of lists) for (const m of list || []) {
    const y = parseInt(String(m?.data || '').slice(0, 4), 10);
    if (y > 1990 && y < 2200) years.add(y);
  }
  return [...years].sort((a, b) => b - a);
}

const inPeriod = (m, ano, mes) => {
  if (!m.data) return false;
  const [y, mm] = String(m.data).split('-').map(Number);
  if (ano !== '' && ano != null && y !== parseInt(ano, 10)) return false;
  if (mes !== '' && mes != null && mm - 1 !== parseInt(mes, 10)) return false;
  return true;
};
const matchesBusca = (m, busca) => {
  const q = (busca || '').trim().toLowerCase();
  if (!q) return true;
  return [m.descricao, m.entidade, m.categoria, m.observacoes].some(v => String(v || '').toLowerCase().includes(q));
};
const byDateDesc = (a, b) => String(b.data || '').localeCompare(String(a.data || ''));

/** Indicadores de Finanças do Negócio para o período e filtros. */
export function computePJMetrics(negocio, {
  ano = '', mes = '', busca = '', catRec = '', tipoRec = '', statusRec = '', catDesp = '', statusDesp = '',
  aliquota = 0, today = localISO(),
} = {}) {
  const filtered = (negocio || []).filter(m => inPeriod(m, ano, mes) && matchesBusca(m, busca)).sort(byDateDesc);

  const receitas = filtered.filter(m => m.tipo === 'Receita').filter(m => {
    if (catRec && m.categoria !== catRec) return false;
    if (tipoRec && getReceitaTipo(m) !== tipoRec) return false;
    if (statusRec === 'recebido' && !isLancamentoPago(m, today)) return false;
    if (statusRec === 'areceber' && isLancamentoPago(m, today)) return false;
    return true;
  });
  const despesas = filtered.filter(m => m.tipo === 'Despesa').filter(m => {
    if (catDesp && m.categoria !== catDesp) return false;
    if (statusDesp === 'pago' && !isLancamentoPago(m, today)) return false;
    if (statusDesp === 'pendente' && isLancamentoPago(m, today)) return false;
    return true;
  });

  let recRecebido = 0, recAReceber = 0, countRecebido = 0, countAReceber = 0;
  for (const m of receitas) {
    if (isLancamentoPago(m, today)) { recRecebido += toNumber(m.valor); countRecebido++; }
    else { recAReceber += toNumber(m.valor); countAReceber++; }
  }
  const despPagas = despesas.filter(m => !m.cartao && isLancamentoPago(m, today)).length;
  const despPendentes = despesas.filter(m => !m.cartao && !isLancamentoPago(m, today)).length;

  const rec = round2(sumValor(receitas));
  const recGatewayLiq = receitas.reduce((s, m) => s + (m.valorLiquido !== undefined && m.valorLiquido !== '' && m.valorLiquido !== null ? toNumber(m.valorLiquido) : toNumber(m.valor)), 0);
  const recLiq = round2(recGatewayLiq * (1 - (toNumber(aliquota) / 100)));
  const desp = round2(sumValor(despesas));

  const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const chart = {};
  for (const m of [...receitas, ...despesas]) {
    const [, mm, dd] = String(m.data).split('-').map(Number);
    const key = mes !== '' && mes != null ? dd : mm;
    if (!chart[key]) chart[key] = { order: key, name: mes !== '' && mes != null ? String(dd) : MESES_CURTOS[mm - 1], rec: 0, desp: 0 };
    if (m.tipo === 'Receita') chart[key].rec += toNumber(m.valor);
    else chart[key].desp += toNumber(m.valor);
  }
  const chartData = Object.values(chart).sort((a, b) => a.order - b.order);

  const categoryTotals = {};
  for (const m of despesas) {
    const cat = m.categoria || 'Outros';
    categoryTotals[cat] = (categoryTotals[cat] || 0) + toNumber(m.valor);
  }
  const pieData = Object.entries(categoryTotals).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  return {
    filtered, receitas, despesas, rec, recRecebido, recAReceber, countRecebido, countAReceber,
    recLiq, desp, saldo: round2(rec - desp), despPagas, despPendentes, chartData, pieData,
  };
}

/** Limite anual (MEI/empresa): soma tudo que foi lançado como receita no ano. */
export function computeLimiteAnual(negocio, ano, limiteAnual) {
  const year = parseInt(ano, 10) || new Date().getFullYear();
  const usado = round2(sumValor((negocio || []).filter(m => m.tipo === 'Receita' && String(m.data || '').startsWith(`${year}-`))));
  const limite = toNumber(limiteAnual) || 81000;
  const pct = Math.min((usado / limite) * 100, 100);
  return { year, usado, limite, pct, alerta: pct >= 80 };
}

/** Indicadores de Finanças Pessoais. Investimento reduz o saldo, mas não é consumo. */
export function computePFMetrics(pessoal, {
  ano = '', mes = '', busca = '', catRec = '', catDesp = '', tipoDesp = '', today = localISO(),
  negocio = null,
} = {}) {
  const filtered = (pessoal || []).filter(m => inPeriod(m, ano, mes) && matchesBusca(m, busca)).sort(byDateDesc);
  const receitas = filtered.filter(p => p.tipo === 'Receita').filter(p => !catRec || p.categoria === catRec);
  const isFixa = (p) => !!p.despesaFixaId || p.origemAutomatica === 'despesaFixa';
  const despesas = filtered.filter(p => p.tipo === 'Despesa').filter(p => {
    if (catDesp && p.categoria !== catDesp) return false;
    if (tipoDesp === 'investimento' && !p.investimento) return false;
    if (tipoDesp === 'cartao' && !p.cartao) return false;
    if (tipoDesp === 'fixa' && !isFixa(p)) return false;
    if (tipoDesp === 'comum' && (p.investimento || p.cartao || isFixa(p))) return false;
    return true;
  });
  const rec = round2(sumValor(receitas));
  const desp = round2(sumValor(despesas.filter(p => !p.investimento)));
  const totalInvestido = round2(sumValor(despesas.filter(p => p.investimento)));
  const contaveis = despesas.filter(p => !p.cartao && !p.investimento);
  // Autônomo: o que entrou no negócio (receitas recebidas, líquido) menos as despesas do negócio do período.
  let negocioRecebido = 0, negocioDespesas = 0;
  if (negocio) {
    for (const n of negocio) {
      if (!inPeriod(n, ano, mes)) continue;
      if (n.tipo === 'Receita' && isLancamentoPago(n, today)) negocioRecebido += n.valorLiquido !== undefined && n.valorLiquido !== '' && n.valorLiquido !== null ? toNumber(n.valorLiquido) : toNumber(n.valor);
      else if (n.tipo === 'Despesa') negocioDespesas += toNumber(n.valor);
    }
  }
  const negocioResultado = round2(negocioRecebido - negocioDespesas);
  return {
    filtered, receitas, despesas, rec, desp, totalInvestido,
    negocioRecebido: round2(negocioRecebido), negocioDespesas: round2(negocioDespesas), negocioResultado,
    entradas: round2(rec + negocioResultado),
    saldo: round2(rec + negocioResultado - desp - totalInvestido),
    cartao: round2(sumValor(despesas.filter(p => p.cartao))),
    despPagas: contaveis.filter(p => isLancamentoPago(p, today)).length,
    despPendentes: contaveis.filter(p => !isLancamentoPago(p, today)).length,
  };
}

/** Meta de investimento proporcional ao período: mensal, ou ×12 quando o filtro é o ano todo. */
export function metaInvestimentoDoPeriodo(metaMensal, mes) {
  const meta = toNumber(metaMensal);
  return mes === '' || mes == null ? meta * 12 : meta;
}

// ── Recorrência ──────────────────────────────────────────────────────────────
export const PERIODICIDADES = ['Mensal', 'Trimestral', 'Semestral', 'Anual'];
export const PERIOD_MONTHS = { Mensal: 1, Trimestral: 3, Semestral: 6, Anual: 12 };

export function periodMonths(r) {
  return PERIOD_MONTHS[r?.periodicidade] || 1;
}
export const isRecorrenciaAtiva = (r) => !!r && (!r.status || r.status === 'Ativo');

/** Mês (YYYY-MM) em que o contrato começa: data de início ou criação. */
export function getRecorrenciaHistoryMonth(record) {
  const start = record?.dataInicio;
  if (typeof start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(start)) {
    const date = new Date(start + 'T12:00:00');
    if (Number.isFinite(date.getTime()) && localISO(date) === start) return start.slice(0, 7);
  }
  // A criação é gravada como serverTimestamp e mantida localmente como ISO.
  const created = record?.criadoEm;
  let date = null;
  if (created instanceof Date) date = created;
  else if (typeof created === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(created)) date = new Date(created);
  else if (created && Number.isFinite(created.seconds)) date = new Date(created.seconds * 1000);
  if (!date || !Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).formatToParts(date);
  return `${parts.find(p => p.type === 'year').value}-${parts.find(p => p.type === 'month').value}`;
}

/** Mês de referência do ciclo (renovação; ou início, se não houver). */
function cycleAnchor(r) {
  const ren = String(r?.renovacao || '').slice(0, 7);
  if (isMonthKey(ren)) return ren;
  const start = String(r?.dataInicio || '').slice(0, 7);
  return isMonthKey(start) ? start : null;
}

/**
 * O contrato cobra nesta competência? Ativo, já iniciado (pela data de início
 * explícita) e, para Trimestral/Semestral/Anual, no mês do ciclo.
 */
export function isRecorrenciaDueInCompetencia(r, competenciaKey) {
  if (!isRecorrenciaAtiva(r) || !isMonthKey(competenciaKey)) return false;
  const start = String(r.dataInicio || '').slice(0, 7);
  if (isMonthKey(start) && competenciaKey < start) return false;
  const per = periodMonths(r);
  if (per === 1) return true;
  const anchor = cycleAnchor(r);
  if (!anchor) return true;
  return ((monthDiff(anchor, competenciaKey) % per) + per) % per === 0;
}
export const isRecorrenciaEligibleInCompetencia = isRecorrenciaDueInCompetencia;

/** Receitas que quitam esta recorrência nesta competência (inclui receitas antigas sem vínculo). */
export function findRecorrenciaPagamentos(r, competenciaKey, negocioList) {
  if (!r || !competenciaKey) return [];
  return (negocioList || []).filter(n => {
    if (n.tipo && n.tipo !== 'Receita') return false;
    const comp = n.competencia || n.referenciaMes || '';
    if (n.recorrenciaId === r.id) {
      if (comp) return comp === competenciaKey;
      return String(n.data || '').startsWith(competenciaKey);
    }
    // Fallback para receitas antigas sem recorrenciaId
    if (!n.recorrenciaId && String(n.data || '').startsWith(competenciaKey)) {
      const isRecRevenue = n.origemAutomatica === 'recorrencia' || n.categoria === 'Receita Recorrente';
      if (!isRecRevenue) return false;
      if (r.clienteId && n.clienteId && r.clienteId === n.clienteId) return true;
      if (r.cliente && (n.entidade || '').trim().toLowerCase() === r.cliente.trim().toLowerCase()) return true;
    }
    return false;
  });
}

export function isRecorrenciaPaidInCompetencia(r, competenciaKey, negocioList) {
  return findRecorrenciaPagamentos(r, competenciaKey, negocioList).length > 0;
}

/** MRR: valor mensal equivalente (trimestral ÷ 3, semestral ÷ 6, anual ÷ 12). */
export function recorrenciaMRR(r) {
  return isRecorrenciaAtiva(r) ? toNumber(r.valor) / periodMonths(r) : 0;
}
export function computeMRR(list) {
  return round2((list || []).reduce((s, r) => s + recorrenciaMRR(r), 0));
}
/** Valor que o contrato cobra numa competência (o valor cheio, só nos meses do ciclo). */
export function recorrenciaValorNaCompetencia(r, competenciaKey) {
  return isRecorrenciaDueInCompetencia(r, competenciaKey) ? toNumber(r.valor) : 0;
}

/** Próxima cobrança em aberto (Date) ou null. */
export function getRecorrenciaVencimento(r, negocioList, today = new Date()) {
  if (!isRecorrenciaAtiva(r)) return null;
  const per = periodMonths(r);

  if (per > 1) {
    if (!r.renovacao) return null;
    const day = parseInt(String(r.renovacao).slice(8, 10), 10) || 1;
    let key = String(r.renovacao).slice(0, 7);
    for (let i = 0; i < 40 && isRecorrenciaPaidInCompetencia(r, key, negocioList); i++) key = shiftMonthKey(key, per);
    return dateInMonth(key, day);
  }

  if (!r.vencimento) return null;
  const day = parseInt(r.vencimento, 10) || 1;
  const currentKey = monthKeyOf(today);
  let startKey = getRecorrenciaHistoryMonth(r);
  if (!startKey) {
    const comps = (negocioList || [])
      .filter(n => n.recorrenciaId === r.id && (n.competencia || n.referenciaMes))
      .map(n => n.competencia || n.referenciaMes).sort();
    startKey = comps[0] || currentKey;
  }
  // Sem data de início explícita, não volta mais de 2 meses (contratos cadastrados depois).
  const limit = shiftMonthKey(currentKey, -2);
  if (!r.dataInicio && startKey < limit) startKey = limit;
  let key = startKey;
  while (key <= currentKey) {
    if (!isRecorrenciaPaidInCompetencia(r, key, negocioList)) return dateInMonth(key, day);
    key = shiftMonthKey(key, 1);
  }
  return dateInMonth(key, day);
}

/** Cobrança vencida ou que vence nos próximos `dias` dias. Mesma regra no menu e no Dashboard. */
export function isRecorrenciaVencendo(r, negocioList, today = new Date(), dias = 5) {
  const venc = getRecorrenciaVencimento(r, negocioList, today);
  if (!venc) return false;
  return diffDaysLocal(venc, today) <= dias;
}

/** Nova data de renovação após quitar `competencia` (só avança se quitou o ciclo atual ou um posterior). */
export function nextRenovacaoAfterPayment(r, competenciaKey) {
  const per = periodMonths(r);
  if (per === 1 || !r?.renovacao) return null;
  const renKey = String(r.renovacao).slice(0, 7);
  if (!isMonthKey(competenciaKey) || competenciaKey < renKey) return null;
  const steps = Math.floor(monthDiff(renKey, competenciaKey) / per) + 1;
  return addMonthsClamped(r.renovacao, steps * per);
}

// ── Projetos ─────────────────────────────────────────────────────────────────
export const PROJETO_PAGAMENTOS = ['Pendente', 'Parcial (50%)', 'Pago'];
export function normalizeProjetoPagamento(value) {
  if (!value) return 'Pendente';
  if (/50/.test(value)) return 'Parcial (50%)';
  return value;
}

/** Ticket médio dos projetos fechados nos últimos 12 meses (ou de todos, se não houver). */
export function computeTicketMedio(projetos, now = new Date()) {
  const valid = (projetos || []).filter(p => p.status !== 'Cancelado' && toNumber(p.valor) > 0);
  const oneYearAgo = localISO(new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()));
  const last12 = valid.filter(p => {
    const ref = String(p.fechadoEm || (typeof p.criadoEm === 'string' ? p.criadoEm : '') || '').slice(0, 10);
    return ref ? ref >= oneYearAgo : true;
  });
  const sample = last12.length ? last12 : valid;
  return { ticketMedio: sample.length ? sumValor(sample) / sample.length : 0, sampleCount: sample.length };
}

/**
 * Faturamento garantido de um mês: contratos que cobram no mês + receitas lançadas
 * no mês que não são de recorrência (nos meses futuros, só as ainda não recebidas).
 */
export function computeGarantidoMes({ recorrencia, negocio, monthKey, onlyUnreceived = false, today = localISO() }) {
  const recorrenciaValor = round2((recorrencia || []).reduce((s, r) => s + recorrenciaValorNaCompetencia(r, monthKey), 0));
  const parcelasValor = round2((negocio || []).reduce((s, n) => {
    if (n.tipo !== 'Receita' || String(n.data || '').slice(0, 7) !== monthKey) return s;
    if (isReceitaDeRecorrencia(n) || n.categoria === 'Recorrência') return s;
    if (onlyUnreceived && isLancamentoPago(n, today)) return s;
    return s + toNumber(n.valor);
  }, 0));
  return { recorrenciaValor, parcelasValor, garantido: round2(recorrenciaValor + parcelasValor) };
}

export function metaMensalFaturamento(configData) {
  const limite = toNumber(configData?.limiteAnual) || 81000;
  return toNumber(configData?.metaFaturamento) || Math.round((limite / 12) * 100) / 100;
}

/** Previsão de faturamento para os próximos `horizon` meses. */
export function computeForecast({ projetos, recorrencia, negocio, configData, horizon = 6, now = new Date() }) {
  const metaMensal = metaMensalFaturamento(configData);
  const { ticketMedio, sampleCount } = computeTicketMedio(projetos, now);
  const today = localISO(now);

  const openPending = (projetos || []).filter(p => {
    if (p.status === 'Cancelado' || toNumber(p.valor) <= 0) return false;
    const pag = normalizeProjetoPagamento(p.pagamento);
    if (pag !== 'Pendente' && pag !== 'Parcial (50%)') return false;
    return !(negocio || []).some(n => n.projetoId === p.id && n.tipo === 'Receita');
  });
  const estimadoAbertoValor = openPending.reduce((s, p) => s + (normalizeProjetoPagamento(p.pagamento) === 'Parcial (50%)' ? toNumber(p.valor) * 0.5 : toNumber(p.valor)), 0);

  const months = Array.from({ length: horizon }, (_, idx) => {
    const monthKey = shiftMonthKey(monthKeyOf(now), idx);
    const [y, m] = monthKey.split('-').map(Number);
    const label = `${['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][m - 1]}/${String(y).slice(2)}`;
    const g = computeGarantidoMes({ recorrencia, negocio, monthKey, onlyUnreceived: idx > 0, today });
    const faltaFechar = Math.max(0, metaMensal - g.garantido);
    return {
      monthKey, label, ...g, faltaFechar,
      projetosFaltantes: ticketMedio > 0 && faltaFechar > 0 ? Math.ceil(faltaFechar / ticketMedio) : 0,
      pctGarantido: metaMensal > 0 ? Math.min(100, (g.garantido / metaMensal) * 100) : 100,
    };
  });

  return { metaMensal, ticketMedio, sampleCount, openPendingCount: openPending.length, estimadoAbertoValor, months };
}
