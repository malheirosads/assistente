import { el, campo, anexar } from '../dom.js';
import { AREAS, listaPorPrazo } from '../sync.js';

// Tenta enviar o que está na fila; sem rede, os itens ficam guardados.
// O envio passa pela sincronização, que roda uma de cada vez (sem duplicar).
export async function tentarEnviar(ctx) {
  if (ctx.trello) await ctx.recarregar();
  if (!ctx.store.fila().length) return true;
  ctx.avisar(`${ctx.erro ?? 'Configure o Trello em Mais.'} Guardei no aparelho e envio depois.`);
  return false;
}

export function montar(raiz, ctx) {
  const texto = el('textarea', {
    placeholder: 'Escreva ou dite tudo o que lembrar, do jeito que vier.',
    value: ctx.store.rascunho(),
    oninput: () => ctx.store.salvarRascunho(texto.value),
  });
  const conferencia = el('div');
  const estado = el('p', { className: 'fraco' });
  const pendentes = ctx.store.fila().length;

  const separar = el('button', {
    className: 'principal',
    onclick: async () => {
      if (!texto.value.trim()) return;
      separar.disabled = true;
      estado.textContent = 'Separando...';
      const r = await ctx.gemini.separar(texto.value.trim(), new Date());
      estado.textContent = r.falhou ? `${r.motivo} Você pode gravar o texto inteiro na Entrada.` : 'Confira antes de gravar.';
      mostrar(r.tarefas);
      separar.disabled = false;
    },
  }, 'Separar');

  function mostrar(tarefas) {
    const linhas = tarefas.map((t) => {
      const titulo = el('input', { value: t.titulo.replace(/\s*\n\s*/g, '; ') });
      const area = el('select', {}, el('option', { value: '' }, 'Sem área'), AREAS.map((a) => el('option', { value: a }, a)));
      area.value = t.area ?? '';
      const prazo = el('input', { type: 'datetime-local', value: t.prazo ?? '' });
      const caixa = el('div', { className: 'caixa' },
        campo('Tarefa', titulo), campo('Área', area), campo('Prazo', prazo),
        el('button', { onclick: () => { caixa.remove(); linha.excluida = true; } }, 'Excluir'));
      const linha = { titulo, area, prazo, passo: t.passo, caixa, excluida: false };
      return linha;
    });
    const gravar = el('button', {
      className: 'principal',
      onclick: async () => {
        gravar.disabled = true;
        const validas = linhas.filter((l) => !l.excluida && l.titulo.value.trim());
        for (const l of validas) {
          ctx.store.enfileirar({
            dados: {
              titulo: l.titulo.value.trim(), area: l.area.value || null, passo: l.passo,
              due: l.prazo.value || null, lista: listaPorPrazo(l.prazo.value || null, new Date()),
            },
          });
        }
        texto.value = '';
        ctx.store.salvarRascunho('');
        conferencia.replaceChildren();
        const enviou = await tentarEnviar(ctx);
        estado.textContent = enviou ? `${validas.length} tarefa(s) gravada(s).` : 'Guardado no aparelho.';
      },
    }, 'Gravar');
    conferencia.replaceChildren(...linhas.map((l) => l.caixa), gravar);
  }

  anexar(raiz,
    el('h1', {}, 'Despejar'),
    el('p', { className: 'alerta' }, 'Não escreva nomes de pacientes ou clientes.'),
    texto, separar, estado,
    pendentes > 0 && el('p', { className: 'fraco' }, `${pendentes} item(ns) aguardando envio.`),
    conferencia,
    ctx.store.fila().filter((i) => i.erro).map((i) => el('div', { className: 'caixa' },
      el('p', {}, i.dados.titulo),
      el('p', { className: 'alerta' }, i.erro),
      el('div', { className: 'linha' },
        el('button', { onclick: async () => { ctx.store.reenviar(i.id); await tentarEnviar(ctx); ctx.desenhar(); } }, 'Tentar de novo'),
        el('button', { onclick: () => { ctx.store.remover(i.id); ctx.desenhar(); } }, 'Descartar')))),
  );
}
