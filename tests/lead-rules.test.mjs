import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLeadApproached, isLeadClosed, leadNeedsReply, isFollowUpDue, phoneKey, phoneDDD,
  computeTaxaConversao, computePendingResponseLeads,
} from '../src/utils/crmAnalyticsUtils.js';

test('lead abordado: status de contato, data de abordagem ou interação de abordagem', () => {
  assert.equal(isLeadApproached({ status: 'Novo' }), false);
  assert.equal(isLeadApproached({}), false);
  assert.equal(isLeadApproached({ status: 'Abordado' }), true);
  assert.equal(isLeadApproached({ status: 'Fechado' }), true);
  assert.equal(isLeadApproached({ status: 'Novo', dataAbordagem: '2026-12-01' }), true);
  assert.equal(isLeadApproached({ status: 'Perdido', interacoes: [{ tipo: 'abordagem_inicial' }] }), true);
  // Perdido sem nunca ter sido contatado não entra na base de conversão.
  assert.equal(isLeadApproached({ status: 'Perdido' }), false);
});

test('lead fechado/perdido é considerado encerrado', () => {
  assert.equal(isLeadClosed({ status: 'Fechado' }), true);
  assert.equal(isLeadClosed({ status: 'Perdido' }), true);
  assert.equal(isLeadClosed({ status: 'Follow-up' }), false);
});

test('"respondeu" só vale enquanto a última interação for a resposta do lead', () => {
  const resposta = { tipo: 'resposta_recebida', data: '2026-12-02T10:00:00' };
  const followUp = { tipo: 'follow_up', data: '2026-12-03T10:00:00' };
  assert.equal(leadNeedsReply({ status: 'Abordado', interacoes: [resposta] }), true);
  assert.equal(leadNeedsReply({ status: 'Abordado', interacoes: [resposta, followUp] }), false);
  assert.equal(leadNeedsReply({ status: 'Fechado', interacoes: [resposta] }), false);
  assert.equal(computePendingResponseLeads([
    { status: 'Abordado', interacoes: [resposta] },
    { status: 'Abordado', interacoes: [resposta, followUp] },
  ]), 1);
});

test('retorno vence no dia agendado e some quando o lead é encerrado', () => {
  const today = '2026-12-07';
  assert.equal(isFollowUpDue({ status: 'Follow-up', proximoContato: '2026-12-07' }, today), true);
  assert.equal(isFollowUpDue({ status: 'Follow-up', proximoContato: '2026-12-01' }, today), true);
  assert.equal(isFollowUpDue({ status: 'Follow-up', proximoContato: '2026-12-08' }, today), false);
  assert.equal(isFollowUpDue({ status: 'Perdido', proximoContato: '2026-12-01' }, today), false);
  assert.equal(isFollowUpDue({ status: 'Follow-up' }, today), false);
});

test('telefone: chave ignora o 55 e a formatação; DDD sai da chave', () => {
  assert.equal(phoneKey('+55 (11) 98888-7777'), phoneKey('11988887777'));
  assert.equal(phoneKey('123'), '');
  assert.equal(phoneDDD('+55 41 3333-4444'), '41');
  assert.equal(phoneDDD('5541999998888'), '41');
  assert.equal(phoneDDD('41999998888'), '41');
  assert.equal(phoneDDD('99998888'), '');
});

test('taxa de conversão usa apenas leads abordados como base', () => {
  const leads = [
    { status: 'Fechado' },
    { status: 'Abordado' },
    { status: 'Novo' },
    { status: 'Perdido' },
  ];
  assert.deepEqual(computeTaxaConversao(leads), { taxaConversao: 50, fechados: 1, abordados: 2 });
});
