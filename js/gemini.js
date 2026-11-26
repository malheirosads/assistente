// Gemini: separar um despejo em tarefas e quebrar uma tarefa em passos.
import { AREAS } from './sync.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export function criarGemini({ key, modelo, fetch = globalThis.fetch.bind(globalThis) }) {
  async function pedir(caminho, corpo) {
    let r;
    try {
      r = await fetch(`${BASE}/${caminho}`, {
        method: corpo ? 'POST' : 'GET',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        ...(corpo ? { body: JSON.stringify(corpo) } : {}),
      });
    } catch {
      throw new Error('Sem conexão com o Gemini.');
    }
    if (r.status === 429) throw new Error('Gemini no limite gratuito. Tente mais tarde.');
    if (!r.ok) throw new Error('O Gemini recusou o pedido. Confira a chave e o modelo em Mais.');
    return r.json();
  }

  async function perguntar(instrucao) {
    const r = await pedir(`${modelo}:generateContent`, {
      contents: [{ parts: [{ text: instrucao }] }],
      generationConfig: { responseMimeType: 'application/json' },
    });
    try {
      return JSON.parse(r.candidates[0].content.parts.map((p) => p.text).join(''));
    } catch {
      throw new Error('O Gemini respondeu em formato inesperado.');
    }
  }

  const frase = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

  return {
    async modelos() {
      const r = await pedir('models?pageSize=200');
      return r.models.filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name);
    },

    async separar(texto, hoje) {
      try {
        const r = await perguntar(
          `Agora é ${hoje.toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' })}. `
          + 'Separe o texto abaixo em tarefas curtas, em português. Responda apenas JSON: '
          + '{"tarefas":[{"titulo":"","area":"","prazo":"AAAA-MM-DDTHH:MM ou null","passo":"primeiro passo concreto"}]}. '
          + `Áreas possíveis: ${AREAS.join(', ')}. Só dê prazo se o texto indicar.\n\nTexto:\n${texto}`,
        );
        const tarefas = (Array.isArray(r?.tarefas) ? r.tarefas : [])
          .filter((t) => frase(t?.titulo))
          .map((t) => ({
            titulo: frase(t.titulo),
            area: AREAS.includes(t.area) ? t.area : null,
            prazo: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t.prazo) ? t.prazo : null,
            passo: frase(t.passo),
          }));
        if (!tarefas.length) throw new Error('O Gemini não encontrou tarefas.');
        return { tarefas, falhou: false };
      } catch (e) {
        return { tarefas: [{ titulo: texto, area: null, prazo: null, passo: null }], falhou: true, motivo: e.message };
      }
    },

    async quebrar(titulo) {
      try {
        const r = await perguntar(
          'Quebre a tarefa em 3 a 7 passos pequenos e concretos, em português. '
          + `Responda apenas JSON: {"passos":[""]}.\nTarefa: ${titulo}`,
        );
        return (r?.passos ?? []).map(frase).filter(Boolean).slice(0, 7);
      } catch {
        return [];
      }
    },
  };
}
