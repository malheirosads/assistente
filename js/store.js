// Tudo o que fica só no aparelho.

const hora = (v) => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);

export function rotinaValida(o) {
  return !!o && /^\d{4}-\d{2}-\d{2}$/.test(o.ancoraA ?? '') && Array.isArray(o.clientes)
    && Array.isArray(o.rotinas)
    && o.rotinas.every((r) => r && r.id && r.titulo && hora(r.inicio) && hora(r.fim));
}

export function criarStore(storage) {
  const ler = (nome, padrao) => {
    try {
      return JSON.parse(storage.getItem(`ap.${nome}`)) ?? padrao;
    } catch {
      return padrao;
    }
  };
  const gravar = (nome, valor) => storage.setItem(`ap.${nome}`, JSON.stringify(valor));

  const store = {
    config: () => ler('config', {}),
    salvarConfig: (parcial) => gravar('config', { ...store.config(), ...parcial }),
    rotina: () => ler('rotina', null),
    salvarRotina(o) {
      if (!rotinaValida(o)) throw new Error('Arquivo de rotina inválido.');
      gravar('rotina', o);
    },
    paciente: (id) => ler('pacientes', {})[id] ?? '',
    salvarPaciente: (id, nome) => gravar('pacientes', { ...ler('pacientes', {}), [id]: nome }),
    fila: () => ler('fila', []),
    enfileirar(item) {
      const novo = { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
      gravar('fila', [...store.fila(), novo]);
      return novo;
    },
    remover: (id) => gravar('fila', store.fila().filter((x) => x.id !== id)),
    marcarFalha: (id, erro) => gravar('fila', store.fila().map((x) => (x.id === id ? { ...x, erro } : x))),
    reenviar: (id) => gravar('fila', store.fila().map((x) => (x.id === id ? { ...x, erro: undefined } : x))),
    guardarTarefas: (lista) => gravar('tarefas', lista),
    tarefasGuardadas: () => ler('tarefas', []).map((t) => ({
      ...t, due: t.due ? new Date(t.due) : null, adiadaAte: t.adiadaAte ? new Date(t.adiadaAte) : null,
    })),
    foco: () => ler('foco', null),
    salvarFoco: (f) => gravar('foco', f),
    rascunho: () => ler('rascunho', ''),
    salvarRascunho: (t) => gravar('rascunho', t),
    exportar: () => JSON.stringify({ app: 'assistente', rotina: store.rotina(), pacientes: ler('pacientes', {}) }, null, 2),
    importar(json) {
      let o;
      try { o = JSON.parse(json); } catch { throw new Error('Arquivo de backup inválido.'); }
      if (o?.app !== 'assistente') throw new Error('Arquivo de backup inválido.');
      if (o.rotina) store.salvarRotina(o.rotina);
      gravar('pacientes', { ...ler('pacientes', {}), ...(o.pacientes ?? {}) });
    },
  };
  return store;
}
