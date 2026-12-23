/** Leitura de OFX 1.x (SGML, sem fechamento de tag) e 2.x (XML). */
export type TransacaoOfx = {
  /** Identifica a linha dentro da conta, igual a cada exportação. */
  chave: string;
  data: string | null;
  /** Com sinal: positivo entra, negativo sai. */
  valor: number;
  memo: string;
};

export type Ofx = {
  transacoes: TransacaoOfx[];
  /** Saldo que o banco informou, quando o arquivo traz. */
  saldo: { valor: number; em: string | null } | null;
};

function pegar(bloco: string, tag: string) {
  return bloco.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, "i"))?.[1].trim() ?? "";
}

function data(v: string) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Aceita 1234.56, 1234,56 e 1.234,56. */
function numero(v: string) {
  if (!v) return NaN;
  return Number(v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v);
}

export function lerOfx(conteudo: string): Ofx {
  let blocos: string[] = conteudo.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  if (!blocos.length) {
    blocos = conteudo
      .split(/<STMTTRN>/i)
      .slice(1)
      .map((p) => p.split(/<\/BANKTRANLIST>/i)[0]);
  }

  const vistas = new Map<string, number>();
  const transacoes: TransacaoOfx[] = [];
  for (const b of blocos) {
    const valor = numero(pegar(b, "TRNAMT"));
    if (!Number.isFinite(valor) || valor === 0) continue;
    const dia = data(pegar(b, "DTPOSTED"));
    const memo = pegar(b, "MEMO") || pegar(b, "NAME") || "Movimentação bancária";
    /* Só o FITID não basta: há banco que o repete ou deixa vazio. Com data
       e valor junto, e a ordem entre iguais, duas compras idênticas no mesmo
       dia continuam sendo duas. */
    const base = [pegar(b, "FITID").replace(/[^\w.-]/g, ""), dia ?? "", valor.toFixed(2)].join("_");
    const n = (vistas.get(base) ?? 0) + 1;
    vistas.set(base, n);
    transacoes.push({ chave: `${base}_${n}`, data: dia, valor, memo });
  }

  const trecho = conteudo.split(/<LEDGERBAL>/i)[1]?.split(/<\/LEDGERBAL>|<AVAILBAL>/i)[0] ?? "";
  const saldo = numero(pegar(trecho, "BALAMT"));
  return {
    transacoes,
    saldo: Number.isFinite(saldo) ? { valor: saldo, em: data(pegar(trecho, "DTASOF")) } : null,
  };
}
