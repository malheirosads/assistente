// Gemini: separar um despejo em tarefas e quebrar uma tarefa em passos.
import { AREAS } from './sync.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

// Modelos leves primeiro: têm cota gratuita e sofrem menos com sobrecarga
const PREFERIDOS = ['models/gemini-3.5-flash-lite', 'models/gemini-3.1-flash-lite', 'models/gemini-flash-lite-latest'];
const ESPECIAIS = /preview|exp|image|tts|live|audio|omni/;

export function escolherModelo(lista, atual) {
  if (lista.includes(atual)) return atual;
  const estaveis = lista.filter((m) => !ESPECIAIS.test(m));
  return PREFERIDOS.find((m) => lista.includes(m))
    ?? estaveis.find((m) => /flash-lite/.test(m))
    ?? estaveis.find((m) => /flash/.test(m))
    ?? lista[0] ?? '';
}

const ERROS = {
  400: 'O Gemini recusou o pedido. Confira a chave em Mais.',
  403: 'O Gemini não aceitou a chave. Confira a chave em Mais.',
  404: 'Este modelo do Gemini não está disponível. Troque o modelo em Mais.',
  429: 'Gemini no limite gratuito deste modelo. Espere ou troque o modelo em Mais.',
};

export function criarGemini({
  key, modelo, fetch = globalThis.fetch.bind(globalThis),
  espera = () => new Promise((r) => setTimeout(r, 2000)),
}) {
  async function pedir(caminho, corpo, repetir = true) {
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
    // Sobrecarga do Google costuma passar em segundos: tenta mais uma vez
    if (r.status >= 500) {
      if (repetir) {
        await espera();
        return pedir(caminho, corpo, false);
      }
      throw new Error('O Gemini está sobrecarregado agora. Tente de novo em um minuto.');
    }
    if (!r.ok) throw new Error(ERROS[r.status] ?? ERROS[400]);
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
