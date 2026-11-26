import test from 'node:test';
import assert from 'node:assert/strict';
import { criarGemini } from '../js/gemini.js';

const ok = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
const texto = (t) => ok({ candidates: [{ content: { parts: [{ text: t }] } }] });
const com = (fetch) => criarGemini({ key: 'K', modelo: 'models/m', fetch });
const hoje = new Date(2026, 10, 26, 10);

test('chave no cabeçalho e resposta pedida em JSON', async () => {
  let url, opcoes;
  await com(async (u, o) => { url = u; opcoes = o; return texto('{"tarefas":[]}'); }).separar('x', hoje);
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/m:generateContent');
  assert.equal(opcoes.headers['x-goog-api-key'], 'K');
  assert.equal(JSON.parse(opcoes.body).generationConfig.responseMimeType, 'application/json');
});

test('separar converte e descarta área e prazo inválidos', async () => {
  const r = await com(async () => texto(JSON.stringify({ tarefas: [
    { titulo: 'a', area: 'Casa', prazo: '2026-11-27T09:00', passo: 'p' },
    { titulo: 'b', area: 'Outra', prazo: 'amanhã' },
    { titulo: '' },
  ] }))).separar('x', hoje);
  assert.equal(r.falhou, false);
  assert.deepEqual(r.tarefas, [
    { titulo: 'a', area: 'Casa', prazo: '2026-11-27T09:00', passo: 'p' },
    { titulo: 'b', area: null, prazo: null, passo: null },
  ]);
});

for (const [nome, fetch] of [
  ['resposta que não é JSON', async () => texto('claro! aqui vai')],
  ['JSON sem tarefas', async () => texto('{"x":1}')],
  ['limite 429', async () => ({ ok: false, status: 429, json: async () => ({}) })],
  ['chave errada 400', async () => ({ ok: false, status: 400, json: async () => ({}) })],
  ['sem rede', async () => { throw new TypeError('x'); }],
]) {
  test(`${nome}: o texto original não se perde`, async () => {
    const r = await com(fetch).separar('comprar sabão e ligar', hoje);
    assert.equal(r.falhou, true);
    assert.ok(r.motivo);
    assert.deepEqual(r.tarefas, [{ titulo: 'comprar sabão e ligar', area: null, prazo: null, passo: null }]);
  });
}

test('quebrar devolve até 7 passos, ou lista vazia em erro', async () => {
  const passos = Array.from({ length: 9 }, (_, i) => `p${i}`);
  assert.equal((await com(async () => texto(JSON.stringify({ passos }))).quebrar('t')).length, 7);
  assert.deepEqual(await com(async () => { throw new TypeError('x'); }).quebrar('t'), []);
});

test('modelos: só os que geram texto', async () => {
  const g = com(async () => ok({ models: [
    { name: 'models/a', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/b', supportedGenerationMethods: ['embedContent'] },
  ] }));
  assert.deepEqual(await g.modelos(), ['models/a']);
});
