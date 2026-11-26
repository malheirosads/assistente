import { el, campo, paraCampoData, anexar } from '../dom.js';
import { escolherAgora, travaValida, validarAdiar } from '../prioridade.js';
import { semana, isoDia } from '../rotina.js';
import { concluir, adiar, mover } from '../sync.js';

const CINCO_MIN = 5 * 60 * 1000;
let relogio = null;

const hora = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dia = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export function montar(raiz, ctx) {
  clearInterval(relogio);
  const agora = new Date();
  const rotina = ctx.store.rotina();
  const cabecalho = agora.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  raiz.append(el('p', { className: 'fraco' }, rotina ? `${cabecalho} · Semana ${semana(agora, rotina.ancoraA)}` : cabecalho));

  if (!ctx.trello) {
    raiz.append(el('p', {}, 'Configure o Trello em Mais.'));
    return;
  }
  if (!rotina) raiz.append(el('p', { className: 'alerta' }, 'Importe sua rotina em Mais.'));

  const foco = ctx.store.foco();
  const { atual, depois, urgente, triagem, naEntrada } = escolherAgora(ctx.tarefas, agora, travaValida(foco, agora));

  if (!atual) {
    let texto = 'Nada agora.';
    if (ctx.carregando) texto = 'Carregando...';
    else if (ctx.erro) texto = 'Não consegui carregar.';
    raiz.append(el('h1', {}, texto));
    if (depois) raiz.append(el('p', { className: 'fraco' }, `Mais tarde: ${depois} tarefa(s)`));
    if (triagem && ctx.board) raiz.append(cartaoTriagem(ctx, triagem, naEntrada));
    raiz.append(el('button', { onclick: () => ctx.recarregar() }, 'Atualizar'));
    return;
  }
  // Trava: esta tarefa fica até Feito ou Adiar
  if (travaValida(foco, agora) !== atual.id) ctx.store.salvarFoco({ cardId: atual.id, dia: isoDia(agora), inicioTimer: null });

  const vencida = atual.due && atual.due < agora;
  const quando = atual.due && isoDia(atual.due) !== isoDia(agora) ? `${dia(atual.due)} às ${hora(atual.due)}` : atual.due && hora(atual.due);
  const extra = el('div');
  const botoes = [];

  const executar = async (acao) => {
    botoes.forEach((b) => { b.disabled = true; });
    try {
      await acao();
      extra.replaceChildren();
      ctx.store.salvarFoco(null);
      await ctx.recarregar();
    } catch (e) {
      ctx.avisar(e.message);
      botoes.forEach((b) => { b.disabled = false; });
    }
  };

  const cronometro = el('div');
  const mostrarCronometro = (inicio) => {
    const visor = el('p', { className: 'cronometro' });
    const atualizar = () => {
      const resta = Math.max(0, inicio + CINCO_MIN - Date.now());
      const s = Math.ceil(resta / 1000);
      visor.textContent = resta ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '5 minutos feitos. Continue.';
      if (!resta) clearInterval(relogio);
    };
    cronometro.replaceChildren(visor);
    clearInterval(relogio);
    relogio = setInterval(atualizar, 1000);
    atualizar();
  };

  const comecar = el('button', {
    className: 'principal',
    onclick: () => {
      const inicio = Date.now();
      ctx.store.salvarFoco({ cardId: atual.id, dia: isoDia(agora), inicioTimer: inicio });
      mostrarCronometro(inicio);
    },
  }, 'COMEÇAR');

  const feito = el('button', { onclick: () => executar(() => concluir(ctx.trello, ctx.board, atual.id)) }, 'Feito');

  const adiarBotao = el('button', {
    onclick: () => {
      const motivo = el('input', { placeholder: 'Por que vai adiar?' });
      const ate = el('input', { type: 'datetime-local', value: paraCampoData(new Date(Date.now() + 3600000)) });
      const erro = el('p', { className: 'alerta' });
      const confirmar = el('button', {
        className: 'principal',
        onclick: () => {
          const novo = new Date(ate.value);
          erro.textContent = validarAdiar(motivo.value, novo, new Date()) ?? '';
          if (!erro.textContent) executar(() => adiar(ctx.trello, ctx.board, atual, motivo.value, novo));
        },
      }, 'Confirmar adiamento');
      botoes.push(confirmar);
      extra.replaceChildren(el('div', { className: 'caixa', 'data-aberto': '1' },
        campo('Motivo', motivo), campo('Novo horário', ate), erro, confirmar));
      motivo.focus();
    },
  }, 'Adiar');

  const quebrar = el('button', {
    onclick: async () => {
      quebrar.disabled = true;
      quebrar.textContent = 'Pensando...';
      try {
        const passos = await ctx.gemini.quebrar(atual.titulo);
        if (!passos.length) throw new Error('Não consegui quebrar agora. Tente mais tarde.');
        await ctx.trello.criarChecklist(atual.id, 'Passos', passos);
        await ctx.recarregar();
      } catch (e) {
        ctx.avisar(e.message);
        quebrar.disabled = false;
        quebrar.textContent = 'Quebrar';
      }
    },
  }, 'Quebrar');
  botoes.push(feito, adiarBotao);

  anexar(raiz,
    el('div', { className: 'caixa' },
      el('p', { className: 'fraco' }, `AGORA · ${atual.area ?? 'Sem área'}`),
      el('h1', {}, atual.titulo),
      vencida
        ? el('p', { className: 'alerta' }, `Venceu: ${quando}. Faça agora.`)
        : quando && el('p', {}, `Até ${quando}`),
      atual.passo && el('p', {}, `Primeiro passo: ${atual.passo}`),
      atual.checklist.length > 0 && el('ul', {}, atual.checklist.map((i) => el('li', {}, i.nome))),
      cronometro,
      comecar,
      el('div', { className: 'linha' }, feito, adiarBotao, quebrar),
    ),
    extra,
    urgente && el('p', { className: 'alerta' }, `Também vence: ${urgente.titulo} às ${hora(urgente.due)}`),
    el('p', { className: 'fraco' }, `Depois: ${depois} tarefa(s)`),
    naEntrada > 0 && el('p', { className: 'fraco' }, `Na Entrada: ${naEntrada}`),
  );

  if (foco?.cardId === atual.id && foco.inicioTimer) mostrarCronometro(foco.inicioTimer);
}

