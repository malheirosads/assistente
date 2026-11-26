// Ligação entre as regras do app e o quadro do Trello.
import { isoDia, tarefasDoDia } from './rotina.js';

export const NOME_QUADRO = 'Assistente';
export const LISTAS = ['Entrada', 'Hoje', 'Esta semana', 'Aguardando alguém', 'Feito'];
export const AREAS = ['Trabalho', 'Tráfego', 'Casa', 'Cirurgia', 'Saúde'];
const CORES = ['blue', 'purple', 'green', 'red', 'orange'];

export async function prepararQuadro(trello, store) {
  const quadros = (await trello.listarQuadros()).filter((q) => !q.closed && q.name === NOME_QUADRO);
  const quadro = quadros.find((q) => q.id === store.config().boardId)
    ?? quadros[0] ?? await trello.criarQuadro(NOME_QUADRO);
  store.salvarConfig({ boardId: quadro.id });

  const listas = Object.fromEntries((await trello.listas(quadro.id)).map((l) => [l.name, l.id]));
  for (const nome of LISTAS) listas[nome] ??= (await trello.criarLista(quadro.id, nome)).id;
  const etiquetas = Object.fromEntries((await trello.etiquetas(quadro.id)).map((e) => [e.name, e.id]));
  for (const [i, nome] of AREAS.entries()) {
    etiquetas[nome] ??= (await trello.criarEtiqueta(quadro.id, nome, CORES[i])).id;
  }
  return { id: quadro.id, listas, etiquetas, membro: (await trello.eu()).id };
}

// Os dados do app ficam na última linha da descrição.
function lerDesc(desc = '') {
  const linhas = desc.split('\n');
  const ultima = linhas.at(-1) ?? '';
  if (ultima.startsWith('app:')) {
    try {
      return { texto: linhas.slice(0, -1).join('\n'), extra: JSON.parse(ultima.slice(4)) };
    } catch { /* editado à mão: ignora */ }
  }
  return { texto: desc, extra: {} };
}
const escreverDesc = (texto, extra) => [texto, `app:${JSON.stringify(extra)}`].filter(Boolean).join('\n');

function paraTarefa(c, quadro) {
  const nomeDe = (mapa, id) => Object.keys(mapa).find((n) => mapa[n] === id) ?? null;
  const { texto, extra } = lerDesc(c.desc);
  const due = c.due ? new Date(c.due) : null;
  const adiada = extra.adiadaAte ? new Date(extra.adiadaAte) : null;
  return {
    id: c.id,
    titulo: c.name,
    desc: texto,
    area: (c.idLabels ?? []).map((id) => nomeDe(quadro.etiquetas, id)).find(Boolean) ?? null,
    lista: nomeDe(quadro.listas, c.idList),
    due,
    bloco: extra.bloco ?? null,
    rid: extra.rid ?? null,
    expira: extra.expira === true,
    passo: extra.passo ?? null,
    // Se o prazo foi mudado no Trello, o adiamento deixa de valer
    adiadaAte: adiada && due && adiada.getTime() === due.getTime() ? adiada : null,
    checklist: (c.checklists ?? []).flatMap((l) => l.checkItems.map((i) => ({ nome: i.name, feito: i.state === 'complete' }))),
  };
}

export async function lerTarefas(trello, quadro) {
  return (await trello.cartoes(quadro.id)).map((c) => paraTarefa(c, quadro));
}

export async function criarTarefa(trello, quadro, t) {
  const due = t.due ? new Date(t.due).toISOString() : null;
  const extra = {};
  for (const k of ['rid', 'bloco', 'expira', 'passo']) if (t[k]) extra[k] = t[k];
  const longo = t.titulo.length > 500;
  const texto = [longo ? t.titulo : '', t.desc ?? ''].filter(Boolean).join('\n');
  const cartao = await trello.criarCartao({
    idList: quadro.listas[t.lista ?? 'Entrada'],
    name: longo ? `${t.titulo.slice(0, 497)}...` : t.titulo,
    desc: Object.keys(extra).length ? escreverDesc(texto, extra) : texto,
    ...(due ? { due, dueReminder: 5, idMembers: quadro.membro } : {}),
    ...(quadro.etiquetas[t.area] ? { idLabels: quadro.etiquetas[t.area] } : {}),
  });
  if (t.checklist?.length) {
    try {
      await trello.criarChecklist(cartao.id, 'Passos', t.checklist);
    } catch {
      // O cartão já existe: repetir duplicaria. Os passos vão como comentário.
      await trello.comentar(cartao.id, `Passos:\n${t.checklist.join('\n')}`).catch(() => {});
    }
  }
  return cartao;
}

export async function criarRotinasDoDia(trello, quadro, config, data) {
  const inicioDoDia = new Date(data.getFullYear(), data.getMonth(), data.getDate()).toISOString();
  const cartoes = [...await trello.cartoes(quadro.id), ...await trello.arquivados(quadro.id, inicioDoDia)];
  const existentes = new Set(cartoes.map((c) => lerDesc(c.desc).extra.rid).filter(Boolean));
  for (const t of tarefasDoDia(config, data)) {
    if (!existentes.has(t.rid)) await criarTarefa(trello, quadro, { ...t, lista: 'Hoje' });
  }
}

export const concluir = (trello, quadro, id) =>
  trello.atualizarCartao(id, { idList: quadro.listas.Feito, dueComplete: true });

export async function adiar(trello, quadro, tarefa, motivo, ate) {
  const extra = { adiadaAte: ate.toISOString() };
  for (const k of ['rid', 'bloco', 'expira', 'passo']) if (tarefa[k]) extra[k] = tarefa[k];
  await trello.atualizarCartao(tarefa.id, {
    due: ate.toISOString(), desc: escreverDesc(tarefa.desc ?? '', extra), dueReminder: 0, idMembers: quadro.membro,
  });
  await trello.comentar(tarefa.id, `Adiado: ${motivo.trim()}`);
}

export async function enviarFila(trello, store, quadro) {
  let recusa = null;
  for (const item of store.fila().filter((i) => !i.erro)) {
    try {
      const cartao = await criarTarefa(trello, quadro, item.dados);
      if (item.paciente) store.salvarPaciente(cartao.id, item.paciente);
      store.remover(item.id);
    } catch (e) {
      // Recusa deste item: separa e segue. Falha geral (rede, chave, limite): para.
      if (![400, 404, 413, 414].includes(e.status)) throw e;
      store.marcarFalha(item.id, e.message);
      recusa = e;
    }
  }
  if (recusa) throw recusa;
}

export function listaPorPrazo(prazo, agora) {
  if (!prazo) return 'Entrada';
  return isoDia(new Date(prazo)) <= isoDia(agora) ? 'Hoje' : 'Esta semana';
}

export const mover = (trello, quadro, id, lista, due) => trello.atualizarCartao(id, {
  idList: quadro.listas[lista],
  ...(due ? { due: due.toISOString(), dueReminder: 5, idMembers: quadro.membro } : {}),
});

// Feito antigo sai do quadro para a leitura não crescer sem fim
export async function arquivarAntigos(trello, tarefas, agora) {
  const corte = agora.getTime() - 7 * 86400000;
  for (const t of tarefas) {
    if (t.lista === 'Feito' && t.due && t.due.getTime() < corte) await trello.arquivar(t.id);
  }
}
