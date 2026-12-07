// node --test tests/finance-utils.test.mjs
// Regras financeiras centrais (src/utils/financeUtils.js): datas, recorrência, MRR e status de pagamento.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addMonthsClamped, isRecorrenciaDueInCompetencia, computeMRR, getRecorrenciaVencimento, isRecorrenciaVencendo,
  nextRenovacaoAfterPayment, normalizeProjetoPagamento, isLancamentoPago, financeDuplicateKey,
  metaInvestimentoDoPeriodo, computeGarantidoMes, localISO, diffDaysLocal, computePFMetrics,
} from '../src/utils/financeUtils.js';

test('parcelas mensais não pulam meses curtos', () => {
  assert.equal(addMonthsClamped('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonthsClamped('2028-01-31', 1), '2028-02-29');
  assert.equal(addMonthsClamped('2026-11-12', 2), '2027-01-12');
  assert.equal(addMonthsClamped('2026-12-31', 3), '2027-03-31');
});

test('contrato só cobra nas competências do ciclo e a partir do início', () => {
  const tri = { status: 'Ativo', periodicidade: 'Trimestral', renovacao: '2026-12-10', valor: 300 };
  assert.deepEqual(['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-03'].map(k => isRecorrenciaDueInCompetencia(tri, k)),
    [true, false, false, true, false, true]);
  const anual = { status: 'Ativo', periodicidade: 'Anual', renovacao: '2027-03-01', valor: 1200 };
  assert.equal(isRecorrenciaDueInCompetencia(anual, '2026-03'), true);
  assert.equal(isRecorrenciaDueInCompetencia(anual, '2026-04'), false);
  const mensal = { status: 'Ativo', periodicidade: 'Mensal', dataInicio: '2026-11-05', valor: 100 };
  assert.equal(isRecorrenciaDueInCompetencia(mensal, '2026-10'), false);
  assert.equal(isRecorrenciaDueInCompetencia(mensal, '2026-11'), true);
  assert.equal(isRecorrenciaDueInCompetencia({ ...mensal, status: 'Inativo' }, '2026-11'), false);
});

test('MRR usa o valor mensal equivalente de cada periodicidade', () => {
  assert.equal(computeMRR([
    { status: 'Ativo', valor: 100 },
    { status: 'Ativo', valor: 300, periodicidade: 'Trimestral' },
    { status: 'Ativo', valor: 600, periodicidade: 'Semestral' },
    { status: 'Ativo', valor: 1200, periodicidade: 'Anual' },
    { status: 'Inativo', valor: 999 },
  ]), 400);
});

test('próxima cobrança: mensal pula meses pagos; periódico anda pelo ciclo', () => {
  const today = new Date(2026, 10, 20, 12);
  const mensal = { id: 'm', status: 'Ativo', vencimento: '10', dataInicio: '2026-10-01', valor: 100 };
  const pagoOut = { tipo: 'Receita', recorrenciaId: 'm', competencia: '2026-10', data: '2026-10-10' };
  assert.equal(localISO(getRecorrenciaVencimento(mensal, [], today)), '2026-10-10');
  assert.equal(localISO(getRecorrenciaVencimento(mensal, [pagoOut], today)), '2026-11-10');
  assert.equal(isRecorrenciaVencendo(mensal, [pagoOut], today), true); // atrasada
  const pagoNov = { ...pagoOut, competencia: '2026-11', data: '2026-11-10' };
  assert.equal(localISO(getRecorrenciaVencimento(mensal, [pagoOut, pagoNov], today)), '2026-12-10');
  assert.equal(isRecorrenciaVencendo(mensal, [pagoOut, pagoNov], today), false);

  const tri = { id: 't', status: 'Ativo', periodicidade: 'Trimestral', renovacao: '2026-11-15', valor: 300 };
  assert.equal(localISO(getRecorrenciaVencimento(tri, [], today)), '2026-11-15');
  const pagoTri = { tipo: 'Receita', recorrenciaId: 't', competencia: '2026-11', data: '2026-11-15' };
  assert.equal(localISO(getRecorrenciaVencimento(tri, [pagoTri], today)), '2027-02-15');
  assert.equal(diffDaysLocal(new Date(2026, 10, 20, 23), today), 0);
});

test('renovação só avança ao quitar o ciclo atual ou posterior', () => {
  const anual = { periodicidade: 'Anual', renovacao: '2026-11-10' };
  assert.equal(nextRenovacaoAfterPayment(anual, '2026-11'), '2027-11-10');
  assert.equal(nextRenovacaoAfterPayment(anual, '2025-11'), null);
  assert.equal(nextRenovacaoAfterPayment({ periodicidade: 'Trimestral', renovacao: '2026-11-30' }, '2026-11'), '2027-02-28');
  assert.equal(nextRenovacaoAfterPayment({ periodicidade: 'Mensal', renovacao: '2026-11-10' }, '2026-11'), null);
});

test('status de pagamento explícito, com fallback para receitas antigas', () => {
  const today = '2026-11-20';
  assert.equal(isLancamentoPago({ tipo: 'Receita', data: '2026-11-01', pago: false }, today), false);
  assert.equal(isLancamentoPago({ tipo: 'Receita', data: '2026-11-01' }, today), true);
  assert.equal(isLancamentoPago({ tipo: 'Receita', data: '2026-12-01' }, today), false);
  assert.equal(isLancamentoPago({ tipo: 'Despesa', data: '2026-11-01' }, today), false);
  assert.equal(isLancamentoPago({ tipo: 'Despesa', data: '2026-12-01', pago: true }, today), true);
});

test('nomes de pagamento de projeto e duplicados de importação', () => {
  assert.equal(normalizeProjetoPagamento('50% adiantado'), 'Parcial (50%)');
  assert.equal(normalizeProjetoPagamento(''), 'Pendente');
  assert.equal(normalizeProjetoPagamento('Pago'), 'Pago');
  assert.equal(
    financeDuplicateKey({ tipo: 'Receita', data: '2026-11-01', valor: '100', descricao: ' Manutenção  Site ' }),
    financeDuplicateKey({ tipo: 'Receita', data: '2026-11-01', valor: 100, descricao: 'manutencao site' }),
  );
});

test('meta de investimento acompanha o período e garantido do mês não duplica recorrência', () => {
  assert.equal(metaInvestimentoDoPeriodo(1500, '10'), 1500);
  assert.equal(metaInvestimentoDoPeriodo(1500, ''), 18000);
  const g = computeGarantidoMes({
    recorrencia: [{ id: 'r', status: 'Ativo', valor: 100 }],
    negocio: [
      { tipo: 'Receita', data: '2026-11-10', valor: 100, recorrenciaId: 'r' },
      { tipo: 'Receita', data: '2026-11-15', valor: 500, projetoId: 'p' },
    ],
    monthKey: '2026-11',
  });
  assert.deepEqual(g, { recorrenciaValor: 100, parcelasValor: 500, garantido: 600 });
});

test('PF pode somar o resultado do negócio (recebido − despesas) às entradas', () => {
  const pessoal = [
    { tipo: 'Despesa', valor: 1000, data: '2026-12-05', pago: true },
    { tipo: 'Receita', valor: 100, data: '2026-12-02', pago: true },
  ];
  const negocio = [
    { tipo: 'Receita', valor: 3000, valorLiquido: 2900, data: '2026-12-03', pago: true },
    { tipo: 'Receita', valor: 500, data: '2026-12-20', pago: false }, // ainda não recebida
    { tipo: 'Despesa', valor: 400, data: '2026-12-04' },
    { tipo: 'Receita', valor: 999, data: '2026-11-30', pago: true }, // fora do mês
  ];
  const opts = { ano: '2026', mes: '11', today: '2026-12-07' }; // mes é 0-based (11 = dezembro)
  const sem = computePFMetrics(pessoal, opts);
  assert.equal(sem.entradas, 100);
  const com = computePFMetrics(pessoal, { ...opts, negocio });
  assert.equal(com.negocioRecebido, 2900);
  assert.equal(com.negocioDespesas, 400);
  assert.equal(com.negocioResultado, 2500);
  assert.equal(com.entradas, 2600);
  assert.equal(com.saldo, 1600);
});
