import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDailyOutreach, computeTodayAbordagens, dailyOutreachGoal, outreachDay, wasApproachedOn,
} from '../src/utils/crmAnalyticsUtils.js';

// Horários locais mantêm o teste válido em qualquer fuso do executor.
const day = '2026-11-25';
const late = new Date(2026, 10, 25, 23, 50);
const next = new Date(2026, 10, 26, 0, 1);
const transition = { statusAnterior: 'Novo', statusNovo: 'Abordado', data: late.toISOString() };

test('data civil, instante ISO e timestamp Firestore respeitam o dia local', () => {
  for (const value of [day, late, late.toISOString(), { seconds: late.getTime() / 1000 }]) {
    assert.equal(outreachDay(value), day);
  }
  assert.equal(outreachDay(next.toISOString()), '2026-11-26');
  assert.equal(outreachDay('sem data'), '');
});

test('lista e gráfico contam um lead uma vez no dia, inclusive após mudar de etapa', () => {
  const leads = [
    { status: 'Fechado', historicoStatus: [transition] },
    { dataAbordagem: day },
    { interacoes: [
      { tipo: 'abordagem_inicial', criadoEm: late.toISOString() },
      { tipo: 'abordagem_inicial', data: late.toISOString() },
      { tipo: 'abordagem_inicial', data: next.toISOString() },
      { tipo: 'follow_up', data: late.toISOString() },
    ], historicoStatus: [transition], dataAbordagem: day },
  ];
  assert.equal(leads.filter(l => wasApproachedOn(l, day)).length, 3);
  assert.equal(computeTodayAbordagens(leads, day), 3);
  assert.deepEqual(computeDailyOutreach(leads, 2, '2026-11-26'), [
    { date: day, abordagens: 3, followUps: 1, total: 4 },
    { date: '2026-11-26', abordagens: 1, followUps: 0, total: 1 },
  ]);
});

test('importação apenas com status, edição e follow-up isolado não são abordagens', () => {
  const lead = {
    status: 'Abordado', ultimoContato: day, modificadoEm: day,
    historicoStatus: [{ ...transition, statusAnterior: null }],
    interacoes: [{ tipo: 'follow_up', data: day }],
  };
  assert.equal(wasApproachedOn(lead, day), false);
});

test('a meta configurada tem prioridade sobre a chave legada e o padrão', () => {
  assert.equal(dailyOutreachGoal({ metaDiariaAbordagens: 8, metaAbordagensDia: 12 }), 8);
  assert.equal(dailyOutreachGoal({ metaAbordagensDia: '12' }), 12);
  assert.equal(dailyOutreachGoal({}), 10);
});
