import { db, doc, addDoc, setDoc, updateDoc, serverTimestamp, writeBatch } from '../../firebase';
import {
  uDoc, uCol, getCurrentMonthKey, buildMonthlyDate, fmtDateISO, fmtBRL, fmtDate,
  isRecorrenciaPaidInCompetencia, findRecorrenciaPagamentos, addMonthsClamped, nextRenovacaoAfterPayment,
  isLancamentoPago, periodMonths,
} from '../storeUtils';

const round2 = (v) => Math.round(v * 100) / 100;
const isFinanceCol = (col) => col === 'negocio' || col === 'pessoal';

export const createFinanceSlice = (set, get) => {
  // Local serialization only; separate tabs/devices require server-side idempotency.
  const pagamentosEmAndamento = new Set();

  // Atualiza um item localmente (realData ou mockData) e sincroniza com o Firestore.
  const patchItem = (col, id, patch, { sync = true } = {}) => {
    const item = (get().data[col] || []).find(x => x.id === id);
    if (!item) return null;
    const bucket = item.isMock ? 'mockData' : 'realData';
    set(s => ({ [bucket]: { ...s[bucket], [col]: (s[bucket][col] || []).map(x => x.id === id ? { ...x, ...patch } : x) } }));
    get()._refreshData();
    if (sync && !item.isMock) {
      updateDoc(uDoc(col, id), { ...patch, modificadoEm: serverTimestamp() }).catch(e => get().toast('Não foi possível salvar no servidor: ' + e.message, 'error'));
    }
    return item;
  };

  // Move uma lista de lançamentos para a Lixeira (mesma regra do deleteItem).
  const trashItems = (col, items) => {
    const now = new Date().toISOString();
    const ids = new Set(items.map(m => m.id));
    const hasMock = items.some(m => m.isMock);
    set(s => ({
      realData: { ...s.realData, [col]: s.realData[col].filter(m => !ids.has(m.id)) },
      ...(hasMock ? { mockData: { ...s.mockData, [col]: (s.mockData?.[col] || []).filter(m => !ids.has(m.id)) } } : {}),
    }));
    get()._refreshData();
    for (const m of items) {
      if (m.isMock) continue;
      updateDoc(uDoc(col, m.id), { deletadoEm: now }).catch(e => get().toast('Erro ao excluir: ' + e.message, 'error'));
    }
  };

  // Lançamento automático do mês de uma despesa fixa, se existir.
  const findLancamentoFixa = (despesa, monthKey, list) => (list || []).find(item =>
    item.tipo === 'Despesa' &&
    ((item.origemAutomatica === 'despesaFixa' && item.despesaFixaId === despesa.id && item.referenciaMes === monthKey) ||
    ((item.descricao || '') === (despesa.descricao || '') && String(item.data || '').startsWith(monthKey)))
  );

  const buildLancamentoFixa = (despesa, now = new Date()) => {
    const isNegocio = despesa.contexto === 'negocio';
    return {
      data: buildMonthlyDate(despesa.dia || 1, now),
      tipo: 'Despesa',
      descricao: despesa.descricao,
      valor: Number(despesa.valor || 0),
      categoria: despesa.categoria || (isNegocio ? 'Impostos' : ''),
      cartao: !!despesa.cartao,
      pago: false,
      origemAutomatica: 'despesaFixa',
      despesaFixaId: despesa.id,
      referenciaMes: getCurrentMonthKey(now),
      modificadoEm: serverTimestamp(),
      criadoEm: serverTimestamp(),
    };
  };

  return ({
  saveRecorrencia: async (fields) => {
    if (!fields.cliente) return get().toast('Cliente obrigatório', 'error');
    if (periodMonths(fields) > 1 && !fields.renovacao) {
      return get().toast(`Informe a data da próxima cobrança do contrato ${String(fields.periodicidade).toLowerCase()}.`, 'error');
    }
    await get().saveGeneric('recorrencia', { ...fields, modificadoEm: serverTimestamp() }, 'Contrato');
    get().runFinancialAutomations();
  },

  saveNegocio: async (fields) => {
    if (!fields.descricao?.trim()) return get().toast('Descrição obrigatória', 'error');
    if (!(Number(fields.valor) > 0)) return get().toast('Informe um valor maior que zero.', 'error');
    const editingId = fields.id || get().editingId?.negocio;
    const before = editingId ? get().data.negocio.find(x => x.id === editingId) : null;
    await get().saveGeneric('negocio', { ...fields, modificadoEm: serverTimestamp() }, fields.tipo === 'Despesa' ? 'Despesa' : 'Receita');
    // NF da mensalidade: a receita e a competência da recorrência andam juntas.
    if (before?.recorrenciaId && before.competencia && fields.nf && fields.nf !== before.nf) {
      get().updateRecorrenciaCompetenciaNf(before.recorrenciaId, before.competencia, { nfEmitida: fields.nf === 'sim' }, { syncReceitas: false });
    }
  },

  savePessoal: async (fields) => {
    if (!fields.descricao?.trim()) return get().toast('Descrição obrigatória', 'error');
    if (!(Number(fields.valor) > 0)) return get().toast('Informe um valor maior que zero.', 'error');
    await get().saveGeneric('pessoal', { ...fields, modificadoEm: serverTimestamp() }, fields.investimento ? 'Investimento' : fields.tipo === 'Receita' ? 'Receita' : 'Despesa');
  },

  setLancamentoPago: (col, id, pago) => {
    if (!isFinanceCol(col)) return;
    patchItem(col, id, { pago: !!pago });
  },
  /** NF de uma receita avulsa (as de mensalidade passam por updateRecorrenciaCompetenciaNf). */
  setReceitaNf: (id, nf) => { patchItem('negocio', id, { nf }); },
  togglePessoalPago: async (id, pago) => get().setLancamentoPago('pessoal', id, !pago),
  toggleNegocioPago: async (id, pago) => get().setLancamentoPago('negocio', id, !pago),

  saveDespesaFixa: async (fields) => {
    if (!fields.descricao?.trim()) return get().toast('Descrição obrigatória', 'error');
    const editingId = fields.id || get().editingId?.despesasFixas;
    const before = editingId ? get().data.despesasFixas.find(x => x.id === editingId) : null;
    await get().saveGeneric('despesasFixas', { ...fields, modificadoEm: serverTimestamp() }, 'Despesa fixa');

    // Editou valor/dia/descrição: corrige o lançamento deste mês se ainda não foi pago.
    if (before && before.contexto === fields.contexto) {
      const col = before.contexto === 'negocio' ? 'negocio' : 'pessoal';
      const lanc = findLancamentoFixa(before, getCurrentMonthKey(), get().data[col]);
      if (lanc && !isLancamentoPago(lanc)) {
        patchItem(col, lanc.id, {
          descricao: fields.descricao, valor: Number(fields.valor || 0), categoria: fields.categoria || lanc.categoria,
          cartao: !!fields.cartao, data: buildMonthlyDate(fields.dia || 1),
        });
      }
    }
    get().runFinancialAutomations();
  },

  toggleDespesaFixaAtiva: (id) => {
    const item = get().data.despesasFixas.find(x => x.id === id);
    if (!item) return;
    const ativo = item.ativo === false;
    patchItem('despesasFixas', id, { ativo });
    get().toast(ativo ? `"${item.descricao}" voltou a ser lançada todo mês` : `"${item.descricao}" pausada — não será lançada nos próximos meses`);
    if (ativo) get().runFinancialAutomations();
  },

  saveNegocioParcelado: async (fields) => {
    const { toast, closeModal, _refreshData } = get();
    try {
      const { descricao, valor, totalParcelas, dataInicio, data, categoria, entidade, nf, formaPagamento, observacoes, projetoId } = fields;
      const dateToUse = dataInicio || data;

      if (!descricao || !valor || !totalParcelas || !dateToUse) {
        return toast('Descrição, Valor, Parcelas e Data são obrigatórios', 'error');
      }

      const tipo = fields.tipo || 'Receita';
      const total = parseFloat(valor) || 0;
      const numParcelas = parseInt(totalParcelas, 10) || 1;
      const valorParcela = round2(total / numParcelas);
      const totalTaxa = tipo === 'Receita' ? (parseFloat(fields.taxaGateway) || 0) : 0;
      const taxaParcela = round2(totalTaxa / numParcelas);

      const grupoId = `grupo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const newItems = [];
      const batch = writeBatch(db);
      const colRef = uCol('negocio');

      for (let i = 0; i < numParcelas; i++) {
        const isLast = i === numParcelas - 1;
        const currValor = isLast ? round2(total - valorParcela * (numParcelas - 1)) : valorParcela;
        const currTaxa = isLast ? round2(totalTaxa - taxaParcela * (numParcelas - 1)) : taxaParcela;

        const payload = {
          tipo,
          descricao: `${descricao} (${i + 1}/${numParcelas})`,
          valor: currValor,
          taxaGateway: currTaxa,
          valorLiquido: round2(currValor - currTaxa),
          // Mantém o dia: 31/01 → 28/02 → 31/03 (nunca pula um mês).
          data: addMonthsClamped(dateToUse, i),
          categoria: categoria || '',
          entidade: entidade || '',
          nf: nf || 'nao',
          formaPagamento: formaPagamento || 'PIX',
          observacoes: observacoes || '',
          projetoId: projetoId || '',
          pago: false,
          parcelamento: { total: numParcelas, parcela: i + 1, valorTotal: total, grupoId },
          modificadoEm: serverTimestamp(),
          criadoEm: serverTimestamp(),
        };

        const ref = doc(colRef);
        batch.set(ref, payload);
        newItems.push({ ...payload, id: ref.id, criadoEm: new Date().toISOString(), modificadoEm: new Date().toISOString() });
      }

      set(s => ({ realData: { ...s.realData, negocio: [...newItems, ...s.realData.negocio] } }));
      _refreshData();
      closeModal();
      await batch.commit();
      toast(`${numParcelas} parcelas lançadas`);
    } catch (e) {
      console.error('saveNegocioParcelado error:', e);
      toast('Erro ao processar parcelamento: ' + e.message, 'error');
    }
  },

  /** Exclui o grupo inteiro de parcelas, mostrando cada parcela antes de confirmar. */
  bulkDeleteParcelamento: async (grupoId, col = 'negocio') => {
    const { data, showConfirm, toast } = get();
    const grupo = (data[col] || [])
      .filter(m => m.parcelamento?.grupoId === grupoId)
      .sort((a, b) => (a.parcelamento?.parcela || 0) - (b.parcelamento?.parcela || 0));
    if (!grupo.length) return toast('Nenhuma parcela encontrada para este grupo.', 'error');
    const isRec = grupo[0].tipo === 'Receita';
    const details = grupo.map(m => ({
      label: `${m.parcelamento?.parcela}/${m.parcelamento?.total || grupo.length} · ${fmtDate(m.data)}${isLancamentoPago(m) ? (isRec ? ' · recebida' : ' · paga') : ''}`,
      value: fmtBRL(m.valor),
      tone: isLancamentoPago(m) ? 'var(--green)' : undefined,
    }));
    const total = grupo.reduce((s, m) => s + (Number(m.valor) || 0), 0);
    const confirmed = await showConfirm(
      `Excluir as ${grupo.length} parcelas deste grupo?`,
      `Total de ${fmtBRL(total)}. Todas vão para a Lixeira (restauráveis por 15 dias).`,
      true, `Excluir ${grupo.length} parcelas`, '', details,
    );
    if (!confirmed) return;
    trashItems(col, grupo);
    toast(`${grupo.length} parcela(s) movidas para a Lixeira`);
  },

  registrarPagamentoRecorrencia: async (recorrenciaId, fields) => {
    const { data, toast, closeModal } = get();
    const rec = data.recorrencia.find(r => r.id === recorrenciaId);
    if (!rec) return toast('Recorrência não encontrada', 'error');
    const valorBruto = parseFloat(fields.valor) || 0;
    const liqParsed = parseFloat(fields.valorLiquido);
    const valorNet = Number.isFinite(liqParsed) && fields.valorLiquido !== '' ? liqParsed : valorBruto;
    const taxaGateway = round2(Math.max(0, valorBruto - valorNet));
    const competenciaVal = fields.competencia ?? fields.referenciaMes ?? getCurrentMonthKey();
    if (typeof competenciaVal !== 'string' || competenciaVal.length !== 7 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(competenciaVal)) {
      toast('Competência inválida. Use o formato YYYY-MM.', 'error');
      return false;
    }
    const paymentKey = JSON.stringify([recorrenciaId, competenciaVal]);
    if (pagamentosEmAndamento.has(paymentKey)) {
      toast('Já existe um pagamento em processamento para esta recorrência e competência.', 'error');
      return false;
    }
    if (isRecorrenciaPaidInCompetencia(rec, competenciaVal, data.negocio)) {
      toast('A competência ' + competenciaVal + ' desta recorrência já está paga. Nenhuma nova receita foi criada.', 'error');
      return false;
    }
    pagamentosEmAndamento.add(paymentKey);
    try {
      // Anual/semestral/trimestral: quitar o ciclo atual empurra a próxima cobrança.
      const novaRenovacao = nextRenovacaoAfterPayment(rec, competenciaVal);
      const nfEmitida = !!rec.competencias?.[competenciaVal]?.nfEmitida;

      const payload = {
        tipo: 'Receita',
        descricao: fields.descricao || (rec.plano || `Recorrência ${rec.cliente || ''}`).trim(),
        valor: valorBruto,
        valorLiquido: valorNet,
        taxaGateway,
        data: fields.data || fmtDateISO(),
        categoria: fields.categoria || 'Receita Recorrente',
        entidade: rec.cliente || '',
        clienteId: rec.clienteId || '',
        nf: nfEmitida ? 'sim' : (fields.nf || 'pendente'),
        formaPagamento: fields.formaPagamento || 'PIX',
        observacoes: fields.observacoes || '',
        pago: true,
        origemAutomatica: 'recorrencia',
        recorrenciaId,
        competencia: competenciaVal,
        referenciaMes: competenciaVal,
        ...(novaRenovacao ? { renovacaoAnterior: rec.renovacao, renovacaoNova: novaRenovacao } : {}),
        modificadoEm: serverTimestamp(),
        criadoEm: serverTimestamp(),
      };
      let saved;
      try {
        saved = await addDoc(uCol('negocio'), payload);
      } catch (e) {
        toast('Erro ao registrar pagamento: ' + e.message, 'error');
        return false;
      }
      const local = { ...payload, id: saved.id, criadoEm: new Date().toISOString(), modificadoEm: new Date().toISOString() };
      set(s => ({ pagamentoRecorrenciaSubmitting: false, realData: { ...s.realData, negocio: [local, ...s.realData.negocio.filter(x => x.id !== saved.id)] } }));
      get()._refreshData();
      closeModal();
      toast('Pagamento registrado em Finanças do Negócio');

      if (novaRenovacao) {
        updateDoc(uDoc('recorrencia', recorrenciaId), { renovacao: novaRenovacao, modificadoEm: serverTimestamp() }).catch(() => {});
        set(s => ({
          realData: { ...s.realData, recorrencia: s.realData.recorrencia.map(x => x.id === recorrenciaId ? { ...x, renovacao: novaRenovacao } : x) }
        }));
        get()._refreshData();
      }
      return true;
    } finally {
      pagamentosEmAndamento.delete(paymentKey);
    }
  },

  /** Desfaz o pagamento de uma competência: receita vai para a Lixeira e a renovação volta, se tinha avançado. */
  estornarPagamentoRecorrencia: async (recorrenciaId, competencia) => {
    const { data, showConfirm, toast } = get();
    const rec = data.recorrencia.find(r => r.id === recorrenciaId);
    if (!rec) return false;
    const pagamentos = findRecorrenciaPagamentos(rec, competencia, data.negocio);
    if (!pagamentos.length) { toast('Nenhum pagamento encontrado para esta competência.', 'error'); return false; }
    const [y, m] = competencia.split('-');
    const ok = await showConfirm(
      `Desfazer o pagamento de ${m}/${y}?`,
      `A receita de "${rec.cliente}" vai para a Lixeira e a competência volta a ficar pendente.`,
      true, 'Desfazer pagamento', '',
      pagamentos.map(p => ({ label: `${fmtDate(p.data)} · ${p.descricao || 'Receita'}`, value: fmtBRL(p.valor) })),
    );
    if (!ok) return false;
    trashItems('negocio', pagamentos);
    const rollback = pagamentos.find(p => p.renovacaoNova && p.renovacaoNova === rec.renovacao && p.renovacaoAnterior);
    if (rollback) patchItem('recorrencia', rec.id, { renovacao: rollback.renovacaoAnterior });
    get().closeModal();
    toast(`Pagamento de ${m}/${y} desfeito`);
    return true;
  },

  /** NF da competência. Por padrão também atualiza a(s) receita(s) da mensalidade. */
  updateRecorrenciaCompetenciaNf: async (recorrenciaId, competenciaKey, patch, { syncReceitas = true } = {}) => {
    const { data } = get();
    const rec = data.recorrencia.find(r => r.id === recorrenciaId);
    if (!rec || !/^\d{4}-(0[1-9]|1[0-2])$/.test(competenciaKey) || typeof patch?.nfEmitida !== 'boolean') return;
    const prevMap = rec.competencias || {};
    const prevComp = prevMap[competenciaKey] || {};
    const nextEmitida = patch.nfEmitida;
    const nextComp = {
      ...prevComp,
      nfEmitida: nextEmitida,
      nfEmitidaEm: nextEmitida ? (prevComp.nfEmitidaEm || new Date().toISOString()) : null,
    };
    const nextCompetencias = { ...prevMap, [competenciaKey]: nextComp };
    patchItem('recorrencia', recorrenciaId, { competencias: nextCompetencias }, { sync: false });
    if (!rec.isMock) {
      updateDoc(uDoc('recorrencia', recorrenciaId), {
        [`competencias.${competenciaKey}.nfEmitida`]: nextEmitida,
        [`competencias.${competenciaKey}.nfEmitidaEm`]: nextComp.nfEmitidaEm,
        modificadoEm: serverTimestamp()
      }).catch(e => get().toast('Não foi possível salvar no servidor: ' + e.message, 'error'));
    }
    if (syncReceitas) {
      const nf = nextEmitida ? 'sim' : 'pendente';
      for (const receita of findRecorrenciaPagamentos(rec, competenciaKey, data.negocio)) {
        if (receita.nf !== nf) patchItem('negocio', receita.id, { nf });
      }
    }
  },

  bulkAddFinancas: async (colName, items) => {
    const { toast, _refreshData } = get();
    if (!items.length) return toast('Nenhum lançamento novo para importar.', 'warning');
    try {
      const now = new Date().toISOString();
      const st = serverTimestamp();

      const newItems = items.map((it, idx) => ({ ...it, id: `temp_bulk_${Date.now()}_${idx}`, criadoEm: now, modificadoEm: now }));

      set(s => ({ realData: { ...s.realData, [colName]: [...newItems, ...s.realData[colName]] } }));
      _refreshData();

      const CHUNK_SIZE = 450;
      for (let i = 0; i < items.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        const chunk = items.slice(i, i + CHUNK_SIZE);
        const chunkStartIndex = i;

        chunk.forEach((it, idx) => {
          const ref = doc(uCol(colName));
          batch.set(ref, { ...it, criadoEm: st, modificadoEm: st });
          newItems[chunkStartIndex + idx].realId = ref.id;
        });

        await batch.commit();
      }

      const realIds = new Map(newItems.map(ni => [ni.id, ni.realId]));
      set(s => ({
        realData: {
          ...s.realData,
          [colName]: s.realData[colName].map(x => realIds.has(x.id) ? { ...x, id: realIds.get(x.id) } : x)
        }
      }));
      _refreshData();
      toast(`${items.length} lançamentos importados!`);
    } catch (e) {
      console.error('bulkAddFinancas error:', e);
      throw e; // o modal de importação mostra o erro e mantém a tela aberta
    }
  },

  /**
   * Lança as despesas fixas do mês. Negócio: sempre automático. Pessoal: só com
   * "Lançar automaticamente" ligado. Despesas pausadas nunca são lançadas.
   */
  runFinancialAutomations: async (loadedData = null, loadedConfig = null) => {
    const { isSyncingAutomations, toast } = get();
    if (isSyncingAutomations) return;

    set({ isSyncingAutomations: true });

    try {
      const dataSource = loadedData || get().data;
      const configSource = loadedConfig || get().configData;
      const monthKey = getCurrentMonthKey();
      const createdNegocio = [];
      const createdPessoal = [];
      const updatedFixaIds = [];

      for (const despesa of (dataSource.despesasFixas || [])) {
        if (!despesa?.id || despesa.ativo === false) continue;
        const isNegocio = despesa.contexto === 'negocio';
        if (!isNegocio && !configSource.lancarDespesasAuto) continue;

        const targetList = isNegocio ? (dataSource.negocio || []) : (dataSource.pessoal || []);
        const targetCol = isNegocio ? 'negocio' : 'pessoal';

        const alreadyByUltimo = despesa.ultimoLancamento === monthKey;
        const alreadyInList = !!findLancamentoFixa(despesa, monthKey, targetList);
        if (alreadyByUltimo || alreadyInList) {
          if (!alreadyByUltimo && alreadyInList && !despesa.isMock) {
            updatedFixaIds.push(despesa.id);
            updateDoc(uDoc('despesasFixas', despesa.id), { ultimoLancamento: monthKey, modificadoEm: serverTimestamp() }).catch(() => {});
          }
          continue;
        }
        if (despesa.isMock) continue;

        const payload = buildLancamentoFixa(despesa);
        updatedFixaIds.push(despesa.id);
        const res = await addDoc(uCol(targetCol), payload);
        await updateDoc(uDoc('despesasFixas', despesa.id), { ultimoLancamento: monthKey, modificadoEm: serverTimestamp() }).catch(() => {});
        const createdObj = { id: res.id, ...payload, criadoEm: new Date().toISOString(), modificadoEm: new Date().toISOString() };
        if (isNegocio) createdNegocio.push(createdObj);
        else createdPessoal.push(createdObj);
      }

      if (createdNegocio.length || createdPessoal.length || updatedFixaIds.length) {
        set(s => ({
          realData: {
            ...s.realData,
            negocio: [...createdNegocio, ...s.realData.negocio],
            pessoal: [...createdPessoal, ...s.realData.pessoal],
            despesasFixas: s.realData.despesasFixas.map(d =>
              updatedFixaIds.includes(d.id) ? { ...d, ultimoLancamento: monthKey } : d
            ),
          }
        }));
        get()._refreshData();
      }
    } catch (e) {
      toast('Erro na automação: ' + e.message, 'error');
    } finally {
      set({ isSyncingAutomations: false });
    }
  },

  /** Cria agora os lançamentos do mês das despesas fixas (ativas) de um contexto. */
  lancarDespesasMensais: async (contexto) => {
    const { data, toast } = get();
    const now = new Date();
    const monthKey = getCurrentMonthKey(now);
    let count = 0;

    for (const d of (data.despesasFixas || [])) {
      const ctx = d.contexto === 'negocio' ? 'negocio' : 'pessoal';
      if (contexto && ctx !== contexto) continue;
      if (d.ativo === false || d.isMock) continue;
      const alreadyExists = d.ultimoLancamento === monthKey || !!findLancamentoFixa(d, monthKey, data[ctx]);
      if (alreadyExists) continue;
      const payload = buildLancamentoFixa(d, now);
      const res = await addDoc(uCol(ctx), payload);
      await updateDoc(uDoc('despesasFixas', d.id), { ultimoLancamento: monthKey, modificadoEm: serverTimestamp() }).catch(() => {});
      set(s => ({
        realData: {
          ...s.realData,
          [ctx]: [{ id: res.id, ...payload, criadoEm: new Date().toISOString() }, ...s.realData[ctx]],
          despesasFixas: s.realData.despesasFixas.map(x => x.id === d.id ? { ...x, ultimoLancamento: monthKey } : x),
        }
      }));
      count++;
    }
    get()._refreshData();
    toast(count ? `${count} despesa(s) fixa(s) lançada(s) neste mês` : 'Todas as despesas fixas deste mês já estão lançadas');
  },

  /** Liga/desliga o lançamento automático das despesas fixas pessoais (salva na hora). */
  setLancarDespesasAuto: async (enabled) => {
    set(s => ({ configData: { ...s.configData, lancarDespesasAuto: !!enabled } }));
    try {
      await setDoc(uDoc('settings', 'main'), { lancarDespesasAuto: !!enabled }, { merge: true });
    } catch (e) {
      get().toast('Erro ao salvar: ' + e.message, 'error');
    }
    if (enabled) get().runFinancialAutomations();
  },

  /** Liga/desliga uma preferência simples de settings/main (ex.: pfContarNegocio). */
  setConfigFlag: async (key, value) => {
    set(s => ({ configData: { ...s.configData, [key]: value } }));
    try {
      await setDoc(uDoc('settings', 'main'), { [key]: value }, { merge: true });
    } catch (e) {
      get().toast('Erro ao salvar: ' + e.message, 'error');
    }
  },

  // ── ATIVIDADES DE MANUTENÇÃO ──

  /**
   * Salva (cria ou edita) uma atividade de manutenção em uma recorrência.
   * Cada atividade guarda `limiteHorasNaEpoca` (snapshot do limite no lançamento),
   * para que alterações futuras no limite não reinterpretem meses já registrados.
   */
  saveAtividadeManutencao: async (recorrenciaId, atividade, closeModalAfter = true) => {
    const { data, toast, closeModal } = get();
    const rec = data.recorrencia.find(r => r.id === recorrenciaId);
    if (!rec) return toast('Recorrência não encontrada', 'error');

    if (!atividade.descricao?.trim()) return toast('Descrição da atividade é obrigatória.', 'error');
    const minutos = parseInt(atividade.minutos) || 0;
    if (minutos <= 0) return toast('Informe o tempo gasto em minutos (mínimo 1 minuto).', 'error');
    if (!atividade.data) return toast('Data da atividade é obrigatória.', 'error');

    const atividades = Array.isArray(rec.atividades) ? [...rec.atividades] : [];
    const now = new Date().toISOString();

    let novasAtividades;
    if (atividade.id) {
      novasAtividades = atividades.map(a =>
        a.id === atividade.id
          ? { ...a, descricao: atividade.descricao.trim(), minutos, data: atividade.data, modificadoEm: now }
          : a
      );
    } else {
      const novaAtividade = {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        descricao: atividade.descricao.trim(),
        minutos,
        data: atividade.data,
        limiteHorasNaEpoca: rec.limiteHoras || null,
        criadoEm: now,
        modificadoEm: now,
      };
      novasAtividades = [novaAtividade, ...atividades];
    }

    patchItem('recorrencia', recorrenciaId, { atividades: novasAtividades });
    if (closeModalAfter) closeModal();
    toast(atividade.id ? 'Atividade atualizada!' : 'Atividade registrada!');
  },

  deleteAtividadeManutencao: async (recorrenciaId, atividadeId) => {
    const { data, toast, showConfirm } = get();
    const rec = data.recorrencia.find(r => r.id === recorrenciaId);
    if (!rec) return toast('Recorrência não encontrada', 'error');

    const confirmed = await showConfirm('Excluir atividade?', 'O tempo registrado será removido do controle do mês.', false);
    if (!confirmed) return;

    patchItem('recorrencia', recorrenciaId, { atividades: (rec.atividades || []).filter(a => a.id !== atividadeId) });
    toast('Atividade excluída!');
  },
  });
};
