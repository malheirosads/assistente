import test from 'node:test';
import assert from 'node:assert/strict';
import { escolherAgora, travaValida } from '../js/prioridade.js';
import { prepararQuadro, lerTarefas, criarTarefa, criarRotinasDoDia, enviarFila, mover, arquivarAntigos } from '../js/sync.js';
import { criarTrello } from '../js/trello.js';
import { criarTrelloFalso } from '../js/trello-falso.js';
import { criarStore } from '../js/store.js';
import { salvarArquivo } from '../js/arquivo.js';

const em = (dia, h, m = 0) => new Date(2026, 10, dia, h, m);
const t = (id, extra = {}) => ({ id, titulo: id, lista: 'Hoje', due: em(26, 18), bloco: null, expira: false, adiadaAte: null, ...extra });
function memoria() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}
async function montar() {
  const trello = criarTrelloFalso();
  const store = criarStore(memoria());
  return { trello, store, quadro: await prepararQuadro(trello, store) };
}

test('C1: sem nada para agora, a Entrada aparece para triagem', () => {
  const entrada = [t('f2', { lista: 'Entrada', due: null }), t('f1', { lista: 'Entrada', due: null })];
  const s = escolherAgora(entrada, em(26, 10), null);
  assert.equal(s.atual, null);
  assert.equal(s.triagem.id, 'f1');
  assert.equal(s.naEntrada, 2);
  assert.equal(escolherAgora([...entrada, t('a')], em(26, 10), null).triagem, null);
});

test('C1: triagem move para Hoje ou para outro dia', async () => {
  const { trello, quadro } = await montar();
  const c = await criarTarefa(trello, quadro, { titulo: 'x', lista: 'Entrada' });
  await mover(trello, quadro, c.id, 'Esta semana', em(28, 9));
  const [x] = await lerTarefas(trello, quadro);
  assert.equal(x.lista, 'Esta semana');
  assert.deepEqual(x.due, em(28, 9));
});

test('I1: trava de outro dia é solta', () => {
  assert.equal(travaValida({ cardId: 'a', dia: '2026-11-26' }, em(26, 8)), 'a');
  assert.equal(travaValida({ cardId: 'a', dia: '2026-11-25' }, em(26, 8)), null);
  assert.equal(travaValida(null, em(26, 8)), null);
});

test('I1: avisa o que vence enquanto a tarefa está travada', () => {
  const lista = [t('travada'), t('relatorio', { due: em(26, 10, 20) }), t('longe', { due: em(26, 15) })];
  const s = escolherAgora(lista, em(26, 10), 'travada');
  assert.equal(s.atual.id, 'travada');
  assert.equal(s.urgente.id, 'relatorio');
  assert.equal(escolherAgora([t('a'), t('b')], em(26, 10), 'a').urgente, null);
});

test('I3: última lista fica no aparelho com as datas', () => {
  const mem = memoria();
  criarStore(mem).guardarTarefas([t('a', { adiadaAte: em(26, 9) })]);
  const [a] = criarStore(mem).tarefasGuardadas();
  assert.deepEqual(a.due, em(26, 18));
  assert.deepEqual(a.adiadaAte, em(26, 9));
});

test('I4: campos vão no corpo, não na URL', async () => {
  let url, opcoes;
  const api = criarTrello({ key: 'K', token: 'T', fetch: async (u, o) => { url = new URL(u); opcoes = o; return { ok: true, status: 200, json: async () => ({}) }; } });
  await api.criarCartao({ idList: 'l', name: 'ção'.repeat(3000) });
  assert.equal(url.searchParams.has('name'), false);
  assert.equal(new URLSearchParams(opcoes.body).get('idList'), 'l');
});

test('I4: item recusado não trava a fila', async () => {
  const { trello, store, quadro } = await montar();
  store.enfileirar({ dados: { titulo: 'ruim', lista: 'Entrada' } });
  store.enfileirar({ dados: { titulo: 'bom', lista: 'Entrada' } });
  const original = trello.criarCartao;
  trello.criarCartao = async (p) => {
    if (p.name === 'ruim') throw Object.assign(new Error('recusado'), { status: 400 });
    return original(p);
  };
  await assert.rejects(enviarFila(trello, store, quadro), /recusado/);
  assert.deepEqual(store.fila().map((i) => [i.dados.titulo, i.erro]), [['ruim', 'recusado']]);
  assert.deepEqual(trello.estado.cartoes.map((c) => c.name), ['bom']);
  await enviarFila(trello, store, quadro);
  store.reenviar(store.fila()[0].id);
  assert.equal(store.fila()[0].erro, undefined);
});

test('I4: título enorme é encurtado e o texto inteiro vai na descrição', async () => {
  const { trello, quadro } = await montar();
  const longo = 'a'.repeat(900);
  await criarTarefa(trello, quadro, { titulo: longo, lista: 'Entrada' });
  assert.ok(trello.estado.cartoes[0].name.length <= 500);
  assert.ok(trello.estado.cartoes[0].desc.includes(longo));
});

test('I5: backup usa o compartilhar do iPhone quando existe', async () => {
  let enviado;
  await salvarArquivo('x.json', '{}', { canShare: () => true, share: async (d) => { enviado = d; } }, null);
  assert.equal(enviado.files[0].name, 'x.json');
});

test('I6: leitura usa só cartões abertos e não duplica arquivados do dia', async () => {
  const urls = [];
  const api = criarTrello({ key: 'K', token: 'T', fetch: async (u) => { urls.push(new URL(u)); return { ok: true, status: 200, json: async () => [] }; } });
  await api.cartoes('b');
  await api.arquivados('b', '2026-11-26T00:00:00.000Z');
  assert.equal(urls[0].pathname, '/1/boards/b/cards/open');
  assert.equal(urls[1].pathname, '/1/boards/b/cards/closed');
  assert.equal(urls[1].searchParams.get('since'), '2026-11-26T00:00:00.000Z');
});

test('I6: Feito com mais de 7 dias é arquivado', async () => {
  const { trello, quadro } = await montar();
  await criarTarefa(trello, quadro, { titulo: 'velho', lista: 'Feito', due: em(10, 9) });
  await criarTarefa(trello, quadro, { titulo: 'novo', lista: 'Feito', due: em(25, 9) });
  await arquivarAntigos(trello, await lerTarefas(trello, quadro), em(26, 9));
  assert.deepEqual((await lerTarefas(trello, quadro)).map((x) => x.titulo), ['novo']);
});
