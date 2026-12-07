import MotionSequence from '../components/ui/MotionSequence';
import CountUp from '../components/ui/CountUp';
import WaveTitle from '../components/ui/WaveTitle';
import SelectionTrack from '../components/ui/SelectionTrack';
import { AnimatePresence } from 'framer-motion';
import { useState, useMemo, useEffect } from 'react';
import { useDash, sortData, fmtBRL, getWaLink } from '../store/useStore';
import CustomSelect from '../components/CustomSelect';
import { CopyButton } from '../components/ui/CopyButton';
import { Modal } from '../components/ui/Modal';
import Badge from '../components/ui/Badge';
import Icon from '../components/ui/Icon';
import './ClientesPage.css';
import { EmptyDiv } from '../components/shared';

const fmtDate = (d) => { if (!d) return '-'; const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}`; };

const AVATAR_TONES = [
  'cliente-avatar--sky',
  'cliente-avatar--coral',
  'cliente-avatar--lime',
  'cliente-avatar--sand',
];

function getClienteInitials(nome = '') {
  const parts = (nome || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const Significant = parts.filter(p => p.length > 2 || p === parts[0]);
  const list = Significant.length >= 2 ? Significant : parts;
  return (list[0][0] + list[1][0]).toUpperCase();
}

function getClienteAvatarTone(seed = '') {
  let hash = 0;
  const s = String(seed || '');
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function getClienteLocation(c) {
  if (!c) return '';
  if (c.cidade && c.cidade.trim()) {
    return c.estado && c.estado.trim() ? `${c.cidade.trim()} - ${c.estado.trim()}` : c.cidade.trim();
  }
  if (c.endereco && c.endereco.trim()) {
    const parts = c.endereco.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) return parts[parts.length - 1];
    return c.endereco.trim();
  }
  return '';
}

export function formatCpfCnpj(v = '') {
  const d = (v || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length <= 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
}

function stripPunctuation(v = '') {
  return (v || '')
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function onlyDigits(v = '') {
  return (v || '').toString().replace(/\D/g, '');
}

function ClientePerfilModal({ cliente, onClose }) {
  const data = useDash(s => s.data);
  const openModal = useDash(s => s.openModal);
  const goTo = useDash(s => s.goTo);

  const leadOrigem = useMemo(() => {
    if (cliente.leadOrigemId) return (data.leads || []).find(l => l.id === cliente.leadOrigemId) || null;
    return (data.leads || []).find(l => l.clienteId === cliente.id) || null;
  }, [data.leads, cliente]);

  const projetos = useMemo(() =>
    (data.projetos || []).filter(p => p.cliente === cliente.nome || p.clienteId === cliente.id),
    [data.projetos, cliente]
  );
  const recorrencias = useMemo(() =>
    (data.recorrencia || []).filter(r => r.cliente === cliente.nome || r.clienteId === cliente.id),
    [data.recorrencia, cliente]
  );
  const receitas = useMemo(() =>
    (data.negocio || []).filter(r => r.tipo === 'Receita' && (r.entidade === cliente.nome || r.clienteId === cliente.id))
      .sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 10),
    [data.negocio, cliente]
  );
  const totalReceitas = useMemo(() =>
    (data.negocio || []).filter(r => r.tipo === 'Receita' && (r.entidade === cliente.nome || r.clienteId === cliente.id))
      .reduce((s, r) => s + (parseFloat(r.valor) || 0), 0),
    [data.negocio, cliente]
  );

  const statusColor = {    'Concluído': 'var(--green)',    'Em andamento': 'var(--blue)',    'Aguardando cliente': 'var(--amber)',    'Aguardando': 'var(--amber)',    'Aguardando Aprovação': 'var(--purple)',    'Pausado': 'var(--text3)',    'Cancelado': 'var(--red)'  };

  return (
    <Modal isOpen onClose={onClose} title="Perfil do cliente" description="Cadastro e histórico do relacionamento" size="lg" className="cliente-profile-modal"
      footer={<button className="btn btn-primary" onClick={() => { onClose(); openModal('cliente', cliente.id); }}>Editar cliente</button>}>
      <div className="cliente-profile-layout">
        <aside className="cliente-profile-sidebar">
          <div className="cliente-profile-identity">
            <span className="cliente-avatar cliente-avatar-large" aria-hidden="true">{(cliente.nome || '?')[0].toUpperCase()}</span>
            <h2>{cliente.nome}</h2>
            {cliente.segmento && <p>{cliente.segmento}</p>}
            {cliente.cpfCnpj && <div className="cliente-profile-document">{formatCpfCnpj(cliente.cpfCnpj)}<CopyButton text={cliente.cpfCnpj} showToast toastMsg="CPF/CNPJ copiado!" size="sm" /></div>}
          </div>
          {/* Contato */}
          <div className="cliente-profile-contacts">
            {cliente.telefone && (
              <div style={{ background: 'var(--bg2)', borderRadius: 8, padding: '12px 16px' }}>
                <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>Telefone</div>
                <a href={`https://wa.me/55${cliente.telefone.replace(/\D/g,'')}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--green)', fontWeight: 600, textDecoration: 'none', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  {cliente.telefone}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 12, height: 12, opacity: 0.7 }}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                </a>
              </div>
            )}
            {cliente.email && (
              <div style={{ background: 'var(--bg2)', borderRadius: 8, padding: '12px 16px' }}>
                <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>E-mail</div>
                <div style={{ fontSize: 14, fontWeight: 500 }}>{cliente.email}</div>
              </div>
            )}
            {cliente.site && (
              <div style={{ background: 'var(--bg2)', borderRadius: 8, padding: '12px 16px' }}>
                <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>Site / Instagram</div>
                <a href={cliente.site.startsWith('http') ? cliente.site : 'https://' + cliente.site} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'none', fontSize: 13 }}>{cliente.site}</a>
              </div>
            )}

          </div>

          {/* Origem: lead que gerou o cliente */}
          {leadOrigem && (
            <div style={{ background: 'var(--bg2)', borderRadius: 8, padding: '12px 16px' }}>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>Origem</div>
              <div style={{ fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span>
                  Lead de prospecção
                  {leadOrigem.lote ? <span style={{ color: 'var(--text3)' }}> · {leadOrigem.lote}</span> : null}
                  {(leadOrigem.interacoes || []).length > 0 && (
                    <span style={{ color: 'var(--text3)' }}> · {leadOrigem.interacoes.length} interaç{leadOrigem.interacoes.length === 1 ? 'ão' : 'ões'}</span>
                  )}
                </span>
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => { onClose(); goTo('leads'); openModal('lead', leadOrigem.id); }}>
                  Ver histórico do lead
                </button>
              </div>
            </div>
          )}

          {/* Endereço */}
          {(cliente.endereco || cliente.cidade) && (
            <div style={{ background: 'var(--bg2)', borderRadius: 8, padding: '12px 16px' }}>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>Endereço</div>
              <div style={{ fontSize: 13 }}>{[cliente.endereco, cliente.numero, cliente.bairro, cliente.cidade, cliente.estado, cliente.cep].filter(Boolean).join(', ')}</div>
            </div>
          )}

        </aside>
        <div className="cliente-profile-history">
            {totalReceitas > 0 && (
              <div style={{ background: 'var(--bg2)', borderRadius: 8, padding: '12px 16px' }}>
                <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>Total Faturado</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--green)' }}>{fmtBRL(totalReceitas)}</div>
              </div>
            )}
          {/* Projetos */}
          {projetos.length > 0 && (
            <section className="cliente-history-section">
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '.06em' }}>Projetos ({projetos.length})</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {projetos.map(p => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg2)', borderRadius: 8, padding: '10px 14px' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{p.descricao || 'Projeto'}</div>
                      {p.prazo && <div style={{ fontSize: 11, color: 'var(--text3)' }}>Prazo: {fmtDate(p.prazo)}</div>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--green)' }}>{fmtBRL(p.valor)}</div>
                      <span style={{ fontSize: 11, padding: '2px 9px', borderRadius: 999, background: 'var(--bg4)', color: statusColor[p.status] || 'var(--text2)', fontWeight: 500 }}>{p.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recorrências */}
          {recorrencias.length > 0 && (
            <section className="cliente-history-section">
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '.06em' }}>Mensalidades ({recorrencias.length})</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {recorrencias.map(r => (
                  <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg4)', borderRadius: 12, padding: '10px 14px' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{r.plano || 'Plano'}</div>
                      <div style={{ fontSize: 11, color: 'var(--text3)' }}>Venc. dia {r.vencimento}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>{fmtBRL(r.valor)}/mês</div>
                      <span style={{ fontSize: 11, padding: '2px 9px', borderRadius: 999, background: r.status === 'Ativo' ? 'var(--green-bg)' : 'var(--surface-control)', color: r.status === 'Ativo' ? 'var(--green)' : 'var(--text3)', fontWeight: 500 }}>{r.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Receitas recentes */}
          {receitas.length > 0 && (
            <section className="cliente-history-section">
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text3)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '.06em' }}>Últimas Receitas</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {receitas.map(r => (
                  <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--bg4)', borderRadius: 12 }}>
                    <div>
                      <div style={{ fontSize: 13 }}>{r.descricao}</div>
                      <div style={{ fontSize: 11, color: 'var(--text3)' }}>{fmtDate(r.data)}</div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>{fmtBRL(r.valor)}</div>
                  </div>
                ))}
              </div>
            </section>
          )}


          {/* Observações */}
          {cliente.observacoes && (
            <div style={{ background: 'var(--surface-control)', borderRadius: 14, padding: '14px 16px' }}>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 4 }}>Observações</div>
              <div style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{cliente.observacoes}</div>
            </div>
          )}

          {projetos.length === 0 && recorrencias.length === 0 && receitas.length === 0 && <EmptyDiv msg="Nenhum projeto, mensalidade ou receita vinculada a este cliente" />}
        </div>
      </div>
    </Modal>
  );
}

