import test from 'node:test';
import assert from 'node:assert/strict';
import { semana, tipoDia, tarefasDoDia, dataLocal as d } from '../js/rotina.js';

const A = '2026-11-23';
const cfg = {
  ancoraA: A,
  clientes: ['C1', 'C2'],
  rotinas: [
    { id: 'rel', titulo: 'Relatório', area: 'Tráfego', quando: { tipoDia: 'cedo' }, inicio: '07:30', fim: '08:59', vence: '09:00', porCliente: true },
    { id: 'off', titulo: 'Desligada', area: 'Casa', quando: {}, inicio: '10:00', fim: '11:00', ativa: false },
    { id: 'mensal', titulo: 'Mensal', area: 'Tráfego', quando: { ultimoDiaDoMes: true }, inicio: '09:00', fim: '18:00' },
  ],
};

test('semanas alternam a partir da âncora', () => {
  assert.equal(semana(d('2026-11-26'), A), 'A');
  assert.equal(semana(d('2026-11-29'), A), 'A');
  assert.equal(semana(d('2026-11-30'), A), 'B');
  assert.equal(semana(d('2026-12-07'), A), 'A');
  assert.equal(semana(d('2026-11-16'), A), 'B');
});

test('tipo do dia inverte entre semana A e B', () => {
  assert.equal(tipoDia(d('2026-11-23'), A), 'tarde');
  assert.equal(tipoDia(d('2026-11-26'), A), 'cedo');
  assert.equal(tipoDia(d('2026-11-30'), A), 'cedo');
  assert.equal(tipoDia(d('2026-12-01'), A), 'tarde');
  assert.equal(tipoDia(d('2026-11-28'), A), 'fds');
});

test('rotina por cliente gera um item por cliente; desligada não gera', () => {
  const itens = tarefasDoDia(cfg, d('2026-11-26'));
  assert.deepEqual(itens.map((t) => t.rid), ['rel:C1:2026-11-26', 'rel:C2:2026-11-26']);
  assert.equal(itens[0].titulo, '[C1] Relatório');
  assert.equal(itens[0].due.getHours(), 9);
  assert.deepEqual(itens[0].bloco, { inicio: '07:30', fim: '08:59' });
  assert.equal(itens[0].expira, false);
});

test('último dia do mês', () => {
  const tem = (s) => tarefasDoDia(cfg, d(s)).some((t) => t.rid.startsWith('mensal'));
  assert.equal(tem('2026-11-30'), true);
  assert.equal(tem('2026-11-29'), false);
});

test('rotina sem vence usa o fim do bloco', () => {
  const [t] = tarefasDoDia(cfg, d('2026-11-30')).filter((x) => x.rid.startsWith('mensal'));
  assert.equal(t.due.getHours(), 18);
});
