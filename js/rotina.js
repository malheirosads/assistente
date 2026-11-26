// Regras de semana A/B e rotinas do dia. Datas no fuso do aparelho.

export function dataLocal(s) {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d, 12, 0, 0);
}

export function isoDia(data) {
  const p = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
}

export function comHora(data, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(data.getFullYear(), data.getMonth(), data.getDate(), h, m);
}

// 1 = segunda ... 7 = domingo
export const diaSemana = (data) => data.getDay() || 7;

// Número do dia no calendário, imune a horário de verão
const numeroDia = (data) => Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()) / 86400000;
const segunda = (data) => numeroDia(data) - (diaSemana(data) - 1);

export function semana(data, ancoraA) {
  const semanas = (segunda(data) - segunda(dataLocal(ancoraA))) / 7;
  return Math.abs(semanas) % 2 === 0 ? 'A' : 'B';
}

export function tipoDia(data, ancoraA) {
  const dia = diaSemana(data);
  if (dia > 5) return 'fds';
  const impar = [1, 3, 5].includes(dia);
  return impar === (semana(data, ancoraA) === 'A') ? 'tarde' : 'cedo';
}

function vale(quando, data, ancoraA) {
  if (quando.dias && !quando.dias.includes(diaSemana(data))) return false;
  if (quando.tipoDia && quando.tipoDia !== tipoDia(data, ancoraA)) return false;
  if (quando.ultimoDiaDoMes) {
    const amanha = new Date(data.getFullYear(), data.getMonth(), data.getDate() + 1);
    if (amanha.getDate() !== 1) return false;
  }
  return true;
}

export function tarefasDoDia(config, data) {
  const dia = isoDia(data);
  return config.rotinas
    .filter((r) => r.ativa !== false && vale(r.quando ?? {}, data, config.ancoraA))
    .flatMap((r) => (r.porCliente ? config.clientes : [null]).map((cliente) => ({
      rid: cliente ? `${r.id}:${cliente}:${dia}` : `${r.id}:${dia}`,
      titulo: cliente ? `[${cliente}] ${r.titulo}` : r.titulo,
      area: r.area,
      due: comHora(data, r.vence ?? r.fim),
      bloco: { inicio: r.inicio, fim: r.fim },
      expira: r.expira === true,
      passo: r.passo ?? null,
    })));
}