export default function ClientesPage() {
  const data = useDash(s => s.data);
  const openModal = useDash(s => s.openModal);
  const deleteItem = useDash(s => s.deleteItem);
  const selectedItems = useDash(s => s.selectedItems);

  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('nomeAz');
  const [tab, setTab] = useState('ativos'); // 'ativos' | 'inativos' | 'todos'
  // Vindo de um lead convertido: abre direto o perfil do cliente vinculado.
  const [perfilCliente, setPerfilCliente] = useState(() => {
    const intent = useDash.getState().navIntent;
    if (intent?.page !== 'clientes' || !intent.clientePerfilId) return null;
    return (useDash.getState().data.clientes || []).find(c => c.id === intent.clientePerfilId) || null;
  });
  useEffect(() => { useDash.getState().consumeNavIntent('clientes'); }, []);

  // Pré-calcula métricas por cliente com useMemo (para não pesar com muitos clientes)
  const metricsByClient = useMemo(() => {
    const map = new Map();
    const projetos = data.projetos || [];
    const recorrencias = data.recorrencia || [];
    const negocios = data.negocio || [];

    for (const c of (data.clientes || [])) {
      let numProjetos = 0;
      let temProjetoAtivo = false;
      for (const p of projetos) {
        if (p.cliente === c.nome || p.clienteId === c.id) {
          numProjetos++;
          if (p.status === 'Em andamento') temProjetoAtivo = true;
        }
      }

      let numRecTotal = 0;
      let numRecAtivas = 0;
      for (const r of recorrencias) {
        if (r.cliente === c.nome || r.clienteId === c.id) {
          numRecTotal++;
          if (r.status === 'Ativo') numRecAtivas++;
        }
      }

      let totalFaturado = 0;
      for (const n of negocios) {
        if (n.tipo === 'Receita' && (n.entidade === c.nome || n.clienteId === c.id)) {
          totalFaturado += parseFloat(n.valor) || 0;
        }
      }

      const isAtivo = temProjetoAtivo || numRecAtivas > 0;
      map.set(c.id, {
        numProjetos,
        numRecTotal,
        numRecAtivas,
        totalFaturado,
        isAtivo,
      });
    }
    return map;
  }, [data.clientes, data.projetos, data.recorrencia, data.negocio]);

  const { ativos, inativos, todos } = useMemo(() => {
    let l = [...(data.clientes || [])];

    if (search.trim()) {
      const qText = stripPunctuation(search.trim());
      const qDigits = onlyDigits(search.trim());

      l = l.filter(c => {
        const nomeMatch = stripPunctuation(c.nome).includes(qText);
        const segMatch = stripPunctuation(c.segmento).includes(qText);
        const cidadeMatch = stripPunctuation(c.cidade).includes(qText) || stripPunctuation(c.endereco).includes(qText);
        const emailMatch = stripPunctuation(c.email).includes(qText);
        const rawCpfMatch = stripPunctuation(c.cpfCnpj).includes(qText);
        const rawTelMatch = stripPunctuation(c.telefone).includes(qText);

        let digitsMatch = false;
        if (qDigits.length > 0) {
          const cpfDigits = onlyDigits(c.cpfCnpj);
          const telDigits = onlyDigits(c.telefone);
          digitsMatch = cpfDigits.includes(qDigits) || telDigits.includes(qDigits);
        }

        return nomeMatch || segMatch || cidadeMatch || emailMatch || rawCpfMatch || rawTelMatch || digitsMatch;
      });
    }

    let sorted;
    if (['faturadoDesc', 'faturadoAsc', 'projetosDesc', 'recorrenciasDesc'].includes(sort)) {
      sorted = [...l].sort((a, b) => {
        const ma = metricsByClient.get(a.id) || { numProjetos: 0, numRecAtivas: 0, totalFaturado: 0 };
        const mb = metricsByClient.get(b.id) || { numProjetos: 0, numRecAtivas: 0, totalFaturado: 0 };
        if (sort === 'faturadoDesc') return (mb.totalFaturado - ma.totalFaturado) || (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
        if (sort === 'faturadoAsc') return (ma.totalFaturado - mb.totalFaturado) || (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
        if (sort === 'projetosDesc') return (mb.numProjetos - ma.numProjetos) || (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
        if (sort === 'recorrenciasDesc') return (mb.numRecAtivas - ma.numRecAtivas) || (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
        return 0;
      });
    } else {
      sorted = sortData(l, sort);
    }

    const listAtivos = [];
    const listInativos = [];

    for (const c of sorted) {
      const m = metricsByClient.get(c.id);
      if (m?.isAtivo) {
        listAtivos.push(c);
      } else {
        listInativos.push(c);
      }
    }

    return { ativos: listAtivos, inativos: listInativos, todos: sorted };
  }, [data.clientes, metricsByClient, search, sort]);

  const handleSelectSortChange = (e) => {
    setSort(e.target.value);
  };

  const handleCopy = (e, text, msg = 'CPF/CNPJ copiado!') => {
    e.stopPropagation();
    if (!text) return;
    navigator.clipboard.writeText(text);
    useDash.getState().toast(msg, 'success');
  };

  const currentList = tab === 'ativos' ? ativos : tab === 'inativos' ? inativos : todos;
  const totalClientes = (data.clientes || []).length;

  const renderCardsGrid = (items) => (
    <MotionSequence kind="card" className="clientes-cards-grid" role="list" aria-label="Diretório de clientes">
      {items.map(c => {
        const m = metricsByClient.get(c.id) || { numProjetos: 0, numRecTotal: 0, numRecAtivas: 0, totalFaturado: 0, isAtivo: false };
        const isSelected = selectedItems.includes(c.id);
        const waLink = getWaLink(c.telefone);
        const initials = getClienteInitials(c.nome);
        const avatarTone = getClienteAvatarTone(c.id || c.nome);
        const location = getClienteLocation(c);
        const subtitleParts = [c.segmento, location].filter(Boolean);
        const docDigits = onlyDigits(c.cpfCnpj);
        const docTypeLabel = docDigits.length > 11 ? 'CNPJ' : docDigits.length > 0 ? 'CPF' : 'CPF/CNPJ';

        return (
          <article
            key={c.id}
            role="listitem"
            tabIndex={0}
            className={`cliente-card ${isSelected ? 'is-selected' : ''}`}
            onClick={() => setPerfilCliente(c)}
            onKeyDown={e => {
              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                setPerfilCliente(c);
              }
            }}
          >
            {/* Top Row: Initials Avatar + Status Indicator */}
            <div className="cliente-card-top">
              <span className={`cliente-card-avatar ${avatarTone}`} aria-hidden="true">
                {initials}
              </span>
              <Badge status={m.isAtivo ? 'Ativo' : 'Inativo'} />
            </div>

            {/* Identity: Name + Niche/Location Subtitle */}
            <div className="cliente-card-identity">
              <h3 className="cliente-card-name" title={c.nome}>
                {c.nome}
              </h3>
              <p className="cliente-card-subtitle" title={subtitleParts.join(' · ') || 'Cliente cadastrado'}>
                {subtitleParts.length > 0 ? subtitleParts.join(' · ') : 'Sem nicho ou cidade informados'}
              </p>
            </div>

            {/* Commercial Metrics Inset Box (Solvik style) */}
            <div className="cliente-card-metrics" aria-label="Métricas comerciais do cliente">
              <div className="cliente-card-metric cliente-card-metric--primary">
                <span className="cliente-card-metric-label">Total faturado</span>
                <strong className={`cliente-card-metric-value ${m.totalFaturado > 0 ? 'is-positive' : 'is-zero'}`}>
                  {m.totalFaturado > 0 ? <CountUp value={m.totalFaturado} format={fmtBRL} /> : 'R$ 0,00'}
                </strong>
              </div>
              <div className="cliente-card-metric">
                <span className="cliente-card-metric-label">Projetos</span>
                <strong className="cliente-card-metric-value"><CountUp value={m.numProjetos} order={1} /></strong>
              </div>
              <div className="cliente-card-metric">
                <span className="cliente-card-metric-label">Mensalidades</span>
                <strong className={`cliente-card-metric-value ${m.numRecAtivas > 0 ? 'is-accent' : ''}`}>
                  <CountUp value={m.numRecAtivas} order={2} /> {m.numRecAtivas === 1 ? 'ativa' : 'ativas'}
                </strong>
              </div>
            </div>

            {/* Contact & Document Details */}
            <div className="cliente-card-details" onClick={e => e.stopPropagation()}>
              <div className="cliente-card-detail-row">
                <span className="cliente-card-detail-icon" aria-hidden="true">
                  <Icon name="phone" size={12} />
                </span>
                {c.telefone ? (
                  <div className="cliente-card-detail-content">
                    <button
                      type="button"
                      className="cliente-card-detail-copy"
                      onClick={e => handleCopy(e, c.telefone, 'Telefone copiado!')}
                      title="Clique para copiar telefone"
                    >
                      {c.telefone}
                    </button>
                    <CopyButton text={c.telefone} showToast toastMsg="Telefone copiado!" size="sm" />
                  </div>
                ) : (
                  <span className="cliente-card-detail-empty">Telefone não informado</span>
                )}
              </div>

              <div className="cliente-card-detail-row">
                <span className="cliente-card-detail-icon" aria-hidden="true">
                  <Icon name="mail" size={12} />
                </span>
                {c.email ? (
                  <div className="cliente-card-detail-content">
                    <button
                      type="button"
                      className="cliente-card-detail-copy"
                      onClick={e => handleCopy(e, c.email, 'E-mail copiado!')}
                      title={`Clique para copiar e-mail: ${c.email}`}
                    >
                      {c.email}
                    </button>
                    <CopyButton text={c.email} showToast toastMsg="E-mail copiado!" size="sm" />
                  </div>
                ) : (
                  <span className="cliente-card-detail-empty">E-mail não informado</span>
                )}
              </div>

              <div className="cliente-card-detail-row">
                <span className="cliente-card-detail-tag" aria-hidden="true">{docTypeLabel}</span>
                {c.cpfCnpj ? (
                  <div className="cliente-card-detail-content">
                    <button
                      type="button"
                      className="cliente-card-detail-copy is-mono"
                      onClick={e => handleCopy(e, c.cpfCnpj, 'CPF/CNPJ copiado!')}
                      title="Clique para copiar CPF/CNPJ"
                    >
                      {formatCpfCnpj(c.cpfCnpj)}
                    </button>
                    <CopyButton text={c.cpfCnpj} showToast toastMsg="CPF/CNPJ copiado!" size="sm" />
                  </div>
                ) : (
                  <span className="cliente-card-detail-empty">Documento não informado</span>
                )}
              </div>
            </div>

            {/* Footer Row: Category Pill + Quick Action Buttons */}
            <div className="cliente-card-footer" onClick={e => e.stopPropagation()}>
              <span className="cliente-card-pill" title={c.segmento || 'Categoria'}>
                {c.segmento || (docDigits.length > 11 ? 'Pessoa Jurídica' : docDigits.length > 0 ? 'Pessoa Física' : 'Carteira')}
              </span>
              <div className="cliente-card-actions">
                {waLink && (
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cliente-card-action-btn is-whatsapp"
                    title="Abrir conversa no WhatsApp"
                    aria-label={`Conversar no WhatsApp com ${c.nome}`}
                  >
                    <Icon name="message-circle" size={14} />
                  </a>
                )}
                <button
                  type="button"
                  className="cliente-card-action-btn"
                  onClick={() => openModal('cliente', c.id)}
                  title="Editar cliente"
                  aria-label={`Editar ${c.nome}`}
                >
                  <Icon name="edit" size={14} />
                </button>
                <button
                  type="button"
                  className="cliente-card-action-btn is-danger"
                  onClick={() => deleteItem('clientes', c.id, c.nome)}
                  title="Excluir cliente"
                  aria-label={`Excluir ${c.nome}`}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </MotionSequence>
  );

  return (
    <div className="clientes-page">
      <div className="page-header clientes-header">
        <div><div className="clientes-eyebrow">Relacionamento</div><WaveTitle className="page-title">Clientes</WaveTitle><p className="clientes-description">Cadastro, contatos e histórico da sua carteira.</p></div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="clientes-total"><strong><CountUp value={todos.length} /></strong> cliente(s)</span>
          <button className="btn btn-secondary" onClick={() => openModal('novoFechamento')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}>
              <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
            </svg>
            Novo fechamento
          </button>
          <button className="btn btn-primary" onClick={() => openModal('cliente')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Novo Cliente
          </button>
        </div>
      </div>

      {/* Abas Ativos | Inativos | Todos + Busca e Ordenação */}
      <div className="filters clientes-toolbar" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <SelectionTrack value={tab} className="clientes-tabs" role="group" aria-label="Status dos clientes">
          {[
            { id: 'ativos', label: 'Ativos', count: ativos.length },
            { id: 'inativos', label: 'Inativos', count: inativos.length },
            { id: 'todos', label: 'Todos', count: todos.length },
          ].map(item => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="clientes-tab"
                aria-pressed={active}
              >
                <span>{item.label}</span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '1px 6px',
                    borderRadius: 99,
                    background: active ? 'var(--accent-bg)' : 'var(--bg1)',
                    color: active ? 'var(--accent)' : 'var(--text3)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </SelectionTrack>

        <div className="search-wrap" style={{ flex: 1, minWidth: 220 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
          <input
            className="filter-input"
            aria-label="Buscar clientes"
            placeholder="Buscar por nome, nicho, cidade, CPF/CNPJ, e-mail ou telefone..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <CustomSelect
          variant="filter"
          value={sort}
          onChange={handleSelectSortChange}
          style={{ minWidth: 175 }}
          options={[
            { value: 'nomeAz', label: 'Nome A-Z' },
            { value: 'nomeZa', label: 'Nome Z-A' },
            { value: 'faturadoDesc', label: 'Maior faturamento' },
            { value: 'faturadoAsc', label: 'Menor faturamento' },
            { value: 'projetosDesc', label: 'Mais projetos' },
            { value: 'recorrenciasDesc', label: 'Mensalidades ativas' },
            { value: 'criadoDesc', label: 'Mais Recentes' },
            { value: 'criadoAsc', label: 'Mais Antigos' }
          ]}
        />
      </div>

      {totalClientes === 0 ? (
        <div className="clientes-empty" style={{ textAlign: 'center', padding: '80px 20px', color: 'var(--text3)' }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ width: 48, height: 48, margin: '0 auto 16px', opacity: .4 }}>
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Nenhum cliente cadastrado</div>
          <div style={{ fontSize: 13, marginBottom: 20 }}>Adicione seus clientes para vincular projetos, receitas e recorrências</div>
          <button className="btn btn-primary" onClick={() => openModal('cliente')}>Adicionar primeiro cliente</button>
        </div>
      ) : currentList.length === 0 ? (
        <div className="clientes-empty"><EmptyDiv msg="Nenhum cliente encontrado nesta visualização" /></div>
      ) : (
        renderCardsGrid(currentList)
      )}

      {/* Perfil modal */}
      <AnimatePresence>{perfilCliente && <ClientePerfilModal cliente={perfilCliente} onClose={() => setPerfilCliente(null)} />}</AnimatePresence>
    </div>
  );
}
