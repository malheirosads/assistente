import test from 'node:test';
import assert from 'node:assert/strict';
import { vencimentoPagamento, prazoPreparo, ITENS_PREPARO, cartoesDoFreela, linkAgenda } from '../js/freelas.js';
import { dataLocal as d, isoDia } from '../js/rotina.js';

const f = {
  dataHora: new Date(2026, 10, 28, 7, 0), hospital: 'Hospital X', medico: 'Dra. Y',
  paciente: 'Fulano Teste', procedimento: 'Artroscopia', funcao: '1º instrumentador',
  representante: 'Rep Z',
};

test('pagamento vence na sexta da semana seguinte, 18h', () => {
  assert.equal(isoDia(vencimentoPagamento(d('2026-11-23'))), '2026-12-04');
  assert.equal(isoDia(vencimentoPagamento(d('2026-11-29'))), '2026-12-04');
  assert.equal(vencimentoPagamento(d('2026-11-23')).getHours(), 18);
});

test('preparo vence na véspera às 20h, ou agora se já passou', () => {
  const antes = new Date(2026, 10, 25, 9);
  assert.deepEqual(prazoPreparo(f.dataHora, antes), new Date(2026, 10, 27, 20));
  const tarde = new Date(2026, 10, 27, 22);
  assert.deepEqual(prazoPreparo(f.dataHora, tarde), tarde);
});

test('cartões: checklist, listas e área', () => {
  const c = cartoesDoFreela(f, new Date(2026, 10, 25, 9));
  assert.deepEqual(c.preparo.checklist, ITENS_PREPARO);
  assert.equal(c.preparo.lista, 'Esta semana');
  assert.equal(c.pagamento.lista, 'Aguardando alguém');
  assert.equal(c.preparo.area, 'Cirurgia');
  assert.equal(cartoesDoFreela(f, new Date(2026, 10, 27, 9)).preparo.lista, 'Hoje');
  assert.match(c.pagamento.desc, /Rep Z/);
});

test('paciente não sai para cartão nem agenda', () => {
  const saida = JSON.stringify(cartoesDoFreela(f))
    + decodeURIComponent(linkAgenda({ titulo: 'Cirurgia', inicio: f.dataHora, fim: f.dataHora, local: f.hospital, paciente: f.paciente }));
  assert.ok(!saida.includes('Fulano'));
});

test('link da agenda', () => {
  const url = new URL(linkAgenda({ titulo: 'Cirurgia', inicio: f.dataHora, fim: new Date(2026, 10, 28, 9), local: 'Hospital X' }));
  assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
  assert.equal(url.searchParams.get('action'), 'TEMPLATE');
  assert.equal(url.searchParams.get('dates'), '20261128T070000/20261128T090000');
});
