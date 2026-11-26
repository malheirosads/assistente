import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararQuadro, lerTarefas, criarTarefa, criarRotinasDoDia, concluir, adiar, enviarFila, listaPorPrazo } from '../js/sync.js';
import { criarTrelloFalso } from '../js/trello-falso.js';
import { criarStore } from '../js/store.js';
import { dataLocal as d } from '../js/rotina.js';

function memoria() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}
const config = {
  ancoraA: '2026-11-23', clientes: ['C1'],
  rotinas: [{ id: 'r', titulo: 'Rotina', area: 'Casa', quando: {}, inicio: '09:00', fim: '10:00', passo: 'um', expira: true }],
};
async function montar() {
  const trello = criarTrelloFalso();
  const store = criarStore(memoria());
  const quadro = await prepararQuadro(trello, store);
  return { trello, store, quadro };
}

test('prepara o quadro uma única vez e não toca em outros', async () => {
  const trello = criarTrelloFalso();
  const antigo = await trello.criarQuadro('Processo antigo');
  const store = criarStore(memoria());
  await prepararQuadro(trello, store);
  await prepararQuadro(trello, store);
  assert.equal(trello.estado.quadros.length, 2);
  assert.deepEqual(trello.estado.listas.map((l) => l.name), ['Entrada', 'Hoje', 'Esta semana', 'Aguardando alguém', 'Feito']);
  assert.equal(trello.estado.etiquetas.length, 5);
  assert.ok(trello.estado.listas.every((l) => l.idBoard !== antigo.id));
  store.salvarConfig({ boardId: antigo.id });
  assert.notEqual((await prepararQuadro(trello, store)).id, antigo.id);
});

test('rotinas do dia não duplicam, nem depois de arquivadas', async () => {
  const { trello, quadro } = await montar();
  await criarRotinasDoDia(trello, quadro, config, d('2026-11-26'));
  await criarRotinasDoDia(trello, quadro, config, d('2026-11-26'));
  assert.equal(trello.estado.cartoes.length, 1);
  await trello.arquivar(trello.estado.cartoes[0].id);
  await criarRotinasDoDia(trello, quadro, config, d('2026-11-26'));
  assert.equal(trello.estado.cartoes.length, 1);
  await criarRotinasDoDia(trello, quadro, config, d('2026-11-30'));
  assert.equal(trello.estado.cartoes.length, 2);
});

test('cartão volta como tarefa, com aviso de prazo', async () => {
  const { trello, quadro } = await montar();
  await criarRotinasDoDia(trello, quadro, config, d('2026-11-26'));
  const [t] = await lerTarefas(trello, quadro);
  assert.equal(t.lista, 'Hoje');
  assert.equal(t.area, 'Casa');
  assert.equal(t.rid, 'r:2026-11-26');
  assert.equal(t.expira, true);
  assert.equal(t.passo, 'um');
  assert.deepEqual(t.bloco, { inicio: '09:00', fim: '10:00' });
  assert.equal(t.due.getHours(), 10);
  const [c] = trello.estado.cartoes;
  assert.equal(c.idMembers, 'eu');
  assert.equal(typeof c.dueReminder, 'number');
});

test('linha de dados ilegível é ignorada', async () => {
  const { trello, quadro } = await montar();
  await trello.criarCartao({ idList: quadro.listas.Hoje, name: 'manual', desc: 'texto\napp:{quebrado' });
  const [t] = await lerTarefas(trello, quadro);
  assert.equal(t.titulo, 'manual');
  assert.equal(t.rid, null);
});

test('concluir move para Feito', async () => {
  const { trello, quadro } = await montar();
  const c = await criarTarefa(trello, quadro, { titulo: 'x', area: 'Casa', lista: 'Hoje' });
  await concluir(trello, quadro, c.id);
  assert.equal((await lerTarefas(trello, quadro))[0].lista, 'Feito');
});

test('adiar grava novo prazo e motivo; mudar o prazo no Trello desfaz', async () => {
  const { trello, quadro } = await montar();
  await criarRotinasDoDia(trello, quadro, config, d('2026-11-26'));
  const [t] = await lerTarefas(trello, quadro);
  const ate = new Date(2026, 10, 27, 9, 0);
  await adiar(trello, quadro, t, 'reunião', ate);
  const [depois] = await lerTarefas(trello, quadro);
  assert.deepEqual(depois.adiadaAte, ate);
  assert.deepEqual(depois.due, ate);
  assert.equal(depois.rid, t.rid);
  assert.equal(trello.estado.comentarios[0].text, 'Adiado: reunião');
  await trello.atualizarCartao(t.id, { due: new Date(2026, 10, 26, 8).toISOString() });
  assert.equal((await lerTarefas(trello, quadro))[0].adiadaAte, null);
});

test('fila só remove o que foi enviado', async () => {
  const { trello, store, quadro } = await montar();
  store.enfileirar({ dados: { titulo: 'a', lista: 'Entrada' } });
  store.enfileirar({ dados: { titulo: 'b', lista: 'Entrada' } });
  const original = trello.criarCartao;
  trello.criarCartao = async (p) => { if (p.name === 'b') throw new Error('sem rede'); return original(p); };
  await assert.rejects(enviarFila(trello, store, quadro), /sem rede/);
  assert.deepEqual(store.fila().map((i) => i.dados.titulo), ['b']);
});

test('fila guarda o paciente só no aparelho', async () => {
  const { trello, store, quadro } = await montar();
  store.enfileirar({ dados: { titulo: 'Receber freela', lista: 'Aguardando alguém' }, paciente: 'Fulano Teste' });
  await enviarFila(trello, store, quadro);
  assert.equal(store.paciente(trello.estado.cartoes[0].id), 'Fulano Teste');
  assert.ok(!JSON.stringify(trello.estado).includes('Fulano'));
});

test('lista conforme o prazo', () => {
  const agora = new Date(2026, 10, 26, 10);
  assert.equal(listaPorPrazo(null, agora), 'Entrada');
  assert.equal(listaPorPrazo('2026-11-26T18:00', agora), 'Hoje');
  assert.equal(listaPorPrazo('2026-11-25T18:00', agora), 'Hoje');
  assert.equal(listaPorPrazo('2026-11-28T09:00', agora), 'Esta semana');
});

test('áreas usam nomes genéricos', async () => {
  const { trello } = await montar();
  assert.deepEqual(trello.estado.etiquetas.map((e) => e.name), ['Trabalho', 'Tráfego', 'Casa', 'Cirurgia', 'Saúde']);
});
