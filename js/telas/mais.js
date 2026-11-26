import { el, campo, anexar } from '../dom.js';
import { semana } from '../rotina.js';
import { cartoesDoFreela, linkAgenda } from '../freelas.js';
import { concluir } from '../sync.js';
import { salvarArquivo } from '../arquivo.js';
import { tentarEnviar } from './despejar.js';

const secao = (titulo, aberta, ...filhos) => el('details', { open: aberta }, el('summary', {}, titulo), ...filhos);

function formFreela(ctx) {
  const entradas = {
    dataHora: el('input', { type: 'datetime-local', required: true }),
    hospital: el('input', { required: true }),
    medico: el('input', { required: true }),
    paciente: el('input', { required: true, autocomplete: 'off' }),
    procedimento: el('input', { required: true }),
    funcao: el('select', {}, el('option', {}, '1º instrumentador'), el('option', {}, 'Instrumentador auxiliar')),
    representante: el('input', { required: true }),
    valor: el('input', { inputMode: 'decimal' }),
  };
  const rotulos = {
    dataHora: 'Data e hora', hospital: 'Hospital', medico: 'Médico',
    paciente: 'Paciente (primeiro e segundo nome, fica só neste aparelho)',
    procedimento: 'Procedimento', funcao: 'Função', representante: 'Representante comercial', valor: 'Valor (opcional)',
  };
  const depois = el('div');
  const form = el('form', {
    onsubmit: async (ev) => {
      ev.preventDefault();
      const f = Object.fromEntries(Object.entries(entradas).map(([k, c]) => [k, c.value.trim()]));
      f.dataHora = new Date(f.dataHora);
      const { preparo, pagamento } = cartoesDoFreela(f);
      for (const dados of [preparo, pagamento]) ctx.store.enfileirar({ dados, paciente: f.paciente });
      form.reset();
      const link = linkAgenda({
        titulo: `Cirurgia: ${f.procedimento}`, inicio: f.dataHora,
        fim: new Date(f.dataHora.getTime() + 3 * 3600000), local: f.hospital,
      });
      const enviou = await tentarEnviar(ctx);
      depois.replaceChildren(
        el('p', {}, enviou ? 'Freela registrado.' : 'Freela guardado no aparelho.'),
        el('a', { className: 'botao', href: link, target: '_blank', rel: 'noreferrer' }, 'Adicionar à agenda'),
      );
    },
  }, Object.entries(entradas).map(([k, c]) => campo(rotulos[k], c)), el('button', { type: 'submit', className: 'principal' }, 'Registrar freela'));
  return secao('Novo freela', false, form, depois);
}

function aReceber(ctx) {
  const abertos = ctx.tarefas.filter((t) => t.titulo.startsWith('Receber freela:') && t.lista !== 'Feito');
  return secao(`Freelas a receber (${abertos.length})`, false, abertos.map((t) => {
    const paciente = ctx.store.paciente(t.id);
    const caixa = el('div', { className: 'caixa' },
      el('strong', {}, t.titulo),
      t.due && el('p', {}, `Receber até ${t.due.toLocaleDateString('pt-BR')}`),
      el('p', { className: 'fraco', style: 'white-space: pre-line' }, t.desc),
      paciente && el('p', {}, `Paciente: ${paciente}`),
      el('button', {
        onclick: async (ev) => {
          ev.target.disabled = true;
          try {
            await concluir(ctx.trello, ctx.board, t.id);
            caixa.remove();
            await ctx.recarregar();
          } catch (e) { ctx.avisar(e.message); ev.target.disabled = false; }
        },
      }, 'Recebido'));
    return caixa;
  }));
}

function rotinas(ctx) {
  const rotina = ctx.store.rotina();
  const arquivo = el('input', {
    type: 'file', accept: '.json,application/json',
    onchange: async () => {
      try {
        ctx.store.salvarRotina(JSON.parse(await arquivo.files[0].text()));
        await ctx.recarregar();
        ctx.desenhar();
      } catch { ctx.avisar('Arquivo de rotina inválido.'); }
    },
  });
  const mudar = (indice, parcial) => {
    const nova = ctx.store.rotina();
    Object.assign(nova.rotinas[indice], parcial);
    ctx.store.salvarRotina(nova);
  };
  const itens = (rotina?.rotinas ?? []).map((r, i) => el('div', { className: 'caixa' },
    el('div', { className: 'linha' },
      el('input', { type: 'checkbox', checked: r.ativa !== false, onchange: (ev) => mudar(i, { ativa: ev.target.checked }) }),
      el('span', {}, r.titulo)),
    el('p', { className: 'fraco' }, descreverQuando(r.quando)),
    el('div', { className: 'linha' },
      el('input', { type: 'time', value: r.inicio, onchange: (ev) => ev.target.value && mudar(i, { inicio: ev.target.value }) }),
      el('input', { type: 'time', value: r.fim, onchange: (ev) => ev.target.value && mudar(i, { fim: ev.target.value, vence: undefined }) }))));
  return secao('Rotinas', !rotina,
    campo('Importar rotina (rotina.json)', arquivo),
    rotina && el('p', { className: 'fraco' }, 'Mudanças valem para os cartões criados a partir de agora.'),
    itens);
}

