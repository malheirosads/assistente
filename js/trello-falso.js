// Trello em memória: usado nos testes e no modo de demonstração (?demo=1).
export function criarTrelloFalso(estado = { quadros: [], listas: [], etiquetas: [], cartoes: [], comentarios: [] }, aoMudar = () => {}) {
  let n = estado.cartoes.length + estado.listas.length + estado.etiquetas.length + estado.quadros.length;
  const novo = (colecao, dados) => {
    const item = { id: `f${++n}`, ...dados };
    estado[colecao].push(item);
    aoMudar(estado);
    return structuredClone(item);
  };
  const mudar = (id, dados) => {
    const c = estado.cartoes.find((x) => x.id === id);
    Object.assign(c, dados);
    aoMudar(estado);
    return structuredClone(c);
  };
  const doQuadro = (colecao, idBoard) => structuredClone(estado[colecao].filter((x) => x.idBoard === idBoard));

  return {
    estado,
    eu: async () => ({ id: 'eu' }),
    listarQuadros: async () => structuredClone(estado.quadros),
    criarQuadro: async (name) => novo('quadros', { name, closed: false }),
    listas: async (b) => doQuadro('listas', b),
    etiquetas: async (b) => doQuadro('etiquetas', b),
    criarLista: async (idBoard, name) => novo('listas', { idBoard, name }),
    criarEtiqueta: async (idBoard, name, color) => novo('etiquetas', { idBoard, name, color }),
    cartoes: async (b) => structuredClone(estado.cartoes.filter((c) => !c.closed && estado.listas.some((l) => l.id === c.idList && l.idBoard === b))),
    arquivados: async (b) => structuredClone(estado.cartoes.filter((c) => c.closed && estado.listas.some((l) => l.id === c.idList && l.idBoard === b))),
    criarCartao: async (p) => novo('cartoes', { desc: '', due: null, closed: false, checklists: [], ...p, idLabels: p.idLabels ? [p.idLabels].flat() : [] }),
    atualizarCartao: async (id, p) => mudar(id, p),
    comentar: async (id, text) => novo('comentarios', { idCard: id, text }),
    criarChecklist: async (id, name, itens) => {
      const c = estado.cartoes.find((x) => x.id === id);
      c.checklists.push({ name, checkItems: itens.map((i) => ({ name: i, state: 'incomplete' })) });
      aoMudar(estado);
    },
    arquivar: async (id) => mudar(id, { closed: true }),
  };
}
