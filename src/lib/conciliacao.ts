/**
 * Encontra, para cada linha do extrato, o lançamento que ela paga.
 *
 * Mesmo valor e data próxima não provam nada numa agência com vários
 * clientes de R$ 1.000: por isso o par só vem escolhido quando a descrição
 * também confirma. Sem isso, a linha fica "a decidir".
 */
export type LinhaExtrato = { ref: string; tipo: string; valor: number; data: string; descricao: string };

export type Candidato = {
  id: string;
  tipo: string;
  status: string;
  valor: number;
  vencimento: string;
  pago_em: string | null;
  descricao: string;
  cliente: string | null;
  categoria_id: string | null;
};

export type Sugestao = {
  candidatos: Candidato[];
  /** id = vincular, null = criar novo, "decidir" = só uma pessoa sabe. */
  escolha: string | null;
};

export const DECIDIR = "decidir";
/** Cliente costuma pagar atrasado; já o adiantamento grande é raro. */
export const DIAS_ATRASO = 60;
export const DIAS_ADIANTADO = 15;
const DIAS_JA_PAGO = 5;

const dias = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
const centavos = (v: number) => Math.round(v * 100);
const limpar = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Palavras que aparecem em todo extrato e não identificam ninguém. */
const COMUNS = new Set(
  "transacao cobranca recebida recebido fatura chave para pagamento mensal ltda santos silva souza oliveira clinica".split(" "),
);

function distancia(l: LinhaExtrato, c: Candidato): number | null {
  if (c.tipo !== l.tipo || c.status === "cancelado" || centavos(c.valor) !== centavos(l.valor)) return null;
  if (c.status === "pago") {
    const d = Math.abs(dias(l.data, c.pago_em ?? c.vencimento));
    return d <= DIAS_JA_PAGO ? d : null;
  }
  const d = dias(l.data, c.vencimento);
  return d <= DIAS_ATRASO && d >= -DIAS_ADIANTADO ? Math.abs(d) : null;
}

function confirma(l: LinhaExtrato, c: Candidato): boolean {
  const memo = limpar(l.descricao);
  if (limpar(c.descricao) === memo) return true;
  if (!c.cliente) return false;
  const nome = limpar(c.cliente);
  if (nome.length >= 5 && !COMUNS.has(nome) && ` ${memo} `.includes(` ${nome} `)) return true;
  const palavras = new Set(memo.split(" "));
  return nome.split(" ").filter((p) => p.length >= 4 && !COMUNS.has(p) && palavras.has(p)).length >= 2;
}

export function sugerir(linhas: LinhaExtrato[], abertos: Candidato[]): Map<string, Sugestao> {
  const pares = linhas.flatMap((linha) =>
    abertos.flatMap((c) => {
      const d = distancia(linha, c);
      return d === null ? [] : [{ ref: linha.ref, c, d, certo: confirma(linha, c) }];
    }),
  );
  pares.sort((a, b) => Number(b.certo) - Number(a.certo) || a.d - b.d);

  const saida = new Map<string, Sugestao>(
    linhas.map((l) => [l.ref, { candidatos: [], escolha: null }]),
  );
  for (const p of pares) saida.get(p.ref)!.candidatos.push(p.c);

  const usados = new Set<string>();
  for (const p of pares) {
    const s = saida.get(p.ref)!;
    if (!p.certo || s.escolha || usados.has(p.c.id)) continue;
    s.escolha = p.c.id;
    usados.add(p.c.id);
  }
  /* Candidato já tomado por outra linha não deixa dúvida para esta. */
  for (const s of saida.values()) {
    if (!s.escolha && s.candidatos.some((c) => !usados.has(c.id))) s.escolha = DECIDIR;
  }
  return saida;
}

export type SaldoConta = {
  id: string;
  nome: string;
  instituicao: string | null;
  saldo_inicial: number;
  saldo_inicial_em: string;
  saldo_atual: number;
  extrato_saldo: number | null;
  extrato_em: string | null;
  sistema_no_extrato: number | null;
  nao_conciliados: number;
};

/** Sistema menos banco, em centavos inteiros para não sobrar 0,0000001. */
export function diferenca(c: SaldoConta): number | null {
  if (c.extrato_saldo === null || c.sistema_no_extrato === null) return null;
  return (centavos(c.sistema_no_extrato) - centavos(c.extrato_saldo)) / 100;
}
