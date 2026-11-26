// Cliente mínimo da API REST do Trello.
export function criarTrello({ key, token, fetch = globalThis.fetch.bind(globalThis) }) {
  async function pedir(method, caminho, params = {}) {
    const q = new URLSearchParams({ key, token });
    // Em gravações os campos vão no corpo: texto longo não cabe na URL
    const grava = method !== 'GET';
    const corpo = grava ? new URLSearchParams() : q;
    for (const [k, v] of Object.entries(params)) if (v != null) corpo.set(k, v);
    let r;
    try {
      r = await fetch(`https://api.trello.com/1${caminho}?${q}`, { method, ...(grava ? { body: corpo } : {}) });
    } catch {
      throw new Error('Sem conexão com o Trello. Confira a internet.');
    }
    if (r.status === 401) throw new Error('Chave ou token do Trello inválido. Confira em Mais.');
    if (r.status === 429) throw new Error('Trello no limite de uso. Espere um minuto.');
    if (!r.ok) throw Object.assign(new Error(`Trello recusou: ${await r.text()}`), { status: r.status });
    return r.json();
  }

  return {
    eu: () => pedir('GET', '/members/me', { fields: 'id' }),
    listarQuadros: () => pedir('GET', '/members/me/boards', { fields: 'name,closed' }),
    criarQuadro: (name) => pedir('POST', '/boards', { name, defaultLists: false, defaultLabels: false }),
    listas: (b) => pedir('GET', `/boards/${b}/lists`),
    etiquetas: (b) => pedir('GET', `/boards/${b}/labels`, { limit: 1000 }),
    criarLista: (idBoard, name) => pedir('POST', '/lists', { idBoard, name, pos: 'bottom' }),
    criarEtiqueta: (idBoard, name, color) => pedir('POST', '/labels', { idBoard, name, color }),
    cartoes: (b) => pedir('GET', `/boards/${b}/cards/open`, { checklists: 'all' }),
    arquivados: (b, since) => pedir('GET', `/boards/${b}/cards/closed`, { since, fields: 'desc' }),
    criarCartao: (p) => pedir('POST', '/cards', p),
    atualizarCartao: (id, p) => pedir('PUT', `/cards/${id}`, p),
    comentar: (id, text) => pedir('POST', `/cards/${id}/actions/comments`, { text }),
    async criarChecklist(id, name, itens) {
      const lista = await pedir('POST', `/cards/${id}/checklists`, { name });
      for (const item of itens) await pedir('POST', `/checklists/${lista.id}/checkItems`, { name: item });
    },
    arquivar: (id) => pedir('PUT', `/cards/${id}`, { closed: true }),
  };
}
