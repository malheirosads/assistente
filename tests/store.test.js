import test from 'node:test';
import assert from 'node:assert/strict';
import { criarStore } from '../js/store.js';

function memoria() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
const rotina = { ancoraA: '2026-11-23', clientes: ['C1'], rotinas: [] };

test('ida e volta de config, rotina, paciente, fila e foco', () => {
  const mem = memoria();
  const s = criarStore(mem);
  s.salvarConfig({ trelloKey: 'k' });
  s.salvarConfig({ modelo: 'm' });
  assert.deepEqual(s.config(), { trelloKey: 'k', modelo: 'm' });
  s.salvarRotina(rotina);
  assert.deepEqual(s.rotina(), rotina);
  s.salvarPaciente('c1', 'Ana Teste');
  assert.equal(s.paciente('c1'), 'Ana Teste');
  const item = s.enfileirar({ texto: 'a' });
  assert.equal(s.fila().length, 1);
  s.remover(item.id);
  assert.deepEqual(s.fila(), []);
  s.salvarFoco({ cardId: 'c1', inicioTimer: 5 });
  assert.deepEqual(criarStore(mem).foco(), { cardId: 'c1', inicioTimer: 5 });
});

test('rascunho sobrevive', () => {
  const mem = memoria();
  criarStore(mem).salvarRascunho('não perder');
  assert.equal(criarStore(mem).rascunho(), 'não perder');
});

test('backup não leva chaves e restaura rotina e pacientes', () => {
  const s = criarStore(memoria());
  s.salvarConfig({ trelloKey: 'SEGREDO', trelloToken: 'SEGREDO2', geminiKey: 'SEGREDO3' });
  s.salvarRotina(rotina);
  s.salvarPaciente('c1', 'Ana Teste');
  const copia = s.exportar();
  assert.ok(!copia.includes('SEGREDO'));
  const novo = criarStore(memoria());
  novo.importar(copia);
  assert.deepEqual(novo.rotina(), rotina);
  assert.equal(novo.paciente('c1'), 'Ana Teste');
});

test('importar lixo falha sem alterar nada', () => {
  const s = criarStore(memoria());
  s.salvarRotina(rotina);
  assert.throws(() => s.importar('lixo'));
  assert.throws(() => s.importar('{"x":1}'));
  assert.deepEqual(s.rotina(), rotina);
});

test('rotina inválida é rejeitada', () => {
  const s = criarStore(memoria());
  assert.throws(() => s.salvarRotina({}));
  assert.throws(() => s.salvarRotina({ ancoraA: '2026-11-23', clientes: [], rotinas: [{ id: 'x' }] }));
  assert.equal(s.rotina(), null);
});

test('dado corrompido devolve o padrão', () => {
  const mem = memoria();
  mem.setItem('ap.config', '{quebrado');
  mem.setItem('ap.fila', '{quebrado');
  const s = criarStore(mem);
  assert.deepEqual(s.config(), {});
  assert.deepEqual(s.fila(), []);
});