// Item sem prazo: a decisão é aqui, para nada sumir na Entrada
function cartaoTriagem(ctx, tarefa, total) {
  const data = el('input', { type: 'datetime-local' });
  const caixa = el('div', { className: 'caixa' });
  const agir = (acao) => async () => {
    try {
      await acao();
      caixa.remove();
      await ctx.recarregar();
    } catch (e) { ctx.avisar(e.message); }
  };
  anexar(caixa,
    el('p', { className: 'fraco' }, `DECIDA AGORA · Entrada (${total})`),
    el('h1', {}, tarefa.titulo),
    el('button', { className: 'principal', onclick: agir(() => mover(ctx.trello, ctx.board, tarefa.id, 'Hoje')) }, 'Fazer hoje'),
    campo('Ou escolha outro dia', data),
    el('div', { className: 'linha' },
      el('button', {
        onclick: () => {
          const quando = new Date(data.value);
          if (Number.isNaN(quando.getTime()) || quando <= new Date()) return ctx.avisar('Escolha um dia no futuro.');
          return agir(() => mover(ctx.trello, ctx.board, tarefa.id, 'Esta semana', quando))();
        },
      }, 'Agendar'),
      el('button', { onclick: agir(() => ctx.trello.arquivar(tarefa.id)) }, 'Descartar')),
  );
  // Não redesenhar enquanto a data está sendo escolhida
  data.addEventListener('focus', () => caixa.setAttribute('data-aberto', '1'));
  return caixa;
}
