import test from 'node:test';
import assert from 'node:assert/strict';
import { criarGemini, escolherModelo } from '../js/gemini.js';

const texto = { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"tarefas":[{"titulo":"a"}]}' }] } }] }) };
const falha = (status) => ({ ok: false, status, json: async () => ({}) });
const com = (fetch) => criarGemini({ key: 'K', modelo: 'models/m', fetch, espera: async () => {} });

for (const [status, mensagem] of [[503, /sobrecarregado/], [500, /sobrecarregado/], [404, /Troque o modelo/], [429, /limite/], [400, /chave/], [403, /chave/]]) {
  test(`erro ${status} tem a mensagem certa`, async () => {
    const r = await com(async () => falha(status)).separar('x', new Date());
    assert.match(r.motivo, mensagem);
  });
}

test('sobrecarga: tenta mais uma vez e funciona', async () => {
  const respostas = [falha(503), texto];
  const r = await com(async () => respostas.shift()).separar('x', new Date());
  assert.equal(r.falhou, false);
});

test('não repete erro de chave', async () => {
  let n = 0;
  await com(async () => { n += 1; return falha(400); }).separar('x', new Date());
  assert.equal(n, 1);
});

test('escolhe um modelo leve e estável, e respeita o já escolhido', () => {
  const lista = ['models/gemini-2.5-pro', 'models/gemini-2.5-flash', 'models/gemini-3.1-flash-lite', 'models/gemini-3.5-flash-lite'];
  assert.equal(escolherModelo(lista, ''), 'models/gemini-3.5-flash-lite');
  assert.equal(escolherModelo(lista, 'models/gemini-2.5-flash'), 'models/gemini-2.5-flash');
  assert.equal(escolherModelo(['models/gemini-9-pro', 'models/gemini-9-flash-lite-preview', 'models/gemini-9-flash-tts', 'models/gemini-9-flash-lite'], ''), 'models/gemini-9-flash-lite');
  assert.equal(escolherModelo(['models/gemini-9-flash-image', 'models/gemini-9-flash'], 'models/sumiu'), 'models/gemini-9-flash');
  assert.equal(escolherModelo(['models/x'], ''), 'models/x');
});
