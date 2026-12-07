import CountUp from '../components/ui/CountUp';
import ChartBar from '../components/ui/ChartBar';
import MotionSequence from '../components/ui/MotionSequence';
import WaveTitle from '../components/ui/WaveTitle';
import ChartSector from '../components/ui/ChartSector';
import Icon from '../components/ui/Icon';
import HeaderMetric from '../components/ui/HeaderMetric';
import { Badge } from '../components/ui/Badge';
import { useState, useMemo } from 'react';
import { useDash, fmtBRL, fmtDate } from '../store/useStore';
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import { generateReciboPDF } from '../components/PDFGenerator';
import { NumberStepper } from '../components/shared';
import CustomSelect from '../components/CustomSelect';
import { Card } from '../components/ui/Card';
import {
  localISO, monthKeyOf, isLancamentoPago, getReceitaTipo, availableYears, computePJMetrics, computePFMetrics,
  computeLimiteAnual, computeForecast, metaInvestimentoDoPeriodo, toNumber,
} from '../utils/financeUtils';
import './FinancasNegocioPage.css';
import './FinancasPessoaisPage.css';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const PIE_COLORS = [
  'var(--series-blue)', 'var(--series-lime)', 'var(--series-coral)', 'var(--amber)', 'var(--purple)', 'var(--cyan)',
  'color-mix(in srgb, var(--blue), var(--purple))',
  'color-mix(in srgb, var(--green), var(--amber))',
  'color-mix(in srgb, var(--red), var(--purple))',
  'color-mix(in srgb, var(--cyan), var(--green))',
  'color-mix(in srgb, var(--purple), var(--text3))',
  'color-mix(in srgb, var(--amber), var(--red))',
  'var(--text3)',
];

const ICONS = {
  card: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 11, height: 11, verticalAlign: 'middle', marginRight: 3 }}><rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" /></svg>,
  invest: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 11, height: 11, verticalAlign: 'middle', marginRight: 3, color: 'var(--amber)' }}><polyline points="23 6 13.5 15.5 8.5 10.5 1 18" /><polyline points="17 6 23 6 23 12" /></svg>,
  edit: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4z" /></svg>,
  trash: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /></svg>,
  copy: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>,
  pdf: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="12" y1="18" x2="12" y2="12" /><polyline points="9 15 12 18 15 15" /></svg>,
  chevron: (open) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 12, height: 12, transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}><polyline points="9 18 15 12 9 6" /></svg>,
  plus: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 12, height: 12 }}><path d="M12 5v14M5 12h14" /></svg>,
};

const stripInstallmentSuffix = (desc = '') => String(desc).replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();
const pill = (bg, color) => ({ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, color, background: bg, padding: '3px 10px', borderRadius: 999 });

function ReceitaTipoChip({ tipo }) {
  if (!tipo) return null;
  const variant = { Projeto: 'info', 'Recorrência': 'success' }[tipo] || 'neutral';
  return <Badge variant={variant} size="sm">{tipo}</Badge>;
}

// ─── Status pago/recebido (sempre explícito; clique alterna) ───
function PayStatusPill({ item, col }) {
  const setLancamentoPago = useDash(s => s.setLancamentoPago);
  const isRec = item.tipo === 'Receita';
  const pago = isLancamentoPago(item, localISO());
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); setLancamentoPago(col, item.id, !pago); }}
      title={pago ? `Clique para marcar como ${isRec ? 'a receber' : 'pendente'}` : `Clique para marcar como ${isRec ? 'recebido' : 'pago'}`}
      className="finance-payment-toggle"
    >
      <Badge variant={pago ? 'success' : 'warning'} size="sm">
        {pago ? (isRec ? 'Recebido' : 'Pago') : (isRec ? 'A receber' : 'Pendente')}
      </Badge>
    </button>
  );
}
/** Despesas no cartão e investimentos não têm status de pagamento próprio. */
const hasPayStatus = (m) => m.tipo === 'Receita' || (!m.cartao && !m.investimento);

function RowActions({ item, col, onEdit, onDelete, configData }) {
  return (
    <>
      <button type="button" className="row-btn" onClick={() => useDash.getState().duplicateItem(col, item)} title="Duplicar">{ICONS.copy}</button>
      {item.tipo === 'Receita' && col === 'negocio' && (
        <button type="button" className="row-btn" style={{ color: 'var(--blue)' }} onClick={() => generateReciboPDF(item, configData)} title="Gerar recibo PDF">{ICONS.pdf}</button>
      )}
      <button type="button" className="row-btn" onClick={() => onEdit(item)} title="Editar">{ICONS.edit}</button>
      <button type="button" className="row-btn del" onClick={() => onDelete(item)} title="Excluir">{ICONS.trash}</button>
    </>
  );
}

/** Agrupa parcelas: devolve itens soltos e um item por grupo (com todas as parcelas do grupo). */
function useGroupedRows(list, col) {
  const allItems = useDash(s => s.data[col] || []);
  return useMemo(() => {
    const seen = new Set();
    const rows = [];
    for (const m of list) {
      const grupoId = m.parcelamento?.grupoId;
      if (!grupoId) { rows.push({ kind: 'item', item: m }); continue; }
      if (seen.has(grupoId)) continue;
      seen.add(grupoId);
      const parcelas = allItems.filter(x => x.parcelamento?.grupoId === grupoId)
        .sort((a, b) => (a.parcelamento?.parcela || 0) - (b.parcelamento?.parcela || 0));
      rows.push({ kind: 'group', item: m, grupoId, parcelas: parcelas.length ? parcelas : [m] });
    }
    return rows;
  }, [list, allItems]);
}

function groupSummary(row, today) {
  const { item: m, parcelas } = row;
  const total = m.parcelamento?.total || parcelas.length;
  // Parcela de cartão não tem status próprio: conta como quitada quando já caiu na fatura (data ≤ hoje).
  const isCard = m.tipo === 'Despesa' && !!m.cartao;
  const done = x => (isCard ? String(x.data || '') <= today : isLancamentoPago(x, today));
  const pagas = parcelas.filter(done).length;
  const faltam = parcelas.filter(x => !done(x)).reduce((s, x) => s + toNumber(x.valor), 0);
  const valorTotal = m.parcelamento?.valorTotal || parcelas.reduce((s, x) => s + toNumber(x.valor), 0);
  const isRec = m.tipo === 'Receita';
  return { total, pagas, faltam, valorTotal, label: isCard ? 'na fatura' : isRec ? 'recebidas' : 'pagas' };
}

