import { criarStore } from './store.js';
import { criarTrello } from './trello.js';
import { criarTrelloFalso } from './trello-falso.js';
import { criarGemini } from './gemini.js';
import { prepararQuadro, lerTarefas, criarRotinasDoDia, enviarFila, arquivarAntigos } from './sync.js';
import { escolherAgora } from './prioridade.js';
import * as agora from './telas/agora.js';
import * as despejar from './telas/despejar.js';
import * as mais from './telas/mais.js';

const TELAS = { agora, despejar, mais };
const demo = new URLSearchParams(location.search).has('demo');
// A demonstração usa um armazenamento separado do real
const armazenamento = demo
  ? { getItem: (k) => localStorage.getItem(`demo.${k}`), setItem: (k, v) => localStorage.setItem(`demo.${k}`, v) }
  : localStorage;

const store = criarStore(armazenamento);
// Começa com a última lista conhecida: aparece na hora e sem internet
const ctx = { store, demo, trello: null, gemini: null, board: null, tarefas: store.tarefasGuardadas(), erro: null, carregando: false };
let aba = 'agora';
let emAndamento = null;

function geminiDemo() {
  return {
    modelos: async () => ['models/demonstracao-flash'],
    separar: async (texto) => ({
      falhou: false,
      tarefas: texto.split(/[\n,;]+/).map((t) => t.trim()).filter(Boolean).map((titulo) => ({ titulo, area: 'Casa', prazo: null, passo: null })),
    }),
    quebrar: async () => ['Separar o material', 'Fazer a primeira parte', 'Conferir'],
  };
}

function criarClientes() {
  const c = store.config();
  if (demo) {
    const salvo = JSON.parse(armazenamento.getItem('trello') ?? 'null') ?? undefined;
    ctx.trello = criarTrelloFalso(salvo, (estado) => armazenamento.setItem('trello', JSON.stringify(estado)));
    ctx.gemini = geminiDemo();
    return;
  }
  ctx.trello = c.trelloKey && c.trelloToken ? criarTrello({ key: c.trelloKey, token: c.trelloToken }) : null;
  ctx.gemini = criarGemini({ key: c.geminiKey ?? '', modelo: c.modelo ?? '' });
  ctx.board = null;
}

ctx.avisar = (mensagem) => {
  const caixa = document.getElementById('aviso');
  caixa.textContent = mensagem ?? '';
  caixa.hidden = !mensagem;
};

async function sincronizar() {
  if (!ctx.trello) return;
  ctx.board ??= await prepararQuadro(ctx.trello, store);
  let falhaFila = null;
  await enviarFila(ctx.trello, store, ctx.board).catch((e) => { falhaFila = e; });
  const rotina = store.rotina();
  if (rotina) await criarRotinasDoDia(ctx.trello, ctx.board, rotina, new Date());
  const tarefas = await lerTarefas(ctx.trello, ctx.board);
  const { expiradas } = escolherAgora(tarefas, new Date(), null);
  for (const t of expiradas) await ctx.trello.arquivar(t.id);
  await arquivarAntigos(ctx.trello, tarefas, new Date());
  ctx.tarefas = tarefas.filter((t) => !expiradas.some((e) => e.id === t.id));
  store.guardarTarefas(ctx.tarefas);
  if (falhaFila) throw falhaFila;
}

// Uma sincronização por vez: duas em paralelo duplicariam as rotinas
ctx.recarregar = async () => {
  while (emAndamento) await emAndamento;
  ctx.carregando = true;
  emAndamento = sincronizar()
    .then(() => { ctx.erro = null; ctx.avisar(null); })
    .catch((e) => {
      // Mapa de listas pode estar velho: refaz na próxima vez
      if (e.status >= 400 && e.status < 500) ctx.board = null;
      ctx.erro = e.message;
      ctx.avisar(e.message);
    })
    .finally(() => { ctx.carregando = false; emAndamento = null; });
  await emAndamento;
  // Não redesenha as outras abas para não apagar o que está sendo digitado
  if (aba === 'agora' && !document.querySelector('[data-aberto]')) desenhar();
};

ctx.reconfigurar = async () => { criarClientes(); await ctx.recarregar(); };

function desenhar() {
  const tela = document.getElementById('tela');
  tela.replaceChildren();
  TELAS[aba].montar(tela, ctx);
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.aba === aba) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}
ctx.desenhar = desenhar;

async function iniciar() {
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  if (demo && !store.rotina()) store.salvarRotina(await (await fetch('exemplo-rotina.json')).json());
  criarClientes();
  if (!ctx.trello) aba = 'mais';
  for (const b of document.querySelectorAll('nav button')) {
    b.addEventListener('click', () => { aba = b.dataset.aba; desenhar(); });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ctx.recarregar(); });
  window.addEventListener('online', () => ctx.recarregar());
  // Reavalia o horário sem apagar um formulário aberto
  setInterval(() => {
    if (aba === 'agora' && !document.hidden && !document.querySelector('[data-aberto]')) desenhar();
  }, 30000);
  setInterval(() => { if (!document.hidden) ctx.recarregar(); }, 300000);
  desenhar();
  await ctx.recarregar();
}

iniciar();
