import MotionSequence from '../components/ui/MotionSequence';
import CountUp from '../components/ui/CountUp';
import WaveTitle from '../components/ui/WaveTitle';
import OverlayPresence from '../components/ui/OverlayPresence';
import MotionLayer from '../components/ui/MotionLayer';
import HeaderMetric from '../components/ui/HeaderMetric';
import { useState, useMemo, useRef } from 'react';
import { useDash, sortData, fmtBRL, getRecorrenciaVencimento } from '../store/useStore';
import { isRecorrenciaDueInCompetencia, findRecorrenciaPagamentos, computeMRR, diffDaysLocal, isRecorrenciaAtiva } from '../utils/financeUtils';
import { Badge } from '../components/ui/Badge';
import { useDialogFocus } from '../components/ui/useDialogFocus';
import { Skeleton } from '../components/ui/Skeleton';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/Table';
import CustomSelect from '../components/CustomSelect';
import { formatMinutes, getMesAtualKey, formatMesAnoLabel, navegarMes, calcularConsumoMes } from '../utils/timeUtils';
import { maskCpfCnpjInput } from '../components/modals/ClienteForm';
import './RecorrenciaPage.css';

function resolveDescricaoNf(rec, competenciaKey) {
  const [ano = '', mes = ''] = (competenciaKey || '').split('-');
  const competenciaFmt = mes && ano ? `${mes}/${ano}` : competenciaKey;
  const plano = rec?.plano || 'Serviços prestados';
  const template = (rec?.descricaoNf || '').trim() || '{plano} — {competencia}';
  return template
    .replace(/\{plano\}/gi, plano)
    .replace(/\{mes\}/gi, mes)
    .replace(/\{ano\}/gi, ano)
    .replace(/\{competencia\}/gi, competenciaFmt);
}

