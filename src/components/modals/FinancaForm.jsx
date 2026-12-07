import { useState } from 'react';
import { getLocalDateISO, useDash, fmtBRL, fmtDate } from '../../store/useStore';
import { isLancamentoPago } from '../../utils/financeUtils';
import CustomSelect from '../CustomSelect';
import { NumberStepper } from '../shared';
import { navToConfigTab } from './shared';

const FORMAS_PAGAMENTO = ['PIX', 'Boleto', 'Cartão de Crédito', 'Cartão de Débito', 'Transferência', 'Dinheiro'];

function PagoToggle({ checked, onChange, isReceita, hint }) {
  return (
    <label className={`finance-paid-toggle ${checked ? 'is-on' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 'var(--radius-sm)', cursor: 'pointer', background: checked ? 'var(--green-bg)' : 'var(--surface-control)', border: `1px solid ${checked ? 'rgba(16,185,129,.35)' : 'var(--border)'}` }}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: checked ? 'var(--green)' : 'var(--text)' }}>
          {isReceita ? (checked ? 'Recebido' : 'A receber') : (checked ? 'Pago' : 'Pendente')}
        </span>
        <span style={{ fontSize: 11, color: 'var(--text3)' }}>
          {hint || (isReceita ? 'Marque quando o dinheiro entrar na conta.' : 'Marque quando a conta for paga.')}
        </span>
      </span>
    </label>
  );
}

function InfoBanner({ children, action }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--accent-bg)', border: '1px solid var(--border)', fontSize: 12, color: 'var(--text2)' }}>
      <span>{children}</span>
      {action}
    </div>
  );
}

export default function FinancaForm({ item, defaultTipo }) {
  const configData = useDash(s => s.configData);
  const saveNegocio = useDash(s => s.saveNegocio);
  const saveNegocioParcelado = useDash(s => s.saveNegocioParcelado);
  const estornarPagamentoRecorrencia = useDash(s => s.estornarPagamentoRecorrencia);
  const closeModal = useDash(s => s.closeModal);
  const goTo = useDash(s => s.goTo);
  const setConfigTab = useDash(s => s.setConfigTab);
  const data = useDash(s => s.data);
  const navTo = (tab) => navToConfigTab(closeModal, setConfigTab, goTo, tab);

  const tipo = item ? item.tipo : defaultTipo;
  const isReceita = tipo === 'Receita';
  const cats = isReceita ? (configData.categoriasReceita || []) : (configData.categoriasNegocioDespesa || []);
  const today = getLocalDateISO();
  const isParcela = !!item?.parcelamento;
  const isMensalidade = !!item?.recorrenciaId && !!item?.competencia;

  const [f, setF] = useState({
    data:           item?.data || today,
    valor:          String(item?.valor ?? ''),
    valorLiquido:   String(item?.valorLiquido ?? item?.valor ?? ''),
    formaPagamento: item?.formaPagamento || 'PIX',
    parcelas:       1,
    descricao:      item?.descricao || '',
    categoria:      item?.categoria || (isReceita ? cats.find(c => c !== 'Receita Recorrente') : cats[0]) || cats[0] || '',
    entidade:       item?.entidade || '',
    nf:             item?.nf || (isReceita ? 'pendente' : 'nao'),
    projetoId:      item?.projetoId || '',
    observacoes:    item?.observacoes || '',
    // Receita nasce "a receber" (confirmação manual); despesa lançada à mão normalmente já foi paga.
    pago:           item ? isLancamentoPago(item, today) : !isReceita,
  });

  const u = k => e => setF(p => ({ ...p, [k]: e.target.value }));

  // Líquido acompanha o bruto enquanto não for editado à parte.
  const handleValorChange = (val) => {
    setF(p => ({ ...p, valor: val, valorLiquido: (!p.valorLiquido || p.valorLiquido === p.valor) ? val : p.valorLiquido }));
  };

  const isCreditCard = f.formaPagamento === 'Cartão de Crédito';
  // Só um lançamento novo pode virar parcelamento; editar uma parcela nunca recria o grupo.
  const isParcelado = !item && isCreditCard && f.parcelas > 1;

  const handleSave = () => {
    const valorBruto = parseFloat(f.valor) || 0;
    // Nome digitado à mão ("advocacia ramos ") também vincula ao cadastro do cliente.
    const norm = s => String(s || '').trim().toLowerCase();
    const cli = isReceita && f.entidade.trim() ? (data?.clientes || []).find(c => norm(c.nome) === norm(f.entidade)) : null;
    const base = {
      tipo,
      data: f.data,
      valor: valorBruto,
      descricao: f.descricao.trim(),
      categoria: f.categoria,
      entidade: cli ? cli.nome : f.entidade.trim(),
      formaPagamento: f.formaPagamento,
      observacoes: f.observacoes,
    };
    if (isReceita) {
      const liq = parseFloat(f.valorLiquido);
      const valorNet = Number.isFinite(liq) && f.valorLiquido !== '' ? liq : valorBruto;
      Object.assign(base, {
        valorLiquido: valorNet,
        taxaGateway: Math.round(Math.max(0, valorBruto - valorNet) * 100) / 100,
        nf: f.nf,
        projetoId: f.projetoId,
        clienteId: cli?.id || (item && norm(item.entidade) === norm(f.entidade) ? item.clienteId || '' : ''),
      });
    } else {
      base.valorLiquido = valorBruto;
    }

    if (isParcelado) {
      if (!base.descricao) return useDash.getState().toast('Descrição é obrigatória.', 'error');
      saveNegocioParcelado({ ...base, totalParcelas: f.parcelas, dataInicio: f.data });
    } else {
      saveNegocio({ ...base, pago: f.pago });
    }
  };

  const grupoTotal = isParcela ? (item.parcelamento.valorTotal || 0) : 0;
  const [compAno, compMes] = String(item?.competencia || '').split('-');

  return (
    <div className="finance-pj-form">
      <div className="finance-pj-form-fields">

        {isMensalidade && (
          <InfoBanner action={
            <button type="button" className="btn btn-sm btn-secondary" style={{ color: 'var(--red)' }}
              onClick={() => estornarPagamentoRecorrencia(item.recorrenciaId, item.competencia)}>
              Desfazer pagamento
            </button>
          }>
            Mensalidade de <strong>{item.entidade || 'cliente'}</strong> — competência {compMes}/{compAno}. A NF fica sincronizada com a tela de Recorrência.
          </InfoBanner>
        )}
        {isParcela && (
          <InfoBanner>
            Parcela <strong>{item.parcelamento.parcela}/{item.parcelamento.total}</strong>
            {grupoTotal ? <> de um parcelamento de <strong>{fmtBRL(grupoTotal)}</strong></> : null}. Alterações valem só para esta parcela.
          </InfoBanner>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="form-group">
            <label className="form-label">{isParcelado ? '1ª parcela em' : 'Data'}</label>
            <input className="form-input" type="date" aria-label="Data" value={f.data} onChange={u('data')} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: !item && isCreditCard ? '1fr 92px' : '1fr', gap: 8, alignItems: 'end' }}>
            <div className="form-group">
              <label className="form-label">Forma de pagamento</label>
              <CustomSelect variant="form" ariaLabel="Forma de pagamento" value={f.formaPagamento} onChange={u('formaPagamento')}>
                {FORMAS_PAGAMENTO.map(m => <option key={m}>{m}</option>)}
              </CustomSelect>
            </div>
            {!item && isCreditCard && (
              <div className="form-group">
                <label className="form-label">Parcelas</label>
                <CustomSelect variant="form" ariaLabel="Parcelas" value={String(f.parcelas)} onChange={e => setF(p => ({ ...p, parcelas: parseInt(e.target.value, 10) }))}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => <option key={n} value={String(n)}>{n}x</option>)}
                </CustomSelect>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isReceita ? '1fr 1fr' : '1fr', gap: 12 }}>
          <div className="form-group">
            <label className="form-label">{isParcelado ? 'Valor total' : isReceita ? 'Valor bruto' : 'Valor'}</label>
            <NumberStepper mode="currency" value={f.valor} onChange={handleValorChange} min={0} className="form-input" style={{ fontWeight: 700, fontSize: 15 }} />
          </div>
          {isReceita && (
            <div className="form-group">
              <label className="form-label" title="Valor que cai na conta, depois das taxas do meio de pagamento">Valor líquido</label>
              <NumberStepper mode="currency" value={f.valorLiquido} onChange={v => setF(p => ({ ...p, valorLiquido: v }))} min={0} className="form-input" style={{ fontWeight: 700, fontSize: 15, color: 'var(--green)' }} />
            </div>
          )}
        </div>

        <div className="form-group">
          <label className="form-label">Descrição <span style={{ color: 'var(--red)' }}>*</span></label>
          <input className="form-input" aria-label="Descrição" value={f.descricao} onChange={u('descricao')} placeholder={isReceita ? 'Ex: Desenvolvimento de site para cliente X' : 'Ex: Assinatura do Figma'} />
        </div>
        {isParcelado && (parseFloat(f.valor) || 0) > 0 && (
          <div style={{ fontSize: 12, color: 'var(--text2)' }}>
            {f.parcelas}x de {fmtBRL((parseFloat(f.valor) || 0) / f.parcelas)} a partir de {fmtDate(f.data)} — cada parcela entra como {isReceita ? 'a receber' : 'pendente'}.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: isReceita ? '1fr 1fr' : '1fr', gap: 12 }}>
          {isReceita && (
            <div className="form-group">
              <label className="form-label">Nota fiscal</label>
              <CustomSelect variant="form" ariaLabel="Nota fiscal" value={f.nf} onChange={u('nf')}>
                <option value="pendente">Pendente</option><option value="sim">Emitida</option><option value="nao">Sem NF</option>
              </CustomSelect>
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Categoria</label>
            <CustomSelect variant="form" ariaLabel="Categoria" value={f.categoria} onChange={u('categoria')}>
              {[...new Set([...cats, f.categoria].filter(Boolean))].map(c => <option key={c}>{c}</option>)}
            </CustomSelect>
            <span style={{ fontSize: 11, color: 'var(--text3)', marginTop: 3, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => navTo('cfg-financas')}>
              Gerenciar categorias
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 10, height: 10 }}><path d="M5 12h14M12 5l7 7-7 7"/></svg>
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isReceita ? '1fr 1fr' : '1fr', gap: 12 }}>
          <div className="form-group">
            <label className="form-label">{isReceita ? 'Cliente' : 'Fornecedor'}</label>
            <input className="form-input" aria-label={isReceita ? 'Cliente' : 'Fornecedor'} value={f.entidade} onChange={u('entidade')} list="fin-entidades" placeholder="Nome..." />
            <datalist id="fin-entidades">{(data?.clientes || []).map(c => <option key={c.id} value={c.nome} />)}</datalist>
          </div>
          {isReceita && (
            <div className="form-group">
              <label className="form-label">Projeto</label>
              <CustomSelect variant="form" ariaLabel="Vincular a projeto" value={f.projetoId} onChange={e => {
                const projetoId = e.target.value;
                const proj = (data?.projetos || []).find(p => p.id === projetoId);
                // Escolher o projeto já preenche o cliente, se ainda estiver vazio.
                setF(p => ({ ...p, projetoId, entidade: p.entidade.trim() || !proj ? p.entidade : (proj.cliente || '') }));
              }} placeholder="— Nenhum —">
                <option value="">— Nenhum —</option>
                {(data?.projetos || []).map(p => <option key={p.id} value={p.id}>{p.descricao || p.cliente}</option>)}
              </CustomSelect>
            </div>
          )}
        </div>

        <div className="form-group" style={{ paddingBottom: 2 }}>
          <label className="form-label">Observações <span style={{ color: 'var(--text3)', fontWeight: 400 }}>(opcional)</span></label>
          <input className="form-input" aria-label="Observações" value={f.observacoes} onChange={u('observacoes')} placeholder="Notas internas..." />
        </div>

        {!isParcelado && <PagoToggle checked={f.pago} onChange={v => setF(p => ({ ...p, pago: v }))} isReceita={isReceita} />}
      </div>

      <div className="form-actions finance-pj-form-actions">
        <button className="btn btn-secondary" onClick={closeModal}>Cancelar</button>
        <button className="btn btn-primary" onClick={handleSave} style={{ minWidth: 130 }}>
          {isParcelado ? `Lançar ${f.parcelas} parcelas` : item ? 'Salvar alterações' : `Lançar ${isReceita ? 'receita' : 'despesa'}`}
        </button>
      </div>
    </div>
  );
}

export function PessoalForm({ item, defaultTipo }) {
  const configData = useDash(s => s.configData);
  const savePessoal = useDash(s => s.savePessoal);
  const closeModal = useDash(s => s.closeModal);
  const goTo = useDash(s => s.goTo);
  const setConfigTab = useDash(s => s.setConfigTab);
  const navTo = (tab) => navToConfigTab(closeModal, setConfigTab, goTo, tab);

  const tipo = item ? item.tipo : defaultTipo;
  const isReceita = tipo === 'Receita';
  const isDespesa = !isReceita;
  const cats = isReceita ? (configData.categoriasReceita || []) : (configData.categoriasPessoal || []);
  const today = getLocalDateISO();
  const [f, setF] = useState({
    data: item?.data || today,
    valor: item?.valor ?? '',
    descricao: item?.descricao || '',
    categoria: item?.categoria || cats[0] || '',
    cartao: item?.cartao || false,
    pago: item ? isLancamentoPago(item, today) : !isReceita,
  });
  const u = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }));
  const showPago = isReceita || !f.cartao;

  return (
    <div className="form-grid finance-pf-form">
      <p className="finance-pf-form-intro">{isReceita ? 'Registre uma entrada nas suas finanças pessoais.' : 'Registre uma despesa e informe se foi feita no cartão.'}</p>
      <div className="form-grid form-grid-2">
        <div className="form-group"><label className="form-label">Data</label><input className="form-input" type="date" aria-label="Data" value={f.data} onChange={u('data')} /></div>
        <div className="form-group"><label className="form-label">Valor</label><NumberStepper mode="currency" value={f.valor} onChange={(value) => setF(p => ({ ...p, valor: value }))} min={0} className="form-input" /></div>
      </div>
      <div className="form-group"><label className="form-label">Descrição <span style={{ color: 'var(--red)' }}>*</span></label><input className="form-input" aria-label="Descrição" value={f.descricao} onChange={u('descricao')} /></div>
      <div className="form-group"><label className="form-label">Categoria</label>
        <CustomSelect variant="form" ariaLabel="Categoria" value={f.categoria} onChange={u('categoria')}>
          {[...new Set([...cats, f.categoria].filter(Boolean))].map(c => <option key={c}>{c}</option>)}
        </CustomSelect>
        <span style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => navTo('cfg-financas')}>
          Gerenciar categorias
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 10, height: 10 }}><path d="M5 12h14M12 5l7 7-7 7"/></svg>
        </span>
      </div>
      {isDespesa && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--blue-bg)', border: '1px solid rgba(59,130,246,.2)', borderRadius: 'var(--radius-sm)', fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" className="checkbox-blue" checked={f.cartao} onChange={e => setF(p => ({ ...p, cartao: e.target.checked }))} />
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 15, height: 15, color: 'var(--blue)' }}>
            <rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" />
          </svg>
          Despesa no cartão de crédito <span style={{ color: 'var(--text3)', fontSize: 11 }}>(paga junto com a fatura)</span>
        </label>
      )}
      {showPago && <PagoToggle checked={f.pago} onChange={v => setF(p => ({ ...p, pago: v }))} isReceita={isReceita} />}
      <div className="form-actions">
        <button className="btn btn-secondary" onClick={closeModal}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => savePessoal({
          ...f, tipo, valor: parseFloat(f.valor) || 0,
          cartao: isDespesa ? f.cartao : false,
          pago: showPago ? f.pago : false,
          investimento: false,
        })}>{item ? 'Salvar alterações' : 'Salvar'}</button>
      </div>
    </div>
  );
}
