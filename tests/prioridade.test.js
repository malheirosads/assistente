import test from 'node:test';
import assert from 'node:assert/strict';
import { escolherAgora, validarAdiar } from '../js/prioridade.js';

const em = (dia, hora, min = 0) => new Date(2026, 10, dia, hora, min);
const agora = em(26, 10);
const t = (id, extra = {}) => ({
  id, titulo: id, area: 'Casa', lista: 'Hoje', due: em(26, 18), bloco: null,
  rid: null, expira: false, passo: null, adiadaAte: null, ...extra,
});
const r = (lista, travada = null, quando = agora) => escolherAgora(lista, quando, travada);

test('vencida mais antiga vem primeiro', () => {
  const s = r([t('bloco', { bloco: { inicio: '09:00', fim: '11:00' } }), t('v2', { due: em(26, 9) }), t('v1', { due: em(25, 9) })]);
  assert.equal(s.atual.id, 'v1');
  assert.equal(s.depois, 2);
});

test('bloco do horário vence o prazo mais próximo', () => {
  assert.equal(r([t('cedo', { due: em(26, 12) }), t('bloco', { bloco: { inicio: '09:00', fim: '11:00' } })]).atual.id, 'bloco');
});

test('sem bloco nem vencida, menor prazo; empate segue a ordem recebida', () => {
  assert.equal(r([t('b', { due: em(26, 20) }), t('a', { due: em(26, 12) })]).atual.id, 'a');
  assert.equal(r([t('x', { due: null }), t('y', { due: null })]).atual.id, 'x');
});

test('bloco futuro não vira atual', () => {
  const s = r([t('corrida', { bloco: { inicio: '21:00', fim: '22:20' }, due: em(26, 22, 20) })]);
  assert.equal(s.atual, null);
  assert.equal(s.depois, 1);
});

test('Feito, adiada, lista de outro dia e sem prazo ficam de fora', () => {
  const s = r([
    t('feito', { lista: 'Feito' }),
    t('adiada', { adiadaAte: em(26, 15) }),
    t('entrada', { lista: 'Entrada', due: null }),
    t('semana', { lista: 'Esta semana', due: em(28, 9) }),
    t('aguardando', { lista: 'Aguardando alguém', due: em(28, 9) }),
  ]);
  assert.equal(s.atual, null);
  assert.equal(s.depois, 0);
});

test('adiamento vencido volta; Aguardando com prazo de hoje aparece', () => {
  assert.equal(r([t('voltou', { adiadaAte: em(26, 9) })]).atual.id, 'voltou');
  assert.equal(r([t('pagamento', { lista: 'Aguardando alguém' })]).atual.id, 'pagamento');
});

test('rotina de ontem que expira sai; a que não expira fica', () => {
  const passeio = t('p', { expira: true, rid: 'passeio:2026-11-25', due: em(25, 20) });
  const s = r([passeio]);
  assert.equal(s.atual, null);
  assert.deepEqual(s.expiradas.map((x) => x.id), ['p']);
  const casa = t('casa', { due: em(25, 19) });
  const bloco = t('bloco', { bloco: { inicio: '09:00', fim: '11:00' } });
  assert.equal(r([casa, bloco]).atual.id, 'casa');
});

test('rotina que expira continua até o fim do próprio dia', () => {
  const corrida = t('c', { expira: true, due: em(26, 8) });
  assert.equal(r([corrida]).atual.id, 'c');
});

test('tarefa travada continua atual', () => {
  const lista = [t('vencida', { due: em(26, 9) }), t('travada')];
  assert.equal(r(lista, 'travada').atual.id, 'travada');
});

test('adiar exige motivo e horário futuro', () => {
  assert.ok(validarAdiar('', em(27, 9), agora));
  assert.ok(validarAdiar('   ', em(27, 9), agora));
  assert.ok(validarAdiar('reunião', em(25, 9), agora));
  assert.ok(validarAdiar('reunião', new Date('x'), agora));
  assert.equal(validarAdiar('reunião', em(27, 9), agora), null);
});