export default function RecorrenciaPage() {
  const data = useDash(s => s.data);
  const configData = useDash(s => s.configData);
  const openModal = useDash(s => s.openModal);
  const deleteItem = useDash(s => s.deleteItem);
  const selectedItems = useDash(s => s.selectedItems);
  const toggleSelect = useDash(s => s.toggleSelect);
  const selectAll = useDash(s => s.selectAll);
  const updateRecorrenciaCompetenciaNf = useDash(s => s.updateRecorrenciaCompetenciaNf);
  const toast = useDash(s => s.toast);

  const mesAtual = getMesAtualKey();
  const [mesSelecionado, setMesSelecionado] = useState(mesAtual);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Ativo');
  const [sort, setSort] = useState('criadoDesc');
  const [mostrarForaRenovacao, setMostrarForaRenovacao] = useState(false);
  const [nfPopoverId, setNfPopoverId] = useState(null);

  const clientByRec = useMemo(() => {
    const map = {};
    for (const r of (data.recorrencia || [])) {
      const cli = (data.clientes || []).find(c =>
        (r.clienteId && c.id === r.clienteId) ||
        (r.cliente && (c.nome || '').trim().toLowerCase() === r.cliente.trim().toLowerCase())
      );
      if (cli) map[r.id] = cli;
    }
    return map;
  }, [data.recorrencia, data.clientes]);

  const { list, allIds, totalMensal, totalAnual, ativosCount, clientesCount, resumoMes } = useMemo(() => {
    const searchNorm = search.trim().toLowerCase();

    let filtered = (data.recorrencia || []).filter(r => {
      // Contratos ativos aparecem só nas competências em que cobram (início, trimestral/semestral/anual).
      if (!mostrarForaRenovacao && isRecorrenciaAtiva(r) && !isRecorrenciaDueInCompetencia(r, mesSelecionado)) return false;
      if (searchNorm) {
        const cli = clientByRec[r.id];
        const docStr = (cli?.cpfCnpj || cli?.cnpjCpf || '').toLowerCase();
        const match =
          (r.cliente || '').toLowerCase().includes(searchNorm) ||
          (r.plano || '').toLowerCase().includes(searchNorm) ||
          docStr.includes(searchNorm);
        if (!match) return false;
      }
      return status ? r.status === status : true;
    });
    filtered = sortData(filtered, sort);

    const activeItems = (data.recorrencia || []).filter(isRecorrenciaAtiva);
    // MRR: valor mensal equivalente (trimestral ÷ 3, semestral ÷ 6, anual ÷ 12) — mesma regra do Dashboard.
    const mrr = computeMRR(activeItems);
    const clientes = new Set(activeItems.map(r => r.clienteId || (r.cliente || '').trim().toLowerCase()).filter(Boolean));

    // Resumo da competência: só contratos que cobram neste mês.
    const baseResumo = filtered.filter(r => isRecorrenciaDueInCompetencia(r, mesSelecionado));
    let nfsEmitidas = 0;
    let pagas = 0;
    let aReceber = 0;

    for (const r of baseResumo) {
      if (r.competencias?.[mesSelecionado]?.nfEmitida) nfsEmitidas++;
      if (findRecorrenciaPagamentos(r, mesSelecionado, data.negocio).length) pagas++;
      else aReceber += Number(r.valor || 0);
    }

    return {
      list: filtered,
      allIds: filtered.map(x => x.id).join(','),
      totalMensal: mrr,
      totalAnual: mrr * 12,
      ativosCount: activeItems.length,
      clientesCount: clientes.size,
      resumoMes: {
        total: baseResumo.length,
        nfsEmitidas,
        pagas,
        aReceber,
      },
    };
  }, [data.recorrencia, data.negocio, clientByRec, search, status, sort, mesSelecionado, mostrarForaRenovacao]);

  const getProxVencimento = (r) => getRecorrenciaVencimento(r, data.negocio);
  const diffDays = (d) => d ? diffDaysLocal(d) : null;
  const fmtVenc = (d) => d ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '-';

  const copyText = (val, label) => {
    if (!val || val === '—') return toast(`Nenhum ${label} para copiar`, 'warning');
    navigator.clipboard.writeText(String(val));
    toast(`${label} copiado!`);
  };

  const activePopoverRec = nfPopoverId ? (data.recorrencia || []).find(r => r.id === nfPopoverId) : null;
  const nfDialogRef = useRef(null);
  useDialogFocus(!!activePopoverRec, nfDialogRef, () => setNfPopoverId(null));
  const loading = useDash(s => s.loading);
  const totalContractsCount = (data.recorrencia || []).length;

  return (
    <div className="recorrencia-page">
      <div className="page-header recorrencia-header">
        <div className="recorrencia-title-group">
          <WaveTitle className="page-title">Recorrência</WaveTitle>
          <p className="recorrencia-description">
            Contratos, recebimentos de cada mês e controle de NFS-e.
          </p>
        </div>

        <MotionSequence className="header-metrics" role="group" aria-label="Indicadores dos contratos">
          <HeaderMetric icon="repeat" value={totalMensal} format={fmtBRL} label="MRR (por mês)" title="Valor mensal equivalente: trimestrais ÷ 3, semestrais ÷ 6, anuais ÷ 12" />
          <HeaderMetric order={1} icon="users" value={ativosCount} label="Contratos ativos" title={`${clientesCount} cliente(s) distintos`} />
          <HeaderMetric order={2} icon="briefcase" value={totalAnual} format={fmtBRL} label="ARR (MRR × 12)" />
        </MotionSequence>
        <div className="page-actions">
          <button className="btn btn-primary desktop-only" onClick={() => openModal('recorrencia')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
            Nova Recorrência
          </button>
          <button className="btn-icon mobile-only btn-icon-accent" onClick={() => openModal('recorrencia')} title="Nova Recorrência">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
      </div>

      <section className="recorrencia-workspace" aria-label="Contratos recorrentes">
        {/* Barra de resumo do mês selecionado */}
        <div className="recorrencia-summary-bar">
          <div className="recorrencia-summary-metrics">
            <div className="recorrencia-competencia-pill" role="group" aria-label="Seletor de competência">
              <button
                type="button"
                className="btn-icon recorrencia-competencia-nav"
                onClick={() => setMesSelecionado(prev => navegarMes(prev, -1))}
                title="Mês anterior"
                aria-label="Mês anterior"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <span className="recorrencia-competencia-label">
                {formatMesAnoLabel(mesSelecionado)}
              </span>
              <button
                type="button"
                className="btn-icon recorrencia-competencia-nav"
                onClick={() => setMesSelecionado(prev => navegarMes(prev, 1))}
                title="Próximo mês"
                aria-label="Próximo mês"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><path d="M9 18l6-6-6-6"/></svg>
              </button>
              {mesSelecionado !== mesAtual && (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary recorrencia-mes-atual-btn"
                  onClick={() => setMesSelecionado(mesAtual)}
                >
                  Mês atual
                </button>
              )}
            </div>
            <span className="recorrencia-summary-chip">
              <strong style={{ color: resumoMes.nfsEmitidas === resumoMes.total && resumoMes.total > 0 ? 'var(--green)' : 'var(--text)' }}>
                <CountUp value={resumoMes.nfsEmitidas} /> de {resumoMes.total}
              </strong>{' '}
              NFs emitidas
            </span>
            <span className="recorrencia-summary-chip">
              <strong style={{ color: resumoMes.pagas === resumoMes.total && resumoMes.total > 0 ? 'var(--green)' : 'var(--text)' }}>
                <CountUp value={resumoMes.pagas} order={1} /> de {resumoMes.total}
              </strong>{' '}
              pagas
            </span>
            <span className="recorrencia-summary-chip">
              <strong style={{ color: resumoMes.aReceber > 0 ? 'var(--amber)' : 'var(--green)' }}>
                <CountUp value={resumoMes.aReceber} format={fmtBRL} order={2} />
              </strong>{' '}
              a receber
            </span>
          </div>

          <label className="recorrencia-toggle-pill">
            <input
              type="checkbox"
              checked={mostrarForaRenovacao}
              onChange={e => setMostrarForaRenovacao(e.target.checked)}
            />
            <span>Mostrar contratos que não cobram neste mês</span>
          </label>
        </div>

        <div className="recorrencia-toolbar-heading">
          <h2>Contratos <span className="recorrencia-count"><CountUp value={list.length} /></span></h2>
          <span role="status">
            {loading && !totalContractsCount
              ? 'Carregando contratos...'
              : `${list.length} de ${totalContractsCount} contratos`}
          </span>
        </div>

        <div className="filters recorrencia-filters">
          <div className="search-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input
              className="filter-input"
              aria-label="Buscar cliente, plano ou CPF/CNPJ"
              placeholder="Buscar cliente, plano ou CPF/CNPJ..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <CustomSelect
            variant="filter"
            ariaLabel="Status"
            value={status}
            onChange={e => setStatus(e.target.value)}
            placeholder="Todos os status"
            options={[
              { value: '', label: 'Todos os status' },
              { value: 'Ativo', label: 'Ativos' },
              { value: 'Inativo', label: 'Inativos' }
            ]}
          />
          <CustomSelect
            variant="filter"
            ariaLabel="Ordenar contratos"
            value={sort}
            onChange={e => setSort(e.target.value)}
            options={[
              { value: 'criadoDesc', label: 'Mais recentes' },
              { value: 'nomeAz', label: 'Nome A-Z' },
              { value: 'valorDesc', label: 'Maior valor' },
              { value: 'valorAsc', label: 'Menor valor' },
              { value: 'vencimento', label: 'Próx. vencimento' }
            ]}
          />
        </div>

        {loading && !totalContractsCount ? (
          <div className="recorrencia-loading" role="status" aria-label="Carregando contratos" aria-busy="true">
            <Skeleton height={54} count={6} />
          </div>
        ) : (
          <Table className="recorrencia-table" aria-label="Contratos recorrentes">
            <TableHeader>
              <tr>
                <TableHead>
                  <input
                    type="checkbox"
                    aria-label="Selecionar todos os contratos da competência"
                    onChange={() => selectAll('recorrencia', allIds)}
                    checked={list.length > 0 && list.every(r => selectedItems.includes(r.id))}
                  />
                </TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>CPF / CNPJ</TableHead>
                <TableHead>Plano / Descrição</TableHead>
                <TableHead style={{ textAlign: 'right' }}>Valor</TableHead>
                <TableHead>Próx. Vencimento</TableHead>
                <TableHead>Pago ({mesSelecionado.slice(5, 7)}/{mesSelecionado.slice(0, 4)})</TableHead>
                <TableHead>NF ({mesSelecionado.slice(5, 7)}/{mesSelecionado.slice(0, 4)})</TableHead>
                <TableHead>Método</TableHead>
                <TableHead>Status</TableHead>
                <TableHead style={{ textAlign: 'right' }}>Ações</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {!list.length ? (
                <tr>
                  <td colSpan={11}>
                    <div className="recorrencia-empty" role="status">
                      <span className="recorrencia-empty-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" style={{ width: 22, height: 22 }}>
                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                        </svg>
                      </span>
                      <h3>Nenhum contrato para esta competência</h3>
                      <p>
                        {totalContractsCount === 0
                          ? 'Cadastre seu primeiro contrato recorrente para acompanhar mensalidades e NFS-e.'
                          : 'Ajuste os filtros, a competência selecionada ou marque a exibição fora do mês de renovação.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                list.map(r => {
                  const cli = clientByRec[r.id];
                  const rawDoc = cli?.cpfCnpj || cli?.cnpjCpf || '';
                  const formattedDoc = rawDoc ? maskCpfCnpjInput(rawDoc) : '';
                  const pagamentos = findRecorrenciaPagamentos(r, mesSelecionado, data.negocio);
                  const isPaid = pagamentos.length > 0;
                  const isDue = isRecorrenciaDueInCompetencia(r, mesSelecionado);
                  // Cobrança atrasada de um mês anterior: o "Pagar" quita primeiro a competência mais antiga.
                  const vencAberto = getProxVencimento(r);
                  const compAtrasada = vencAberto ? `${vencAberto.getFullYear()}-${String(vencAberto.getMonth() + 1).padStart(2, '0')}` : null;
                  const pagarComp = compAtrasada && compAtrasada < mesSelecionado ? compAtrasada : mesSelecionado;
                  const compNf = r.competencias?.[mesSelecionado] || { nfEmitida: false };
                  const isSelected = selectedItems.includes(r.id);

                  return (
                    <TableRow key={r.id} active={isSelected} className="row-in">
                      <TableCell>
                        <input
                          type="checkbox"
                          aria-label={`Selecionar ${r.cliente || 'contrato'}`}
                          checked={isSelected}
                          onChange={() => toggleSelect('recorrencia', r.id)}
                        />
                      </TableCell>
                      <TableCell
                        className="recorrencia-col-cliente"
                        onClick={() => openModal('recorrencia', r.id)}
                      >
                        <div className="recorrencia-client-cell">
                          <span className="recorrencia-client-avatar" aria-hidden="true">
                            {(r.cliente || '?').trim()[0]?.toUpperCase() || '?'}
                          </span>
                          <div className="recorrencia-client-info">
                            <button
                              type="button"
                              className="recorrencia-client-name"
                              onClick={e => { e.stopPropagation(); openModal('recorrencia', r.id); }}
                            >
                              {r.cliente || '-'}
                            </button>
                            <div className="recorrencia-client-badges">
                              {r.periodicidade && r.periodicidade !== 'Mensal' && (
                                <span className="recorrencia-period-chip">
                                  {r.periodicidade}
                                </span>
                              )}
                              {(() => {
                                // Só o lembrete de reajuste; a próxima cobrança já aparece em "Próx. Vencimento".
                                const targetDate = r.reajusteEm || '';
                                if (!targetDate || r.status !== 'Ativo') return null;
                                const dTarget = new Date(targetDate + 'T12:00:00');
                                const days = diffDays(dTarget);
                                if (days === null || days > 30 || days < -15) return null;
                                return (
                                  <span
                                    className={`recorrencia-reajuste-chip ${days <= 0 ? 'is-overdue' : 'is-soon'}`}
                                    title={`Data de reajuste/renovação: ${targetDate.split('-').reverse().join('/')}`}
                                  >
                                    {days < 0 ? `reajuste há ${Math.abs(days)}d` : days === 0 ? 'reajuste hoje' : `reajuste em ${days}d`}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {formattedDoc ? (
                          <div className="recorrencia-doc-wrap">
                            <span className="recorrencia-doc-text">
                              {formattedDoc}
                            </span>
                            <button
                              type="button"
                              className="row-btn recorrencia-copy-btn"
                              title="Copiar CPF/CNPJ"
                              onClick={() => copyText(formattedDoc, 'CPF/CNPJ')}
                            >
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 12, height: 12 }}>
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                              </svg>
                            </button>
                          </div>
                        ) : (
                          <div className="recorrencia-doc-empty">
                            <span>—</span>
                            <button
                              type="button"
                              className="recorrencia-doc-register"
                              onClick={() => {
                                if (cli?.id) openModal('cliente', cli.id);
                                else openModal('cliente');
                              }}
                            >
                              cadastrar
                            </button>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="recorrencia-plano-stack">
                          <span className="recorrencia-plano-name">{r.plano || '-'}</span>
                          {(() => {
                            const consumo = calcularConsumoMes(r.atividades, mesSelecionado, r.limiteHoras);
                            if (consumo.totalMinutos === 0) return null;
                            const excedido = consumo.excedeu;
                            const cor = excedido ? 'var(--red)' : consumo.percentual >= 80 ? 'var(--amber)' : 'var(--text2)';
                            return (
                              <div
                                className={`manutencao-badge ${excedido ? 'manutencao-badge-excedido' : ''}`}
                                style={{ color: cor }}
                                title={`Manutenção ${mesSelecionado}: ${formatMinutes(consumo.totalMinutos)}${consumo.limiteMinutos ? ` de ${formatMinutes(consumo.limiteMinutos)}` : ''}`}
                              >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 11, height: 11 }}>
                                  <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                                </svg>
                                <span>{formatMinutes(consumo.totalMinutos)}{consumo.limiteMinutos ? ` / ${formatMinutes(consumo.limiteMinutos)}` : ''}</span>
                                {consumo.limiteMinutos && (
                                  <div className="manutencao-badge-track">
                                    <div
                                      className="manutencao-badge-fill"
                                      style={{ width: `${Math.min(consumo.percentual, 100)}%`, background: cor }}
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </TableCell>
                      <TableCell align="right" className="recorrencia-col-valor">
                        <span className="recorrencia-valor-amount">{fmtBRL(r.valor)}</span>
                      </TableCell>
                      <TableCell>
                        {(() => {
                          if (r.status !== 'Ativo') return <span className="recorrencia-muted">—</span>;
                          const vd = getProxVencimento(r);
                          const diff = diffDays(vd);
                          const urgent = diff !== null && diff <= 7;
                          return (
                            <div className="recorrencia-venc-wrap">
                              <span className="recorrencia-venc-date">{fmtVenc(vd)}</span>
                              {urgent && (
                                <span
                                  className={`recorrencia-venc-chip ${diff <= 0 ? 'is-overdue' : 'is-soon'}`}
                                >
                                  {diff < 0 ? `venceu há ${Math.abs(diff)}d` : diff === 0 ? 'hoje' : `${diff}d`}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell>
                        {isPaid ? (
                          <button
                            type="button"
                            className="recorrencia-pay-pill is-paid"
                            style={{ border: 'none', cursor: 'pointer', font: 'inherit' }}
                            onClick={() => openModal('negocioReceita', pagamentos[0].id)}
                            title="Abrir o recebimento (dá para corrigir ou desfazer o pagamento)"
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ width: 11, height: 11 }}>
                              <path d="m20 6-11 11-5-5" />
                            </svg>
                            <span>Pago</span>
                          </button>
                        ) : !isDue ? (
                          <span className="recorrencia-muted" title="Este contrato não cobra nesta competência">Fora do ciclo</span>
                        ) : (
                          <span className="recorrencia-pay-pill is-pending">
                            Pendente
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="recorrencia-nf-cell">
                          <label className={`recorrencia-nf-check ${compNf.nfEmitida ? 'is-issued' : 'is-pending'}`}>
                            <input
                              type="checkbox"
                              checked={!!compNf.nfEmitida}
                              onChange={e => updateRecorrenciaCompetenciaNf(r.id, mesSelecionado, { nfEmitida: e.target.checked })}
                            />
                            <span>{compNf.nfEmitida ? 'Emitida' : 'Pendente'}</span>
                          </label>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="recorrencia-metodo-pill">{r.metodoPagamento || 'PIX'}</span>
                      </TableCell>
                      <TableCell>
                        <Badge status={r.status || 'Ativo'} size="sm" />
                      </TableCell>
                      <TableCell align="right">
                        <div className="row-actions recorrencia-row-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary recorrencia-action-pill"
                            onClick={() => setNfPopoverId(nfPopoverId === r.id ? null : r.id)}
                            title="Ver e copiar dados para emissão da NFS-e"
                          >
                            Dados da NF
                          </button>
                          {((isDue && !isPaid) || pagarComp !== mesSelecionado) && r.status === 'Ativo' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-secondary recorrencia-action-pill is-pay"
                              onClick={() => openModal('pagarRecorrencia', r.id, { competencia: pagarComp })}
                              title={pagarComp !== mesSelecionado ? `Há cobrança em aberto de ${pagarComp.slice(5, 7)}/${pagarComp.slice(0, 4)}: registra primeiro esse mês` : 'Registrar Pagamento'}
                            >
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 11, height: 11 }}><path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>
                              {pagarComp !== mesSelecionado ? `Pagar ${pagarComp.slice(5, 7)}/${pagarComp.slice(2, 4)}` : 'Pagar'}
                            </button>
                          )}
                          <button className="row-btn recorrencia-icon-btn" onClick={() => openModal('recorrencia', r.id)} title="Editar">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4z"/></svg>
                          </button>
                          <button className="row-btn del recorrencia-icon-btn" onClick={() => deleteItem('recorrencia', r.id, r.cliente)} title="Excluir">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Modal / Popover "Dados da NF" (NFS-e nacional) */}
      <OverlayPresence identity={activePopoverRec?.id}>
      {activePopoverRec && (() => {
        const cli = clientByRec[activePopoverRec.id];
        const rawDoc = (cli?.cpfCnpj || cli?.cnpjCpf || '').replace(/\D/g, '');
        const formattedDoc = rawDoc ? maskCpfCnpjInput(rawDoc) : '—';
        const nomeTomador = cli?.razaoSocial || activePopoverRec.cliente || '—';
        const codigoServico = activePopoverRec.codigoServicoNf || configData?.codigoServicoNfPadrao || '—';
        const descricao = resolveDescricaoNf(activePopoverRec, mesSelecionado);
        const valorFormatado = fmtBRL(activePopoverRec.valor);
        const valorNumerico = Number(activePopoverRec.valor || 0).toFixed(2).replace('.', ',');
        const compNf = activePopoverRec.competencias?.[mesSelecionado] || { nfEmitida: false, nfEmitidaEm: null };
        const competenciaFmt = `${mesSelecionado.slice(5, 7)}/${mesSelecionado.slice(0, 4)}`;
        const formatNfDate = (isoOrDateStr) => {
          if (!isoOrDateStr) return '';
          if (typeof isoOrDateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoOrDateStr)) {
            const [y, m, d] = isoOrDateStr.split('-');
            return `${d}/${m}/${y}`;
          }
          const d = new Date(isoOrDateStr);
          if (isNaN(d.getTime())) return '';
          return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        };
        const formattedEmitidaDate = formatNfDate(compNf.nfEmitidaEm);

        const copyAllText = [
          `Cliente: ${nomeTomador}`,
          `CPF/CNPJ: ${rawDoc || '—'}${formattedDoc !== '—' ? ` (${formattedDoc})` : ''}`,
          `Código do serviço: ${codigoServico}`,
          `Descrição: ${descricao}`,
          `Valor: ${valorFormatado}`,
        ].join('\n');

        return (
          <MotionLayer kind="scrim"
            className="modal-overlay recorrencia-nf-overlay open"
            style={{ zIndex: 1100 }}
            onClick={e => { if (e.target === e.currentTarget) setNfPopoverId(null); }}
          >
            <MotionLayer
              ref={nfDialogRef}
              className="modal recorrencia-nf-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Dados da NF — ${activePopoverRec.cliente} (${competenciaFmt})`}
            >
              <div className="modal-header">
                <div className="modal-title">
                  Dados da NF — {activePopoverRec.cliente} ({competenciaFmt})
                </div>
                <button className="modal-close" onClick={() => setNfPopoverId(null)} title="Fechar modal">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
              </div>

              <div className="modal-body recorrencia-nf-modal-body">
                {/* Contexto da Competência e Status de Emissão */}
                <div className="nf-modal-context-card">
                  <div className="nf-modal-context-left">
                    <span className="nf-modal-context-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 15, height: 15 }}>
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <polyline points="14 2 14 8 20 8"/>
                        <line x1="16" y1="13" x2="8" y2="13"/>
                        <line x1="16" y1="17" x2="8" y2="17"/>
                      </svg>
                    </span>
                    <div className="nf-modal-context-info">
                      <div className="nf-modal-context-title-row">
                        <strong className="nf-modal-context-cliente">{activePopoverRec.cliente}</strong>
                        <span className="nf-modal-comp-pill">{formatMesAnoLabel(mesSelecionado)}</span>
                      </div>
                      <span className="nf-modal-context-plano">
                        {activePopoverRec.plano || 'Serviços recorrentes'}
                        {compNf.nfEmitida && formattedEmitidaDate ? ` • Emitida em ${formattedEmitidaDate}` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="nf-modal-context-right">
                    <Badge variant={compNf.nfEmitida ? 'success' : 'warning'} size="sm" dot>
                      {compNf.nfEmitida ? 'Emitida' : 'Pendente'}
                    </Badge>
                  </div>
                </div>

                {/* Controle de Emissão na Competência (Status e data) */}
                <section className="nf-modal-section" aria-label="Controle de emissão da NFS-e na competência">
                  <div className="nf-modal-section-head">
                    <h3>Controle de emissão ({competenciaFmt})</h3>
                    <span className="nf-modal-section-tag">Competência isolada</span>
                  </div>

                  <div className="nf-modal-emission-grid">
                    <div className="nf-modal-status-field">
                      <span className="nf-modal-field-label">Status de emissão</span>
                      <label className={`nf-modal-toggle-pill ${compNf.nfEmitida ? 'is-issued' : 'is-pending'}`}>
                        <input
                          id="nf-modal-emitida"
                          type="checkbox"
                          checked={!!compNf.nfEmitida}
                          onChange={e => {
                            updateRecorrenciaCompetenciaNf(activePopoverRec.id, mesSelecionado, {
                              nfEmitida: e.target.checked,
                            });
                          }}
                        />
                        <span>Marcar NF como emitida nesta competência</span>
                      </label>
                    </div>

                    <div className="nf-modal-input-field">
                      <label className="nf-modal-field-label" htmlFor="nf-modal-data">Data de emissão</label>
                      <input
                        id="nf-modal-data"
                        type="text"
                        className="form-input nf-modal-input is-readonly"
                        readOnly
                        value={compNf.nfEmitida ? (formattedEmitidaDate || 'Hoje (automático)') : 'Pendente de emissão'}
                        title="Data registrada automaticamente pela store ao emitir a NFS-e"
                      />
                    </div>
                  </div>
                </section>

                {/* Dados Fiscais para Emissão (1 a 5) */}
                <section className="nf-modal-section" aria-label="Dados fiscais para emissão da NFS-e">
                  <div className="nf-modal-section-head">
                    <h3>Dados fiscais para emissão (NFS-e)</h3>
                    <span className="nf-modal-section-tag">Cópia rápida</span>
                  </div>

                  <div className="nf-modal-cards-grid">
                    {/* 1. Cliente */}
                    <div className="nf-modal-data-tile">
                      <div className="nf-modal-data-content">
                        <div className="nf-modal-data-label">1. Cliente / Razão Social</div>
                        <div className="nf-modal-data-value">{nomeTomador}</div>
                      </div>
                      <button type="button" className="btn btn-sm btn-secondary nf-modal-copy-btn" onClick={() => copyText(nomeTomador, 'Cliente')}>Copiar</button>
                    </div>

                    {/* 2. CPF/CNPJ */}
                    <div className="nf-modal-data-tile">
                      <div className="nf-modal-data-content">
                        <div className="nf-modal-data-label">2. CPF / CNPJ</div>
                        <div className="nf-modal-data-value">
                          {rawDoc ? `${rawDoc} • ${formattedDoc}` : '—'}
                        </div>
                      </div>
                      <div className="nf-modal-copy-group">
                        <button type="button" className="btn btn-sm btn-secondary nf-modal-copy-btn" onClick={() => copyText(rawDoc, 'CPF/CNPJ (só dígitos)')}>Só dígitos</button>
                        <button type="button" className="btn btn-sm btn-secondary nf-modal-copy-btn" onClick={() => copyText(formattedDoc, 'CPF/CNPJ formatado')}>Formatado</button>
                      </div>
                    </div>

                    {/* 3. Código do serviço */}
                    <div className="nf-modal-data-tile">
                      <div className="nf-modal-data-content">
                        <div className="nf-modal-data-label">3. Código do serviço (NFS-e)</div>
                        <div className="nf-modal-data-value">{codigoServico}</div>
                      </div>
                      <button type="button" className="btn btn-sm btn-secondary nf-modal-copy-btn" onClick={() => copyText(codigoServico, 'Código do serviço')}>Copiar</button>
                    </div>

                    {/* 4. Descrição resolvida */}
                    <div className="nf-modal-data-tile">
                      <div className="nf-modal-data-content">
                        <div className="nf-modal-data-label">4. Descrição do serviço</div>
                        <div className="nf-modal-data-value is-desc">{descricao}</div>
                      </div>
                      <button type="button" className="btn btn-sm btn-secondary nf-modal-copy-btn" onClick={() => copyText(descricao, 'Descrição')}>Copiar</button>
                    </div>

                    {/* 5. Valor (largura completa) */}
                    <div className="nf-modal-data-tile is-full">
                      <div className="nf-modal-data-content">
                        <div className="nf-modal-data-label">5. Valor</div>
                        <div className="nf-modal-data-value is-amount">{valorFormatado}</div>
                      </div>
                      <button type="button" className="btn btn-sm btn-secondary nf-modal-copy-btn" onClick={() => copyText(valorNumerico, 'Valor')}>Copiar</button>
                    </div>
                  </div>
                </section>

                <div className="form-actions nf-modal-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => setNfPopoverId(null)}>Fechar</button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => copyText(copyAllText, 'Dados da NF')}
                  >
                    Copiar tudo
                  </button>
                </div>
              </div>
            </MotionLayer>
          </MotionLayer>
        );
      })()}
      </OverlayPresence>
    </div>
  );
}
