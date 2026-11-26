// O que é o "Agora".
import { comHora, isoDia } from './rotina.js';

export function escolherAgora(tarefas, agora, travadaId) {
  const hoje = isoDia(agora);
  const expirou = (t) => t.expira && t.due && isoDia(t.due) < hoje;
  const ateHoje = (t) => t.due != null && isoDia(t.due) <= hoje;

  const abertas = tarefas.filter((t) => t.lista !== 'Feito');
  const expiradas = abertas.filter(expirou);
  const candidatas = abertas.filter((t) => !expirou(t)
    && !(t.adiadaAte && t.adiadaAte > agora)
    && (ateHoje(t) || t.lista === 'Hoje'));

  const vencida = (t) => t.due != null && t.due < agora;
  const blocoDeHoje = (t) => t.bloco && (!t.due || isoDia(t.due) === hoje);
  const futuro = (t) => !vencida(t) && blocoDeHoje(t) && agora < comHora(agora, t.bloco.inicio);
  const noBloco = (t) => blocoDeHoje(t) && agora >= comHora(agora, t.bloco.inicio) && agora <= comHora(agora, t.bloco.fim);
  const grupo = (t) => (vencida(t) ? 0 : noBloco(t) ? 1 : 2);
  const prazo = (t) => (t.due ? t.due.getTime() : Number.MAX_SAFE_INTEGER);

  const travada = candidatas.find((t) => t.id === travadaId);
  const ordenadas = candidatas.filter((t) => !futuro(t))
    .sort((a, b) => grupo(a) - grupo(b) || prazo(a) - prazo(b));
  const atual = travada ?? ordenadas[0] ?? null;

  // Vence nos próximos 30 min enquanto outra tarefa segura o "Agora"
  const limite = new Date(agora.getTime() + 30 * 60000);
  const urgente = ordenadas.find((t) => t !== atual && t.due && t.due <= limite) ?? null;
  // Sem nada para agora, oferece triar o item mais antigo da Entrada
  const entrada = abertas.filter((t) => t.lista === 'Entrada' && !t.due)
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));

  return {
    atual, urgente, expiradas,
    depois: candidatas.length - (atual ? 1 : 0),
    triagem: atual ? null : entrada[0] ?? null,
    naEntrada: entrada.length,
  };
}

// A trava vale só no dia em que foi criada
export const travaValida = (foco, agora) => (foco && foco.dia === isoDia(agora) ? foco.cardId : null);

export function validarAdiar(motivo, ate, agora) {
  if (!motivo?.trim()) return 'Diga o motivo para adiar.';
  if (!(ate instanceof Date) || Number.isNaN(ate.getTime())) return 'Escolha o novo horário.';
  if (ate <= agora) return 'O novo horário precisa ser no futuro.';
  return null;
}