// ─── Lista em colunas (cards) ───
function FinanceColList({ list, col, onEdit, onDelete, showNf = false }) {
  const selectedItems = useDash(s => s.selectedItems);
  const toggleSelect = useDash(s => s.toggleSelect);
  const bulkDeleteParcelamento = useDash(s => s.bulkDeleteParcelamento);
  const configData = useDash(s => s.configData);
  const [expanded, setExpanded] = useState({});
  const rows = useGroupedRows(list, col);
  const today = localISO();

  if (!list.length) return <div className="finance-col-empty">Nenhum lançamento no período</div>;

  return rows.map(row => {
    const m = row.item;
    const isRec = m.tipo === 'Receita';
    const recTipo = isRec && col === 'negocio' ? getReceitaTipo(m) : null;

    if (row.kind === 'group') {
      const g = groupSummary(row, today);
      const isOpen = !!expanded[row.grupoId];
      const toggle = () => setExpanded(p => ({ ...p, [row.grupoId]: !p[row.grupoId] }));
      return (
        <div key={`group_${row.grupoId}`} className="finance-card card-in" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <button type="button" className="row-btn" onClick={toggle} title={isOpen ? 'Recolher parcelas' : 'Ver parcelas'} style={{ marginTop: 2, width: 22, height: 22, flexShrink: 0 }}>{ICONS.chevron(isOpen)}</button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="finance-card-top">
                <div className="finance-card-desc" style={{ cursor: 'pointer', fontWeight: 600 }} onClick={toggle}>
                  {m.entidade ? `${m.entidade} — ` : ''}{stripInstallmentSuffix(m.descricao || 'Parcelamento')}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {recTipo && <ReceitaTipoChip tipo={recTipo} />}
                  <span style={{ fontSize: 11, background: 'var(--surface-control)', color: 'var(--text2)', padding: '2px 8px', borderRadius: 999, fontWeight: 500, whiteSpace: 'nowrap' }}>{g.pagas}/{g.total} {g.label}</span>
                  <div className="finance-card-val" style={{ color: isRec ? 'var(--green)' : 'var(--red)' }}>{fmtBRL(m.valor)}</div>
                </div>
              </div>
              <div className="finance-card-meta" style={{ marginTop: 4 }}>
                <span style={{ fontWeight: 500, color: g.faltam > 0 ? 'var(--amber)' : 'var(--green)' }}>{g.faltam > 0 ? `Faltam ${fmtBRL(g.faltam)}` : 'Quitado'}</span>
                <span>&bull;</span><span>Total {fmtBRL(g.valorTotal)}</span>
                <span>&bull;</span><span>Parcela {m.parcelamento.parcela}/{g.total} em {fmtDate(m.data)}</span>
              </div>
              <div className="finance-card-actions" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {hasPayStatus(m) && <PayStatusPill item={m} col={col} />}
                <button type="button" className="btn btn-sm btn-secondary" style={{ fontSize: 11, minHeight: 28, padding: '2px 10px' }} onClick={toggle}>{isOpen ? 'Ocultar parcelas' : `Ver ${row.parcelas.length} parcelas`}</button>
                <button type="button" className="btn btn-sm finance-delete-group" onClick={() => bulkDeleteParcelamento(row.grupoId, col)} title="Excluir todas as parcelas deste grupo">
                  {ICONS.trash}<span>Excluir grupo</span>
                </button>
              </div>
            </div>
          </div>
          {isOpen && (
            <div style={{ marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {row.parcelas.map(inst => {
                const isCurrent = inst.id === m.id;
                return (
                  <div key={inst.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 12, background: isCurrent ? 'var(--surface-hover)' : 'var(--surface-control)', fontSize: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 600, color: isCurrent ? 'var(--accent)' : 'var(--text2)' }}>{inst.parcelamento?.parcela}/{g.total}</span>
                      <span style={{ color: 'var(--text2)' }}>{fmtDate(inst.data)}</span>
                      <span style={{ fontWeight: 600, color: isRec ? 'var(--green)' : 'var(--text)' }}>{fmtBRL(inst.valor)}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {hasPayStatus(inst) && <PayStatusPill item={inst} col={col} />}
                      {isRec && col === 'negocio' && <button type="button" className="row-btn" style={{ color: 'var(--blue)' }} onClick={() => generateReciboPDF(inst, configData)} title="Gerar recibo PDF">{ICONS.pdf}</button>}
                      <button type="button" className="row-btn" onClick={() => onEdit(inst)} title="Editar parcela">{ICONS.edit}</button>
                      <button type="button" className="row-btn del" onClick={() => onDelete(inst)} title="Excluir só esta parcela">{ICONS.trash}</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    const pago = isLancamentoPago(m, today);
    const faded = pago && !isRec && hasPayStatus(m);
    return (
      <div key={m.id} className={`finance-card card-in${faded ? ' finance-card--paid' : ''}`} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <input type="checkbox" aria-label={`Selecionar ${m.descricao || 'lançamento'}`} style={{ marginTop: 4 }} checked={selectedItems.includes(m.id)} onChange={() => toggleSelect(col, m.id)} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="finance-card-top">
            <div className="finance-card-desc" style={{ cursor: 'pointer', opacity: faded ? 0.55 : 1 }} onClick={() => onEdit(m)} title="Clique para editar">
              {m.cartao && !isRec ? ICONS.card : m.investimento ? ICONS.invest : null}
              {m.entidade ? `${m.entidade} — ${m.descricao || ''}` : (m.descricao || '-')}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {recTipo && <ReceitaTipoChip tipo={recTipo} />}
              <div className="finance-card-val" style={{ color: isRec ? 'var(--green)' : m.investimento ? 'var(--amber)' : 'var(--red)', opacity: faded ? 0.55 : 1 }}>
                {fmtBRL(m.valor)}
                {isRec && toNumber(m.taxaGateway) > 0 && <div style={{ fontSize: 9, color: 'var(--text3)', marginTop: 2 }}>{fmtBRL(m.valorLiquido)} líq.</div>}
              </div>
            </div>
          </div>
          <div className="finance-card-meta">
            <span>{fmtDate(m.data)}</span>
            {showNf && isRec && m.nf && (
              <><span>&bull;</span><span style={{ color: m.nf === 'pendente' ? 'var(--amber)' : 'inherit', fontWeight: m.nf === 'pendente' ? 600 : 400 }}>{m.nf === 'sim' ? 'NF emitida' : m.nf === 'pendente' ? 'NF pendente' : 'Sem NF'}</span></>
            )}
            {m.categoria && <Badge variant="neutral" size="sm" dot={false}>{m.categoria}</Badge>}
            {m.origemAutomatica === 'despesaFixa' && <span style={{ fontSize: 11, color: 'var(--text3)' }}>Fixa</span>}
            {m.cartao && !isRec && <span style={{ color: 'var(--blue)', fontSize: 11, fontWeight: 500 }}>Cartão</span>}
            {m.investimento && <span style={{ color: 'var(--amber)', fontSize: 11, fontWeight: 600 }}>Investimento</span>}
          </div>
          <div className="finance-card-actions" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {hasPayStatus(m) && <PayStatusPill item={m} col={col} />}
            <RowActions item={m} col={col} onEdit={onEdit} onDelete={onDelete} configData={configData} />
          </div>
        </div>
      </div>
    );
  });
}

// ─── Extrato (tabela) ───
function ExtratoTable({ list, col, onEdit, onDelete, showNf }) {
  const selectedItems = useDash(s => s.selectedItems);
  const toggleSelect = useDash(s => s.toggleSelect);
  const selectAll = useDash(s => s.selectAll);
  const bulkDeleteParcelamento = useDash(s => s.bulkDeleteParcelamento);
  const configData = useDash(s => s.configData);
  const [expanded, setExpanded] = useState({});
  const rows = useGroupedRows(list, col);
  const today = localISO();
  const colSpan = showNf ? 8 : 7;
  const pageIds = list.map(x => x.id);
  const allSelected = pageIds.length > 0 && pageIds.every(id => selectedItems.includes(id));

  const tipoCell = (m) => (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 4, background: m.tipo === 'Receita' ? 'var(--green-bg)' : m.investimento ? 'var(--amber-bg)' : 'var(--red-bg)', color: m.tipo === 'Receita' ? 'var(--green)' : m.investimento ? 'var(--amber)' : 'var(--red)' }}>
        {m.investimento ? 'Investimento' : m.tipo}
      </span>
      {col === 'negocio' && m.tipo === 'Receita' && <ReceitaTipoChip tipo={getReceitaTipo(m)} />}
    </div>
  );
  const valorCell = (m) => (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={{ fontWeight: 600, color: m.tipo === 'Receita' ? 'var(--green)' : m.investimento ? 'var(--amber)' : 'var(--text)' }}>
        {m.tipo === 'Despesa' && !m.investimento ? '-' : ''}{fmtBRL(m.valor)}
      </span>
      {hasPayStatus(m) && <PayStatusPill item={m} col={col} />}
    </div>
  );
  const nfCell = (m) => m.tipo === 'Receita' && m.nf
    ? <span style={{ fontSize: 11, color: m.nf === 'pendente' ? 'var(--amber)' : 'var(--text2)' }}>{m.nf === 'sim' ? 'Emitida' : m.nf === 'pendente' ? 'Pendente' : 'Sem NF'}</span>
    : '-';
  const meioCell = (m) => <span style={{ fontSize: 12 }}>{m.investimento ? 'Investimento' : m.cartao ? 'Cartão' : (m.formaPagamento || '—')}</span>;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th style={{ width: 30 }}><input type="checkbox" aria-label="Selecionar todos do período" checked={allSelected} onChange={() => selectAll(col, pageIds.join(','))} /></th>
            <th>Data</th><th>Tipo</th><th>Descrição</th><th>Categoria</th><th>Valor</th>{showNf && <th>NF</th>}<th>Pagamento</th><th></th>
          </tr>
        </thead>
        <MotionSequence as="tbody">
          {!rows.length ? (
            <tr><td colSpan={colSpan + 1}><div className="finance-col-empty">Nenhum lançamento no período</div></td></tr>
          ) : rows.flatMap(row => {
            const m = row.item;
            if (row.kind === 'item') {
              return [(
                <tr key={m.id} className="row-in">
                  <td><input type="checkbox" aria-label={`Selecionar ${m.descricao || 'lançamento'}`} checked={selectedItems.includes(m.id)} onChange={() => toggleSelect(col, m.id)} /></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(m.data)}</td>
                  <td>{tipoCell(m)}</td>
                  <td style={{ cursor: 'pointer' }} onClick={() => onEdit(m)}>
                    <div style={{ fontWeight: 500 }}>{m.descricao || '-'}</div>
                    {m.entidade && <div style={{ fontSize: 11, color: 'var(--text3)' }}>{m.entidade}</div>}
                  </td>
                  <td>{m.categoria ? <Badge variant="neutral" size="sm" dot={false}>{m.categoria}</Badge> : '-'}</td>
                  <td>{valorCell(m)}</td>
                  {showNf && <td>{nfCell(m)}</td>}
                  <td>{meioCell(m)}</td>
                  <td><div className="row-actions"><RowActions item={m} col={col} onEdit={onEdit} onDelete={onDelete} configData={configData} /></div></td>
                </tr>
              )];
            }
            const g = groupSummary(row, today);
            const isOpen = !!expanded[row.grupoId];
            const toggle = () => setExpanded(p => ({ ...p, [row.grupoId]: !p[row.grupoId] }));
            const out = [(
              <tr key={`grp_${row.grupoId}`} className="row-in" style={{ background: isOpen ? 'var(--bg3)' : undefined }}>
                <td><button type="button" className="row-btn" onClick={toggle} title={isOpen ? 'Recolher parcelas' : 'Ver parcelas'} style={{ width: 22, height: 22 }}>{ICONS.chevron(isOpen)}</button></td>
                <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(m.data)}</td>
                <td>{tipoCell(m)}</td>
                <td style={{ cursor: 'pointer' }} onClick={toggle}>
                  <div style={{ fontWeight: 600 }}>
                    {stripInstallmentSuffix(m.descricao || 'Parcelamento')}{' '}
                    <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700, marginLeft: 4 }}>• {g.pagas}/{g.total} {g.label} • {g.faltam > 0 ? `faltam ${fmtBRL(g.faltam)}` : 'quitado'}</span>
                  </div>
                  {m.entidade && <div style={{ fontSize: 11, color: 'var(--text3)' }}>{m.entidade}</div>}
                </td>
                <td>{m.categoria ? <Badge variant="neutral" size="sm" dot={false}>{m.categoria}</Badge> : '-'}</td>
                <td>{valorCell(m)}</td>
                {showNf && <td>{nfCell(m)}</td>}
                <td>{meioCell(m)}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="btn btn-sm btn-secondary" style={{ fontSize: 10, padding: '2px 7px' }} onClick={toggle}>{isOpen ? 'Ocultar' : `Parcelas (${g.total})`}</button>
                    <button type="button" className="btn btn-sm finance-delete-group" onClick={() => bulkDeleteParcelamento(row.grupoId, col)} title="Excluir todas as parcelas do grupo">Excluir grupo</button>
                  </div>
                </td>
              </tr>
            )];
            if (isOpen) {
              for (const inst of row.parcelas) {
                out.push(
                  <tr key={inst.id} style={{ background: 'var(--bg2)', fontSize: 12 }}>
                    <td><input type="checkbox" aria-label={`Selecionar parcela ${inst.parcelamento?.parcela}`} checked={selectedItems.includes(inst.id)} onChange={() => toggleSelect(col, inst.id)} /></td>
                    <td style={{ whiteSpace: 'nowrap', paddingLeft: 20, color: 'var(--text2)' }}>{fmtDate(inst.data)}</td>
                    <td><span style={{ fontFamily: 'var(--mono)', fontSize: 11, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-bg)', padding: '2px 6px', borderRadius: 99 }}>Parcela {inst.parcelamento?.parcela}/{g.total}</span></td>
                    <td style={{ color: 'var(--text2)' }}>{inst.descricao}</td>
                    <td><span style={{ fontSize: 11, color: 'var(--text3)' }}>{inst.categoria || '-'}</span></td>
                    <td>{valorCell(inst)}</td>
                    {showNf && <td>{nfCell(inst)}</td>}
                    <td>{meioCell(inst)}</td>
                    <td><div className="row-actions">
                      <button type="button" className="row-btn" onClick={() => onEdit(inst)} title="Editar parcela">{ICONS.edit}</button>
                      <button type="button" className="row-btn del" onClick={() => onDelete(inst)} title="Excluir só esta parcela">{ICONS.trash}</button>
                    </div></td>
                  </tr>
                );
              }
            }
            return out;
          })}
        </MotionSequence>
      </table>
    </div>
  );
}

// ─── Barra de período e ações (igual nas duas páginas) ───
function PeriodBar({ col, ano, setAno, mes, setMes, busca, setBusca, viewMode, setViewMode, filtered }) {
  const data = useDash(s => s.data);
  const openModal = useDash(s => s.openModal);
  const exportFinancasCSV = useDash(s => s.exportFinancasCSV);
  const years = useMemo(() => availableYears([data[col]]), [data, col]);
  const now = new Date();
  const thisMonth = String(now.getMonth());
  const thisYear = String(now.getFullYear());
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const quick = [
    { label: 'Este mês', active: ano === thisYear && mes === thisMonth, apply: () => { setAno(thisYear); setMes(thisMonth); } },
    { label: 'Mês passado', active: ano === String(prev.getFullYear()) && mes === String(prev.getMonth()), apply: () => { setAno(String(prev.getFullYear())); setMes(String(prev.getMonth())); } },
    { label: 'Este ano', active: ano === thisYear && mes === '', apply: () => { setAno(thisYear); setMes(''); } },
  ];
  const toggleBtn = (mode, label, icon) => (
    <button type="button" className="btn btn-sm" aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: viewMode === mode ? 'var(--bg4)' : 'transparent', color: viewMode === mode ? 'var(--text)' : 'var(--text3)', border: 'none', borderRadius: 'var(--radius-pill)', minHeight: 30, padding: '4px 12px' }}>
      {icon}{label}
    </button>
  );
  return (
    <div className="finance-period">
      <span className="finance-period-label">Período:</span>
      <CustomSelect variant="filter" ariaLabel="Ano" value={ano} onChange={e => setAno(e.target.value)} placeholder="Todos"
        options={[{ value: '', label: 'Todos os anos' }, ...years.map(y => ({ value: String(y), label: String(y) }))]} />
      <CustomSelect variant="filter" ariaLabel="Mês" value={mes} onChange={e => setMes(e.target.value)} placeholder="Ano todo"
        options={[{ value: '', label: 'Ano todo' }, ...MESES.map((m, i) => ({ value: String(i), label: m }))]} />
      {quick.map(q => (
        <button key={q.label} type="button" className={`btn btn-sm ${q.active ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={q.active} onClick={q.apply}>{q.label}</button>
      ))}
      <div className="search-wrap" style={{ flex: '1 1 180px', maxWidth: 260, marginLeft: 4 }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>
        <input className="filter-input" style={{ width: '100%', minWidth: 0 }} placeholder={col === 'negocio' ? 'Buscar descrição ou cliente...' : 'Buscar descrição ou categoria...'} aria-label="Buscar lançamentos" value={busca} onChange={e => setBusca(e.target.value)} />
      </div>
      <div style={{ marginLeft: 'auto', display: 'inline-flex', background: 'var(--surface-control)', borderRadius: 'var(--radius-pill)', padding: 3, border: '1px solid var(--border)', gap: 2 }}>
        {toggleBtn('cols', 'Colunas', <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><rect x="3" y="3" width="7" height="18" rx="1.5" /><rect x="14" y="3" width="7" height="18" rx="1.5" /></svg>)}
        {toggleBtn('extrato', 'Extrato', <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>)}
      </div>
      <div className="finance-file-actions">
        <button type="button" className="btn btn-secondary" onClick={() => openModal('importFinancas', col)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg>
          Importar
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => exportFinancasCSV(col, filtered, `financas_${col === 'negocio' ? 'negocio' : 'pessoais'}_${ano || 'todos'}_${mes !== '' ? MESES[parseInt(mes, 10)] : 'ano'}.csv`)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
          Exportar CSV
        </button>
      </div>
    </div>
  );
}

// ─── Despesas fixas (negócio e pessoal no mesmo formato) ───
function DespesasFixasPanel({ contexto }) {
  const data = useDash(s => s.data);
  const configData = useDash(s => s.configData);
  const openModal = useDash(s => s.openModal);
  const deleteItem = useDash(s => s.deleteItem);
  const toggleDespesaFixaAtiva = useDash(s => s.toggleDespesaFixaAtiva);
  const lancarDespesasMensais = useDash(s => s.lancarDespesasMensais);
  const setLancarDespesasAuto = useDash(s => s.setLancarDespesasAuto);
  const [open, setOpen] = useState(false);

  const isNegocio = contexto === 'negocio';
  const col = isNegocio ? 'negocio' : 'pessoal';
  const fixas = (data.despesasFixas || []).filter(d => (d.contexto === 'negocio') === isNegocio);
  const ativas = fixas.filter(d => d.ativo !== false);
  const totalMes = ativas.reduce((s, d) => s + toNumber(d.valor), 0);
  const monthKey = monthKeyOf();
  const today = localISO();
  const autoOn = isNegocio || !!configData.lancarDespesasAuto;

  const lancamentoDoMes = (d) => (data[col] || []).find(item => item.tipo === 'Despesa' &&
    ((item.despesaFixaId === d.id && item.referenciaMes === monthKey) ||
    ((item.descricao || '') === (d.descricao || '') && String(item.data || '').startsWith(monthKey))));
  const naoLancadas = ativas.filter(d => !lancamentoDoMes(d)).length;

  const currentYear = new Date().getFullYear();
  const dasItem = isNegocio ? fixas.find(d => (d.descricao || '').toUpperCase().includes('DAS')) : null;
  const dasDesatualizado = dasItem && String(dasItem.valorReajustaEm || '') !== String(currentYear) && (new Date().getMonth() === 0 || Number(dasItem.valorReajustaEm) < currentYear);

  const statusOf = (d) => {
    // O lançamento deste mês manda no status, mesmo que a despesa tenha sido pausada depois.
    const l = lancamentoDoMes(d);
    if (!l) return d.ativo === false ? { label: 'Pausada', variant: 'neutral' } : { label: 'Não lançada', variant: 'neutral' };
    if (l.cartao) return { label: 'Na fatura', variant: 'info' };
    return isLancamentoPago(l, today) ? { label: 'Paga', variant: 'success' } : { label: 'Pendente', variant: 'warning' };
  };

  return (
    <Card className="finance-pj-fixed" style={{ gap: 12, padding: '14px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>Despesas fixas {isNegocio ? 'do negócio' : 'pessoais'}</span>
          <span style={{ fontSize: 11.5, color: 'var(--text2)', background: 'var(--surface-control)', padding: '2px 10px', borderRadius: 999, fontVariantNumeric: 'tabular-nums' }}>
            {ativas.length} ativa(s) • {fmtBRL(totalMes)}/mês
          </span>
          {dasDesatualizado && (
            <button type="button" className="btn btn-sm" style={{ ...pill('var(--amber-bg)', 'var(--amber)'), border: 'none', cursor: 'pointer' }} onClick={() => openModal('despesaFixa', dasItem.id)} title="Atualize o valor do DAS deste ano">
              Atualizar valor do DAS ({currentYear})
            </button>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {!isNegocio && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: 'var(--text2)' }} title="Cria os lançamentos pendentes no início de cada mês">
              <span className="switch-label" style={{ marginBottom: 0 }}>
                <input type="checkbox" checked={!!configData.lancarDespesasAuto} onChange={e => setLancarDespesasAuto(e.target.checked)} />
                <span className="switch-slider"></span>
              </span>
              Lançar automaticamente
            </label>
          )}
          {naoLancadas > 0 && (
            <button type="button" className="btn btn-sm btn-secondary" style={{ fontSize: 11.5 }} onClick={() => lancarDespesasMensais(contexto)} title="Cria agora os lançamentos pendentes deste mês">
              Lançar {naoLancadas} deste mês
            </button>
          )}
          {fixas.length > 0 && (
            <button type="button" className="btn btn-sm btn-ghost" style={{ fontSize: 12 }} onClick={() => setOpen(v => !v)} aria-expanded={open}>
              {open ? 'Ocultar lista' : 'Ver lista'}
            </button>
          )}
          {isNegocio && !dasItem && (
            <button type="button" className="btn btn-sm btn-secondary" style={{ fontSize: 11.5, color: 'var(--amber)' }}
              onClick={() => openModal('despesaFixa', null, { contexto: 'negocio', descricao: 'DAS MEI', dia: '20', categoria: 'Impostos', valor: 75.9, valorReajustaEm: String(currentYear) })}>
              {ICONS.plus}<span>DAS do MEI</span>
            </button>
          )}
          <button type="button" className="btn btn-sm btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }} onClick={() => openModal('despesaFixa', null, { contexto })}>
            {ICONS.plus}<span>Nova despesa fixa</span>
          </button>
        </div>
      </div>
      {!autoOn && naoLancadas > 0 && (
        <div style={{ fontSize: 11.5, color: 'var(--text3)' }}>O lançamento automático está desligado: use "Lançar deste mês" ou ligue a opção acima.</div>
      )}
      {open && fixas.length > 0 && (
        <MotionSequence kind="card" className="finance-pj-fixed-grid" style={{ paddingTop: 8, borderTop: '1px solid var(--border)' }}>
          {fixas.map(df => {
            const st = statusOf(df);
            return (
              <div key={df.id} className="finance-pj-fixed-item" style={{ opacity: df.ativo === false ? 0.6 : 1 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{df.descricao}</div>
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                    Dia {df.dia || 1} • {df.categoria || '—'}{df.cartao ? ' • Cartão' : ''}
                    <Badge variant={st.variant} size="sm">{st.label}</Badge>
                    {df.ativo === false && st.label !== 'Pausada' && <Badge variant="neutral" size="sm">Pausada</Badge>}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <span style={{ fontWeight: 600, color: 'var(--red)', fontVariantNumeric: 'tabular-nums' }}>{fmtBRL(df.valor)}</span>
                  <button type="button" className="row-btn" onClick={() => toggleDespesaFixaAtiva(df.id)} title={df.ativo === false ? 'Retomar lançamentos mensais' : 'Pausar (não lançar nos próximos meses)'}>
                    {df.ativo === false
                      ? <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4" /></svg>
                      : <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>}
                  </button>
                  <button type="button" className="row-btn" onClick={() => openModal('despesaFixa', df.id)} title="Editar">{ICONS.edit}</button>
                  <button type="button" className="row-btn del" onClick={() => deleteItem('despesasFixas', df.id, df.descricao)} title="Excluir">{ICONS.trash}</button>
                </div>
              </div>
            );
          })}
        </MotionSequence>
      )}
    </Card>
  );
}

function ColumnHead({ title, tone, total, onAdd, addLabel, extraButtons, children }) {
  return (
    <div className="finance-col-head" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={`finance-col-title ${tone}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>{tone === 'green' ? <path d="m18 15-6-6-6 6" /> : <path d="m6 9 6 6 6-6" />}</svg>
            {title}
          </span>
          <button type="button" className={`btn btn-sm ${tone === 'green' ? 'btn-primary' : 'btn-danger'}`} onClick={onAdd} title={addLabel} aria-label={addLabel}>{ICONS.plus}</button>
          {extraButtons}
        </div>
        <span className={`finance-col-total ${tone}`}>{fmtBRL(total)}</span>
      </div>
      {children && <div style={{ display: 'flex', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 10, flexWrap: 'wrap' }}>{children}</div>}
    </div>
  );
}

function usePeriodState() {
  const now = new Date();
  const [ano, setAno] = useState(String(now.getFullYear()));
  const [mes, setMes] = useState(String(now.getMonth()));
  const [busca, setBusca] = useState('');
  const [viewMode, setViewMode] = useState('cols');
  return { ano, setAno, mes, setMes, busca, setBusca, viewMode, setViewMode };
}

// ═══════════════════════════ FINANÇAS DO NEGÓCIO ═══════════════════════════
export function FinancasNegocioPage() {
  const data = useDash(s => s.data);
  const configData = useDash(s => s.configData);
  const openModal = useDash(s => s.openModal);
  const deleteItem = useDash(s => s.deleteItem);
  const period = usePeriodState();
  const { ano, mes, busca, viewMode } = period;
  const [catRec, setCatRec] = useState('');
  const [tipoRec, setTipoRec] = useState('');
  const [statusRec, setStatusRec] = useState('');
  const [catDesp, setCatDesp] = useState('');
  const [statusDesp, setStatusDesp] = useState('');
  const [forecastHorizon, setForecastHorizon] = useState(6);
  const today = localISO();

  const m = useMemo(() => computePJMetrics(data.negocio, {
    ano, mes, busca, catRec, tipoRec, statusRec, catDesp, statusDesp, aliquota: configData.aliquotaImposto, today,
  }), [data.negocio, ano, mes, busca, catRec, tipoRec, statusRec, catDesp, statusDesp, configData.aliquotaImposto, today]);
  const limite = useMemo(() => computeLimiteAnual(data.negocio, ano, configData.limiteAnual), [data.negocio, ano, configData.limiteAnual]);
  const forecast = useMemo(() => computeForecast({
    projetos: data.projetos, recorrencia: data.recorrencia, negocio: data.negocio, configData, horizon: forecastHorizon,
  }), [data.projetos, data.recorrencia, data.negocio, configData, forecastHorizon]);

  const onEdit = (item) => openModal(item.tipo === 'Receita' ? 'negocioReceita' : 'negocioDespesa', item.id);
  const onDelete = (item) => deleteItem('negocio', item.id, item.descricao);
  const catsRec = [...new Set([...(configData.categoriasReceita || []), ...data.negocio.filter(x => x.tipo === 'Receita').map(x => x.categoria).filter(Boolean)])];
  const catsDesp = [...new Set([...(configData.categoriasNegocioDespesa || []), ...data.negocio.filter(x => x.tipo === 'Despesa').map(x => x.categoria).filter(Boolean)])];

  return (
    <div className="finance-pj-page">
      <div className="page-header">
        <WaveTitle className="page-title">Finanças do Negócio</WaveTitle>
        <MotionSequence className="header-metrics" role="group" aria-label="Indicadores do período">
          <HeaderMetric icon="plus" tone="var(--green)" value={m.rec} format={fmtBRL} label="Receita bruta" title={`${fmtBRL(m.recRecebido)} recebido • ${fmtBRL(m.recAReceber)} a receber`} />
          <HeaderMetric order={1} icon="shield" value={m.recLiq} format={fmtBRL} label="Receita líquida"
            title={`Após taxas do meio de pagamento e imposto de ${configData.aliquotaImposto || 0}%`} />
          <HeaderMetric order={2} icon="minus" tone="var(--red)" value={m.desp} format={fmtBRL} label="Despesas" />
          <HeaderMetric order={3} icon="activity" value={m.saldo} format={fmtBRL} label="Saldo" tone={m.saldo < 0 ? 'var(--red)' : undefined} />
        </MotionSequence>
      </div>

      <PeriodBar col="negocio" {...period} filtered={m.filtered} />

      <MotionSequence kind="card" className="finance-pj-overview">
        <Card className="finance-pj-chart" style={{ gap: 8 }}>
          <h2>Balanço do período</h2>
          <div className="finance-chart-total"><CountUp value={m.saldo} format={fmtBRL} /> <small>saldo</small></div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={m.chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fill: 'var(--text3)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip isAnimationActive={false} formatter={(v) => fmtBRL(v)} cursor={{ fill: 'var(--surface-hover)' }} contentStyle={{ background: 'var(--surface-floating)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 }} />
              <Bar isAnimationActive={false} shape={<ChartBar count={m.chartData.length} />} dataKey="rec" name="Receita" fill="var(--series-lime)" radius={[4, 4, 0, 0]} />
              <Bar isAnimationActive={false} shape={<ChartBar count={m.chartData.length} series={1} />} dataKey="desp" name="Despesa" fill="var(--series-coral)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <div className="finance-chart-key"><span style={{ '--series': 'var(--series-lime)' }}>Receita</span><span style={{ '--series': 'var(--series-coral)' }}>Despesa</span></div>
        </Card>
        <Card className="finance-pj-chart" style={{ gap: 8 }}>
          <h2>Despesas por categoria</h2>
          {m.pieData.length ? <>
            <ResponsiveContainer width="100%" height={170}>
              <PieChart>
                <Tooltip isAnimationActive={false} contentStyle={{ background: 'var(--surface-floating)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 }} formatter={(v) => fmtBRL(v)} />
                <Pie isAnimationActive={false} shape={<ChartSector count={m.pieData.length} />} data={m.pieData} cx="50%" cy="50%" innerRadius={42} outerRadius={62} paddingAngle={2} dataKey="value" stroke="none">
                  {m.pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <MotionSequence className="finance-category-key">
              {m.pieData.map((entry, index) => (
                <div key={entry.name} className="finance-chart-key">
                  <span style={{ '--series': PIE_COLORS[index % PIE_COLORS.length] }}>{entry.name}</span>
                  <strong>{fmtBRL(entry.value)}</strong>
                </div>
              ))}
            </MotionSequence>
          </> : (
            <div className="finance-category-empty">
              <span className="finance-empty-icon"><Icon name="file-text" size={24} /></span>
              <strong>Nenhuma despesa no período</strong>
              <small>Consulte outro período ou registre uma despesa.</small>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => openModal('negocioDespesa')}>Registrar despesa</button>
            </div>
          )}
        </Card>
      </MotionSequence>

      <div className="finance-pj-planning">
        <Card className="finance-pj-forecast" style={{ gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2>Previsão de faturamento</h2>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>
                Meta mensal <strong style={{ color: 'var(--text2)', fontWeight: 500 }}>{fmtBRL(forecast.metaMensal)}</strong>
                {' • '}Ticket médio (12m): <strong style={{ color: 'var(--text2)', fontWeight: 500 }}>{forecast.ticketMedio > 0 ? fmtBRL(forecast.ticketMedio) : 'sem base'}</strong>
                {forecast.sampleCount > 0 && ` (${forecast.sampleCount} proj.)`}
              </div>
            </div>
            <div style={{ display: 'inline-flex', background: 'var(--surface-control)', borderRadius: 'var(--radius-pill)', padding: 3, border: '1px solid var(--border)', gap: 2 }}>
              {[3, 6].map(h => (
                <button key={h} type="button" aria-pressed={forecastHorizon === h} onClick={() => setForecastHorizon(h)}
                  style={{ border: 'none', background: forecastHorizon === h ? 'var(--bg4)' : 'transparent', color: forecastHorizon === h ? 'var(--text)' : 'var(--text3)', fontSize: 12, fontWeight: 500, padding: '5px 12px', borderRadius: 'var(--radius-pill)', cursor: 'pointer' }}>
                  {h} meses
                </button>
              ))}
            </div>
          </div>
          <MotionSequence kind="card" className="forecast-months">
            {forecast.months.map(fm => (
              <details key={fm.monthKey} className="forecast-month">
                <summary>
                  <strong>{fm.label}</strong>
                  <span className="forecast-amount"><CountUp value={fm.garantido} format={fmtBRL} /> <small>garantidos</small></span>
                  <span className="forecast-track" aria-hidden="true"><i className="motion-meter" style={{ '--fraction': fm.pctGarantido / 100 }} /></span>
                  <span>{fm.faltaFechar > 0 ? `Faltam ${fmtBRL(fm.faltaFechar)}` : 'Meta atingida'}</span>
                </summary>
                <div className="forecast-breakdown">
                  <span>Recorrência <strong>{fmtBRL(fm.recorrenciaValor)}</strong></span>
                  <span>Projetos e avulsos <strong>{fmtBRL(fm.parcelasValor)}</strong></span>
                  {fm.faltaFechar <= 0 ? <span>100% coberto</span> : fm.projetosFaltantes > 0 && (
                    <span title="Pelo ticket médio dos projetos dos últimos 12 meses">≈ {fm.projetosFaltantes} proj. para a meta</span>
                  )}
                </div>
              </details>
            ))}
          </MotionSequence>
          {forecast.openPendingCount > 0 && (
            <div style={{ paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 12, color: 'var(--text2)' }}>
              <strong style={{ color: 'var(--amber)', fontWeight: 500 }}>Fora da previsão:</strong>{' '}
              {fmtBRL(forecast.estimadoAbertoValor)} em {forecast.openPendingCount} projeto(s) com pagamento pendente/parcial e sem receitas lançadas.
            </div>
          )}
        </Card>
        <div className="finance-pj-side">
          <Card className="finance-pj-mei" style={{ gap: 10 }}>
            <div className="finance-limit-heading">
              <h2>Limite anual {configData.tipoEmpresa || 'MEI'} ({limite.year})</h2>
              <Badge variant={limite.pct >= 100 ? 'danger' : limite.alerta ? 'warning' : 'neutral'} emphasis={limite.alerta} dot={false}>
                {limite.alerta && 'Atenção · '}{limite.pct.toFixed(1)}% do teto
              </Badge>
            </div>
            <div className="finance-chart-total">{fmtBRL(limite.usado)} <small>lançados de {fmtBRL(limite.limite)}</small></div>
            <div style={{ height: 6, background: 'var(--surface-control)', borderRadius: 999, overflow: 'hidden' }}>
              <div className="motion-meter" style={{ height: '100%', '--fraction': limite.pct / 100, background: limite.pct >= 100 ? 'var(--red)' : limite.pct >= 80 ? 'var(--amber)' : 'var(--green)', borderRadius: 999 }} />
            </div>
          </Card>
          <DespesasFixasPanel contexto="negocio" />
        </div>
      </div>

      <div className="finance-pj-section-heading"><h2>Lançamentos</h2><span>Movimentações do período selecionado</span></div>
      {viewMode === 'cols' ? (
        <div className="finance-cols">
          <MotionSequence kind="card" className="finance-col">
            <ColumnHead title="Receitas" tone="green" total={m.rec} onAdd={() => openModal('negocioReceita')} addLabel="Nova receita">
              <span style={pill('var(--green-bg)', 'var(--green)')}>{m.countRecebido} recebida(s) • {fmtBRL(m.recRecebido)}</span>
              <span style={pill('var(--amber-bg)', 'var(--amber)')}>{m.countAReceber} a receber • {fmtBRL(m.recAReceber)}</span>
            </ColumnHead>
            <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select className="filter-select" style={{ flex: 1, minWidth: 110 }} aria-label="Tipo de receita" value={tipoRec} onChange={e => setTipoRec(e.target.value)}>
                <option value="">Todos os tipos</option><option value="Projeto">Projeto</option><option value="Recorrência">Recorrência</option><option value="Avulso">Avulso</option>
              </select>
              <select className="filter-select" style={{ flex: 1, minWidth: 110 }} aria-label="Status da receita" value={statusRec} onChange={e => setStatusRec(e.target.value)}>
                <option value="">Recebidas e a receber</option><option value="recebido">Recebidas</option><option value="areceber">A receber</option>
              </select>
              <select className="filter-select" style={{ flex: 1, minWidth: 110 }} aria-label="Categoria de receita" value={catRec} onChange={e => setCatRec(e.target.value)}>
                <option value="">Todas as categorias</option>{catsRec.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <FinanceColList list={m.receitas} col="negocio" showNf onEdit={onEdit} onDelete={onDelete} />
          </MotionSequence>
          <MotionSequence kind="card" className="finance-col">
            <ColumnHead title="Despesas" tone="red" total={m.desp} onAdd={() => openModal('negocioDespesa')} addLabel="Nova despesa">
              <span style={pill('var(--green-bg)', 'var(--green)')}>{m.despPagas} paga(s)</span>
              <span style={pill('var(--amber-bg)', 'var(--amber)')}>{m.despPendentes} pendente(s)</span>
            </ColumnHead>
            <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select className="filter-select" style={{ flex: 1, minWidth: 110 }} aria-label="Status da despesa" value={statusDesp} onChange={e => setStatusDesp(e.target.value)}>
                <option value="">Pagas e pendentes</option><option value="pago">Pagas</option><option value="pendente">Pendentes</option>
              </select>
              <select className="filter-select" style={{ flex: 1, minWidth: 110 }} aria-label="Categoria de despesa" value={catDesp} onChange={e => setCatDesp(e.target.value)}>
                <option value="">Todas as categorias</option>{catsDesp.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <FinanceColList list={m.despesas} col="negocio" onEdit={onEdit} onDelete={onDelete} />
          </MotionSequence>
        </div>
      ) : (
        <ExtratoTable list={[...m.receitas, ...m.despesas].sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')))} col="negocio" showNf onEdit={onEdit} onDelete={onDelete} />
      )}
    </div>
  );
}

// ═══════════════════════════ FINANÇAS PESSOAIS ═══════════════════════════
export function FinancasPessoaisPage() {
  const data = useDash(s => s.data);
  const configData = useDash(s => s.configData);
  const openModal = useDash(s => s.openModal);
  const deleteItem = useDash(s => s.deleteItem);
  const saveMetaInvestimento = useDash(s => s.saveMetaInvestimento);
  const setConfigFlag = useDash(s => s.setConfigFlag);
  const contarNegocio = configData.pfContarNegocio !== false;
  const period = usePeriodState();
  const { ano, mes, busca, viewMode } = period;
  const [catRec, setCatRec] = useState('');
  const [catDesp, setCatDesp] = useState('');
  const [tipoDesp, setTipoDesp] = useState('');
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaInput, setMetaInput] = useState('');
  const today = localISO();

  const m = useMemo(() => computePFMetrics(data.pessoal, {
    ano, mes, busca, catRec, catDesp, tipoDesp, today, negocio: contarNegocio ? data.negocio : null,
  }), [data.pessoal, data.negocio, contarNegocio, ano, mes, busca, catRec, catDesp, tipoDesp, today]);

  const metaMensal = toNumber(configData.metaInvestimento) || 1500;
  const metaPeriodo = metaInvestimentoDoPeriodo(metaMensal, mes);
  const pctMeta = metaPeriodo > 0 ? Math.min((m.totalInvestido / metaPeriodo) * 100, 100) : 0;
  const hasReceitas = m.receitas.length > 0 || data.pessoal.some(x => x.tipo === 'Receita');

  const onEdit = (item) => openModal(item.tipo === 'Receita' ? 'pessoalReceita' : item.investimento ? 'pessoalInvestimento' : 'pessoalDespesa', item.id);
  const onDelete = (item) => deleteItem('pessoal', item.id, item.descricao);
  const handleSaveMeta = async () => {
    await saveMetaInvestimento(parseFloat(metaInput) || 0);
    setEditingMeta(false);
  };

  const despesasCol = (
    <MotionSequence kind="card" className="finance-col">
      <ColumnHead title="Despesas" tone="red" total={m.desp} onAdd={() => openModal('pessoalDespesa')} addLabel="Nova despesa"
        extraButtons={
          <button type="button" className="btn btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(245,158,11,0.12)', color: 'var(--amber)', border: '1px solid rgba(245,158,11,0.2)', fontWeight: 600 }} onClick={() => openModal('pessoalInvestimento')} title="Novo investimento">
            {ICONS.invest}Investir
          </button>
        }>
        <span style={pill('var(--green-bg)', 'var(--green)')}>{m.despPagas} paga(s)</span>
        <span style={pill('var(--amber-bg)', 'var(--amber)')}>{m.despPendentes} pendente(s)</span>
        {m.cartao > 0 && <span style={pill('var(--blue-bg)', 'var(--blue)')}>Cartão {fmtBRL(m.cartao)}</span>}
      </ColumnHead>
      <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <select className="filter-select" style={{ flex: 1, minWidth: 110 }} aria-label="Tipo de despesa" value={tipoDesp} onChange={e => setTipoDesp(e.target.value)}>
          <option value="">Todos os tipos</option><option value="comum">Avulsa</option><option value="fixa">Fixa</option><option value="cartao">Cartão de crédito</option><option value="investimento">Investimento</option>
        </select>
        <select className="filter-select" style={{ flex: 1, minWidth: 110 }} aria-label="Categoria de despesa" value={catDesp} onChange={e => setCatDesp(e.target.value)}>
          <option value="">Todas as categorias</option>{(configData.categoriasPessoal || []).map(c => <option key={c}>{c}</option>)}
        </select>
      </div>
      <FinanceColList list={m.despesas} col="pessoal" onEdit={onEdit} onDelete={onDelete} />
    </MotionSequence>
  );

  return (
    <div className="finance-pf-page">
      <div className="page-header">
        <div><span className="finance-pf-eyebrow">Gestão financeira • PF</span><WaveTitle className="page-title">Finanças Pessoais</WaveTitle><p className="finance-pf-description">Despesas, investimentos e entradas pessoais.</p></div>
      </div>

      <PeriodBar col="pessoal" {...period} filtered={m.filtered} />

      <MotionSequence className="finance-pf-kpis" role="group" aria-label="Indicadores pessoais do período">
        <Card className="finance-pf-goal">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="summary-card-label" style={{ margin: 0 }}>Entradas</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text3)', cursor: 'pointer' }} title="Soma o que entrou no negócio (receitas recebidas, valor líquido) menos as despesas do negócio">
              <input type="checkbox" checked={contarNegocio} onChange={e => setConfigFlag('pfContarNegocio', e.target.checked)} />
              Contar negócio
            </label>
          </div>
          <span className="summary-card-val" style={{ color: 'var(--green)' }}><CountUp value={m.entradas} format={fmtBRL} /></span>
          <span style={{ fontSize: 11, color: 'var(--text3)' }}>
            {contarNegocio
              ? <>Negócio {fmtBRL(m.negocioResultado)} <span title="Receitas recebidas (líquido) menos despesas do negócio">({fmtBRL(m.negocioRecebido)} − {fmtBRL(m.negocioDespesas)})</span>{m.rec > 0 && <> · pessoais {fmtBRL(m.rec)}</>}</>
              : 'Só receitas pessoais do período'}
          </span>
        </Card>
        <HeaderMetric order={1} icon="activity" label="Saldo" value={m.saldo} format={fmtBRL} description="Entradas − despesas − investimentos" tone={m.saldo < 0 ? 'var(--red)' : undefined} />
        <HeaderMetric order={2} icon="minus" tone="var(--red)" label="Despesas" value={m.desp} format={fmtBRL} description="Consumo, sem investimentos" />
        <Card className="finance-pf-goal">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="summary-card-label" style={{ margin: 0 }}>Meta de investimento {mes === '' ? 'do ano' : 'do mês'}</span>
            {editingMeta ? (
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn btn-xs btn-primary" onClick={handleSaveMeta} style={{ padding: '2px 6px', fontSize: 10 }}>Salvar</button>
                <button type="button" className="btn btn-xs btn-secondary" onClick={() => setEditingMeta(false)} style={{ padding: '2px 6px', fontSize: 10 }}>Cancelar</button>
              </div>
            ) : (
              <button type="button" className="row-btn" onClick={() => { setMetaInput(String(metaMensal)); setEditingMeta(true); }} title="Ajustar meta mensal">{ICONS.edit}</button>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="summary-card-val"><CountUp value={m.totalInvestido} format={fmtBRL} order={3} /></span>
            <span style={{ fontSize: 11, color: 'var(--text3)' }}>
              de {editingMeta ? (
                <span style={{ display: 'inline-block', verticalAlign: 'middle' }}>
                  <NumberStepper mode="currency" value={metaInput} onChange={setMetaInput} style={{ width: 120, height: 26, fontSize: 11, display: 'inline-flex' }} className="form-input" />
                  <span> /mês</span>
                </span>
              ) : fmtBRL(metaPeriodo)}
            </span>
          </div>
          <div style={{ marginTop: 4 }}>
            <div style={{ height: 6, background: 'var(--bg3)', borderRadius: 3, overflow: 'hidden' }}>
              <div className="motion-meter" style={{ height: '100%', '--fraction': pctMeta / 100, background: 'var(--amber)', borderRadius: 3 }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text3)', marginTop: 4 }}>
              <span>{pctMeta.toFixed(0)}% da meta</span>
              <span>{fmtBRL(Math.max(0, metaPeriodo - m.totalInvestido))} restante</span>
            </div>
          </div>
        </Card>
      </MotionSequence>

      <DespesasFixasPanel contexto="pessoal" />

      <div className="finance-pf-section-heading"><h2>Lançamentos</h2><span>Movimentações do período selecionado</span></div>
      {viewMode === 'cols' ? (
        <div className="finance-cols">
          {despesasCol}
          <MotionSequence kind="card" className="finance-col">
            <ColumnHead title="Entradas" tone="green" total={m.rec} onAdd={() => openModal('pessoalReceita')} addLabel="Nova entrada" />
            {hasReceitas && (
              <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8 }}>
                <select className="filter-select" style={{ flex: 1 }} aria-label="Categoria de entrada" value={catRec} onChange={e => setCatRec(e.target.value)}>
                  <option value="">Todas as categorias</option>{(configData.categoriasReceita || []).map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            )}
            <FinanceColList list={m.receitas} col="pessoal" onEdit={onEdit} onDelete={onDelete} />
          </MotionSequence>
        </div>
      ) : (
        <ExtratoTable list={[...m.receitas, ...m.despesas].sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')))} col="pessoal" onEdit={onEdit} onDelete={onDelete} />
      )}
    </div>
  );
}
