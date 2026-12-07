// node --test tests/notifications.test.mjs
// Central de notificações: alertas derivados dos dados (src/utils/notificationRules.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeAlerts, applyNotifState, pruneNotifState, groupAlerts, describeWhen, notifPrefs, buildEmailDigest,
} from '../src/utils/notificationRules.js';

const NOW = new Date(2026, 11, 7, 10, 0); // 07/12/2026 10:00 local
const keys = (list) => list.map(a => a.key).sort();
const base = (extra = {}) => ({ data: { lembretes: [], recorrencia: [], negocio: [], pessoal: [], projetos: [], leads: [], despesasFixas: [], ...extra }, configData: {}, now: NOW });

test('mensalidade: aparece dentro da antecedência e some quando é paga', () => {
  const rec = { id: 'r1', cliente: 'Ana', plano: 'Hospedagem', valor: 100, vencimento: '9', status: 'Ativo', dataInicio: '2026-12-01' };
  const longe = { ...rec, id: 'r2', vencimento: '25' };
  const a = computeAlerts(base({ recorrencia: [rec, longe] }));
  assert.deepEqual(a.filter(x => x.categoria === 'recebimentos').map(x => x.key), ['rec:r1:2026-12']);
  assert.equal(a[0].dias, 2);
  assert.match(a[0].detalhe, /NF pendente/);

  const pago = { id: 'n1', tipo: 'Receita', recorrenciaId: 'r1', competencia: '2026-12', valor: 100, data: '2026-12-07', pago: true, nf: 'pendente' };
  const b = computeAlerts(base({ recorrencia: [rec], negocio: [pago] }));
  assert.ok(!b.some(x => x.key.startsWith('rec:r1')), 'mensalidade paga não alerta');
  const nf = b.find(x => x.key === 'nf:r1:2026-12');
  assert.ok(nf, 'recebida sem NF vira alerta de NF');
  assert.equal(nf.dias, 0);
  assert.equal(nf.quick.type, 'nfEmitida');

  const emitida = { ...rec, competencias: { '2026-12': { nfEmitida: true } } };
  assert.equal(computeAlerts(base({ recorrencia: [emitida], negocio: [pago] })).length, 0);
});

test('mensalidade atrasada de um mês anterior é urgente', () => {
  const rec = { id: 'r1', cliente: 'Ana', valor: 100, vencimento: '1', status: 'Ativo', dataInicio: '2026-11-01',
    competencias: { '2026-11': { nfEmitida: true } } };
  const pagoDez = { id: 'n', tipo: 'Receita', recorrenciaId: 'r1', competencia: '2026-12', valor: 100, data: '2026-12-01', pago: true, nf: 'sim' };
  const [a] = computeAlerts(base({ recorrencia: [rec], negocio: [pagoDez] }));
  assert.equal(a.key, 'rec:r1:2026-11');
  assert.equal(a.severity, 'danger');
  assert.match(describeWhen(a), /Atrasado há 36 dias/);
});

test('contas: pendentes entram, pagas, de cartão e investimentos não', () => {
  const pessoal = [
    { id: 'p1', tipo: 'Despesa', descricao: 'Aluguel', valor: 1800, data: '2026-12-05', pago: false },
    { id: 'p2', tipo: 'Despesa', descricao: 'Internet', valor: 100, data: '2026-12-09', pago: false },
    { id: 'p3', tipo: 'Despesa', descricao: 'Mercado', valor: 600, data: '2026-12-06', cartao: true },
    { id: 'p4', tipo: 'Despesa', descricao: 'Luz', valor: 200, data: '2026-12-03', pago: true },
    { id: 'p5', tipo: 'Despesa', descricao: 'Tesouro', valor: 1000, data: '2026-12-02', investimento: true, pago: false },
    { id: 'p6', tipo: 'Despesa', descricao: 'Viagem', valor: 900, data: '2026-12-20', pago: false },
  ];
  const a = computeAlerts(base({ pessoal }));
  assert.deepEqual(keys(a), ['conta:pessoal:p1:2026-12-05', 'conta:pessoal:p2:2026-12-09']);
  assert.equal(a.find(x => x.key.includes('p1')).severity, 'danger');
  assert.equal(a.find(x => x.key.includes('p2')).severity, 'info');
});

test('projetos: só ativos, atrasado é urgente', () => {
  const projetos = [
    { id: 'a', descricao: 'Site', prazo: '2026-12-01', status: 'Em andamento' },
    { id: 'b', descricao: 'Loja', prazo: '2026-12-01', status: 'Concluído' },
    { id: 'c', descricao: 'App', prazo: '2026-12-07', status: 'Em andamento' },
  ];
  const a = computeAlerts(base({ projetos }));
  assert.deepEqual(keys(a), ['proj:a:2026-12-01', 'proj:c:2026-12-07']);
  assert.equal(a[0].key, 'proj:a:2026-12-01');
  assert.deepEqual(Object.keys(groupAlerts(a)).map(k => groupAlerts(a)[k].length), [1, 1, 0]);
});

