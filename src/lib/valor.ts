/** Valor em reais como a pessoa digita: "1.234,56", "1.500", "99.90". */
export function lerValor(t: string) {
  const s = t.replace(/[R$\s]/g, "");
  if (!s) return NaN;
  /* Ponto seguido de três dígitos, sem vírgula, é milhar: "1.500" são mil
     e quinhentos, não um real e cinquenta. */
  const milhar = /^-?\d{1,3}(\.\d{3})+$/.test(s);
  return Number(s.includes(",") || milhar ? s.replace(/\./g, "").replace(",", ".") : s);
}

/** "1234.5" → "1.234,50", para mostrar dentro do campo. */
export function escreverValor(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
