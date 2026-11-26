// Preparo e pagamento dos freelas. O nome do paciente nunca é usado aqui.
import { comHora, diaSemana, isoDia } from './rotina.js';

export const ITENS_PREPARO = ['Preparar a mochila', 'Imprimir o gasto de sala', 'Revisar o procedimento'];

const somarDias = (data, n) => new Date(data.getFullYear(), data.getMonth(), data.getDate() + n);
const curta = (data) => data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export function vencimentoPagamento(dataCirurgia) {
  return comHora(somarDias(dataCirurgia, 12 - diaSemana(dataCirurgia)), '18:00');
}

export function prazoPreparo(dataHora, agora) {
  const vespera = comHora(somarDias(dataHora, -1), '20:00');
  return vespera > agora ? vespera : agora;
}

export function cartoesDoFreela(f, agora = new Date()) {
  const prazo = prazoPreparo(f.dataHora, agora);
  const desc = [
    `Data: ${f.dataHora.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`,
    `Hospital: ${f.hospital}`,
    `Médico: ${f.medico}`,
    `Procedimento: ${f.procedimento}`,
    `Função: ${f.funcao}`,
    `Representante: ${f.representante}`,
    f.valor ? `Valor: ${f.valor}` : null,
  ].filter(Boolean).join('\n');
  const onde = `${f.hospital} ${curta(f.dataHora)}`;
  return {
    preparo: {
      titulo: `Preparar cirurgia: ${onde}`, area: 'Cirurgia', desc, due: prazo,
      lista: isoDia(prazo) === isoDia(agora) ? 'Hoje' : 'Esta semana',
      checklist: ITENS_PREPARO, passo: ITENS_PREPARO[0],
    },
    pagamento: {
      titulo: `Receber freela: ${onde}`, area: 'Cirurgia', desc,
      due: vencimentoPagamento(f.dataHora), lista: 'Aguardando alguém',
      passo: 'Conferir se o pagamento caiu',
    },
  };
}

export function linkAgenda({ titulo, inicio, fim, local }) {
  const p = (n) => String(n).padStart(2, '0');
  const marca = (x) => `${isoDia(x).replaceAll('-', '')}T${p(x.getHours())}${p(x.getMinutes())}00`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: titulo, dates: `${marca(inicio)}/${marca(fim)}`, location: local ?? '' });
  return `https://calendar.google.com/calendar/render?${q}`;
}