test('módulo desligado, categoria desligada e notificações desligadas', () => {
  const ctx = base({ projetos: [{ id: 'a', prazo: '2026-12-01', status: 'Em andamento' }] });
  assert.equal(computeAlerts({ ...ctx, configData: { modules: { projetos: false } } }).length, 0);
  assert.equal(computeAlerts({ ...ctx, configData: { notifCategorias: { projetos: false } } }).length, 0);
  assert.equal(computeAlerts({ ...ctx, configData: { notifEnabled: false } }).length, 0);
  assert.equal(computeAlerts(ctx).length, 1);
});

test('lembrete: fica na lista no dia, mas só é anunciado no horário do aviso', () => {
  const lembretes = [
    { id: 'l1', titulo: 'Ligar', prazo: '2026-12-07', horario: '15:00', avisoValor: 1, avisoUnidade: 'h' },
    { id: 'l2', titulo: 'Reunião', prazo: '2026-12-08', horario: '09:00', avisoValor: 24, avisoUnidade: 'h' },
    { id: 'l3', titulo: 'Futuro', prazo: '2026-12-20' },
    { id: 'l4', titulo: 'Feito', prazo: '2026-12-01', concluido: true },
  ];
  const a = computeAlerts(base({ lembretes }));
  assert.deepEqual(keys(a), ['lembrete:l1:2026-12-07T15:00', 'lembrete:l2:2026-12-08T09:00']);
  const l1 = a.find(x => x.key.startsWith('lembrete:l1'));
  assert.equal(new Date(l1.anunciarEm).getHours(), 14);
  assert.equal(describeWhen(l1), 'Hoje às 15:00');
});

test('retornos de leads viram um alerta só', () => {
  const leads = [
    { id: 'a', nome: 'A', proximoContato: '2026-12-05', status: 'Contatado' },
    { id: 'b', nome: 'B', proximoContato: '2026-12-07', status: 'Contatado' },
    { id: 'c', nome: 'C', proximoContato: '2026-12-10', status: 'Contatado' },
  ];
  const a = computeAlerts(base({ leads }));
  assert.equal(a.length, 1);
  assert.equal(a[0].titulo, '2 retornos de leads para fazer');
  assert.equal(a[0].severity, 'warning');
});

test('estado: dispensado some, adiado volta como não lido, lido fica marcado', () => {
  const alerts = [{ key: 'a', dias: 0 }, { key: 'b', dias: 0 }, { key: 'c', dias: 0 }, { key: 'd', dias: 0 }];
  const state = {
    a: { dispensada: '2026-12-07T09:00:00.000Z' },
    b: { adiadaAte: '2026-12-08T11:00:00.000Z', lida: '2026-12-07T09:00:00.000Z' },
    c: { lida: '2026-12-07T09:00:00.000Z' },
  };
  const now = new Date('2026-12-07T13:00:00.000Z');
  assert.deepEqual(applyNotifState(alerts, state, now).map(a => [a.key, a.lida]), [['c', true], ['d', false]]);
  const depois = new Date('2026-12-08T12:00:00.000Z');
  assert.deepEqual(applyNotifState(alerts, state, depois).map(a => [a.key, a.lida]), [['b', false], ['c', true], ['d', false]]);
  assert.deepEqual(Object.keys(pruneNotifState({ ...state, velho: { lida: '2026-09-01T00:00:00.000Z' } }, now)), ['a', 'b', 'c']);
});

test('lido em "próximo" volta a ser não lido quando vence', () => {
  const state = { x: { lida: '2026-12-05T10:00:00.000Z', lidaNivel: 1 } };
  assert.equal(applyNotifState([{ key: 'x', severity: 'info' }], state)[0].lida, true);
  assert.equal(applyNotifState([{ key: 'x', severity: 'danger' }], state)[0].lida, false);
});

test('preferências padrão e resumo por e-mail com horizonte maior', () => {
  assert.deepEqual(notifPrefs({}).antecedencia, 3);
  assert.equal(notifPrefs({ notifAntecedenciaDias: '7' }).antecedencia, 7);
  const ctx = base({ pessoal: [{ id: 'p', tipo: 'Despesa', descricao: 'IPVA', valor: 900, data: '2026-12-30', pago: false }] });
  assert.equal(computeAlerts(ctx).length, 0);
  const digest = buildEmailDigest(ctx);
  assert.deepEqual(digest, [{ categoria: 'Contas a pagar', titulo: 'IPVA', detalhe: 'R$ 900,00 · Pessoal', data: '2026-12-30', hora: '' }]);
});
