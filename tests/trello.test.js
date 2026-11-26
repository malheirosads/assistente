import test from 'node:test';
import assert from 'node:assert/strict';
import { criarTrello } from '../js/trello.js';

const resposta = (status, corpo) => ({ ok: status < 300, status, json: async () => corpo, text: async () => String(corpo) });

test('usa a API do Trello com chave e token', async () => {
  const pedidos = [];
  const t = criarTrello({ key: 'K', token: 'T', fetch: async (u, o) => { pedidos.push([new URL(u), o]); return resposta(200, { id: '1' }); } });
  await t.criarCartao({ idList: 'l', name: 'A & B', due: null });
  const [url, opcoes] = pedidos[0];
  assert.ok(url.href.startsWith('https://api.trello.com/1/cards?'));
  assert.equal(url.searchParams.get('key'), 'K');
  assert.equal(url.searchParams.get('token'), 'T');
  const corpo = new URLSearchParams(opcoes.body);
  assert.equal(corpo.get('name'), 'A & B');
  assert.equal(corpo.has('due'), false);
  assert.equal(opcoes.method, 'POST');
});

test('erros claros e sem vazar o token', async () => {
  const com = (fetch) => criarTrello({ key: 'K', token: 'SEGREDO', fetch });
  await assert.rejects(com(async () => resposta(401, 'invalid token')).eu(), /Chave ou token do Trello inválido/);
  await assert.rejects(com(async () => { throw new TypeError('x'); }).eu(), /Sem conexão com o Trello/);
  await assert.rejects(com(async () => resposta(400, 'limite de quadros')).eu(), (e) => /limite de quadros/.test(e.message) && !e.message.includes('SEGREDO'));
});
