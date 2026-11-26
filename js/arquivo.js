// No app da tela de início do iPhone o link de download pode não funcionar.
export async function salvarArquivo(nome, conteudo, nav = navigator, doc = globalThis.document) {
  const arquivo = new File([conteudo], nome, { type: 'application/json' });
  if (nav.canShare?.({ files: [arquivo] })) {
    await nav.share({ files: [arquivo] });
    return;
  }
  const url = URL.createObjectURL(arquivo);
  const link = Object.assign(doc.createElement('a'), { href: url, download: nome });
  doc.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
