// Criação de elementos sem innerHTML: títulos vêm do Trello e do Gemini.
export function el(tag, props = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k.startsWith('on')) no.addEventListener(k.slice(2), v);
    else if (k in no) no[k] = v;
    else no.setAttribute(k, v);
  }
  no.append(...filhos.flat().filter((f) => f != null && f !== false));
  return no;
}

export const campo = (rotulo, controle) => el('label', {}, rotulo, controle);

export function paraCampoData(data) {
  const p = (n) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}T${p(data.getHours())}:${p(data.getMinutes())}`;
}

// append que ignora condições falsas
export const anexar = (no, ...filhos) => no.append(...filhos.flat().filter((f) => f != null && f !== false && f !== 0 && f !== ''));