function descreverQuando(q = {}) {
  const nomes = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  if (q.ultimoDiaDoMes) return 'Último dia do mês';
  if (q.dias) return q.dias.map((d) => nomes[d - 1]).join(', ');
  return { cedo: 'Dias de trabalho cedo', tarde: 'Dias de entrada mais tarde', fds: 'Fim de semana' }[q.tipoDia] ?? 'Todos os dias';
}

function chaves(ctx) {
  const c = ctx.store.config();
  const segredo = (valor) => el('input', { type: 'password', value: valor ?? '', autocomplete: 'off' });
  const trelloKey = segredo(c.trelloKey);
  const trelloToken = segredo(c.trelloToken);
  const geminiKey = segredo(c.geminiKey);
  const modelo = el('select', {}, c.modelo ? el('option', { value: c.modelo }, c.modelo) : el('option', { value: '' }, 'Salve para listar'));
  const estado = el('p', {});
  const salvar = el('button', {
    className: 'principal',
    onclick: async () => {
      ctx.store.salvarConfig({
        trelloKey: trelloKey.value.trim(), trelloToken: trelloToken.value.trim(),
        geminiKey: geminiKey.value.trim(), modelo: modelo.value,
      });
      estado.textContent = 'Testando...';
      await ctx.reconfigurar();
      const linhas = [ctx.erro ? `Trello: ${ctx.erro}` : ctx.trello ? 'Trello conectado.' : 'Falta a chave ou o token do Trello.'];
      if (geminiKey.value.trim()) {
        try {
          const lista = await ctx.gemini.modelos();
          const escolhido = lista.includes(modelo.value) ? modelo.value
            : lista.find((m) => /flash/.test(m) && !/image|tts|live|audio/.test(m)) ?? lista[0];
          modelo.replaceChildren(...lista.map((m) => el('option', { value: m }, m.replace('models/', ''))));
          modelo.value = escolhido;
          ctx.store.salvarConfig({ modelo: escolhido });
          await ctx.reconfigurar();
          linhas.push('Gemini conectado.');
        } catch (e) { linhas.push(e.message); }
      }
      estado.textContent = linhas.join(' ');
    },
  }, 'Salvar e testar');
  modelo.addEventListener('change', async () => {
    ctx.store.salvarConfig({ modelo: modelo.value });
    await ctx.reconfigurar();
  });
  return secao('Chaves', !ctx.trello,
    campo('Chave do Trello', trelloKey), campo('Token do Trello', trelloToken),
    campo('Chave do Gemini', geminiKey), campo('Modelo do Gemini', modelo), salvar, estado);
}

function backup(ctx) {
  const arquivo = el('input', {
    type: 'file', accept: '.json,application/json',
    onchange: async () => {
      try {
        ctx.store.importar(await arquivo.files[0].text());
        ctx.desenhar();
      } catch (e) { ctx.avisar(e.message); }
    },
  });
  return secao('Backup', false,
    el('p', { className: 'fraco' }, 'Leva a rotina e os nomes de pacientes. Não leva as chaves. Guarde em lugar seguro.'),
    el('button', {
      onclick: () => salvarArquivo('assistente.backup.json', ctx.store.exportar())
        .catch((e) => { if (e.name !== 'AbortError') ctx.avisar('Não consegui salvar o backup.'); }),
    }, 'Exportar backup'),
    campo('Importar backup', arquivo));
}

export function montar(raiz, ctx) {
  const rotina = ctx.store.rotina();
  anexar(raiz,
    el('h1', {}, 'Mais'),
    rotina && el('p', { className: 'fraco' }, `Esta é a semana ${semana(new Date(), rotina.ancoraA)}.`),
    ctx.demo && el('p', { className: 'alerta' }, 'Demonstração: nada vai para o Trello.'),
    formFreela(ctx), aReceber(ctx), rotinas(ctx), chaves(ctx), backup(ctx),
  );
}
