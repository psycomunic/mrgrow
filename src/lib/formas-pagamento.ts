export const FORMAS_PAGAMENTO = ["pix", "boleto", "cartao", "transferencia", "dinheiro"] as const;

export const ROTULO_FORMA: Record<string, string> = {
  pix: "PIX",
  boleto: "Boleto",
  cartao: "Cartão",
  transferencia: "Transferência",
  dinheiro: "Dinheiro",
};

export type FormaPagamento = { id: string; nome: string };

const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Se o nome repete uma das formas fixas ("Pix", "cartão"…). */
export function eFormaFixa(nome: string) {
  return FORMAS_PAGAMENTO.some((f) => igual(f, nome) || igual(ROTULO_FORMA[f], nome));
}

/**
 * Fixas, depois as da equipe, depois o que só existe em algum lançamento.
 *
 * As últimas são as apagadas da lista ou vindas de extrato: sem elas o
 * filtro não acharia o lançamento e o formulário mostraria campo vazio.
 */
export function opcoesDeForma(formas: FormaPagamento[], usadas: (string | null)[]) {
  const fixas = FORMAS_PAGAMENTO.map((f) => ({ valor: f as string, rotulo: ROTULO_FORMA[f], id: null as string | null }));
  const daEquipe = formas.map((f) => ({ valor: f.nome, rotulo: f.nome, id: f.id as string | null }));
  const saida = [...fixas, ...daEquipe];
  for (const u of usadas) {
    if (u && !saida.some((o) => o.valor === u)) saida.push({ valor: u, rotulo: u, id: null });
  }
  return saida;
}
