/**
 * Contas da área "Minhas finanças".
 *
 * Funções puras, com a data de hoje sempre recebida de fora: é o que
 * deixa testar virada de mês, dia 31 e parcela final sem mexer no relógio.
 */

export type CategoriaPessoal = {
  id: string;
  nome: string;
  icone: string;
  limite: number | null;
};

export type ContaPessoal = {
  id: string;
  descricao: string;
  valor: number;
  categoria_id: string | null;
  primeiro_vencimento: string;
  /** Nulo = todo mês, sem fim. */
  parcelas: number | null;
  /** Verdadeiro = dinheiro que entra todo mês, como o pró-labore. */
  entrada: boolean;
};

export type Gasto = {
  id: string;
  descricao: string;
  valor: number;
  data: string;
  categoria_id: string | null;
  conta_id: string | null;
  mes_conta: string | null;
  lancamento_id: string | null;
  /** Verdadeiro = recebimento. */
  entrada: boolean;
};

/** Despesa que o financeiro da agência marcou como pessoal. */
export type DaAgencia = { id: string; descricao: string; valor: number; data: string };

export type Pessoal = {
  para_gastar: number | null;
  categorias: CategoriaPessoal[];
  contas: ContaPessoal[];
  gastos: Gasto[];
  da_agencia: DaAgencia[];
};

const partes = (iso: string) => iso.split("-").map(Number);
const ultimoDia = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

/** "2026-12" + 1 → "2027-01". */
export function somarMes(mes: string, n: number) {
  const [ano, m] = partes(mes);
  const total = ano * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function diasEntre(de: string, ate: string) {
  return Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000);
}

export type Vencimento = {
  conta: ContaPessoal;
  /** Primeiro dia do mês da cobrança: é o que o pagamento guarda. */
  mes: string;
  vencimento: string;
  /** Número da parcela, a partir de 1. */
  parcela: number;
  /** Negativo = já venceu. */
  dias: number;
};

/** A cobrança de uma conta num mês; `null` se ela não existe nele. */
function noMes(conta: ContaPessoal, mes: string, hoje: string): Vencimento | null {
  const [anoI, mesI, dia] = partes(conta.primeiro_vencimento);
  const [ano, m] = partes(mes);
  const n = (ano - anoI) * 12 + (m - mesI);
  if (n < 0 || (conta.parcelas !== null && n >= conta.parcelas)) return null;
  /* Quem vence dia 31 vence no último dia dos meses curtos, sem que isso
     mude o dia dos meses seguintes. */
  const vencimento = `${mes}-${String(Math.min(dia, ultimoDia(ano, m))).padStart(2, "0")}`;
  return { conta, mes: `${mes}-01`, vencimento, parcela: n + 1, dias: diasEntre(hoje, vencimento) };
}

/** Quantos dias do mês que vem já aparecem na lista. */
const ANTECEDENCIA = 7;

/**
 * O que falta pagar: o mês corrente, o que ficou do anterior e o que
 * vence nos próximos dias.
 *
 * Só volta um mês. Quem passou meses sem abrir a tela não quer dezenas de
 * atrasos que provavelmente já foram pagos por fora.
 */
export function aPagar(contas: ContaPessoal[], gastos: Gasto[], hoje: string): Vencimento[] {
  const pagas = new Set(gastos.map((g) => `${g.conta_id}:${g.mes_conta}`));
  const atual = hoje.slice(0, 7);
  return [-1, 0, 1]
    .flatMap((n) => contas.map((c) => noMes(c, somarMes(atual, n), hoje)))
    .filter((v): v is Vencimento => v !== null)
    .filter((v) => !pagas.has(`${v.conta.id}:${v.mes}`))
    .filter((v) => v.mes.slice(0, 7) <= atual || v.dias <= ANTECEDENCIA)
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

export type Situacao = "ok" | "perto" | "passou";

export type PorCategoria = {
  categoria: CategoriaPessoal | null;
  gasto: number;
  situacao: Situacao;
};

export function situacaoDoLimite(gasto: number, limite: number | null): Situacao {
  if (!limite) return "ok";
  return gasto > limite ? "passou" : gasto >= limite * 0.8 ? "perto" : "ok";
}

const centavos = (v: number) => Math.round(v * 100) / 100;

/** As contas que saem (`false`) ou as rendas fixas que entram (`true`). */
export const contasDe = (p: Pessoal, entrada: boolean) => p.contas.filter((c) => !!c.entrada === entrada);

const soma = (v: { valor: number }[]) =>
  Math.round(v.reduce((s, x) => s + x.valor, 0) * 100) / 100;

export function resumirMes(p: Pessoal, mes: string, hoje: string) {
  const doMes = p.gastos
    .filter((g) => g.data.slice(0, 7) === mes)
    .sort((a, b) => b.data.localeCompare(a.data));
  const gastos = doMes.filter((g) => !g.entrada);
  const recebimentos = doMes.filter((g) => g.entrada);
  const gasto = soma(gastos);
  const recebido = soma(recebimentos);
  const corrente = mes === hoje.slice(0, 7);

  /* O que já venceu ou vence neste mês sai do que dá para gastar mesmo
     antes de pago: é dinheiro que já tem dono. */
  const falta = corrente
    ? soma(
        aPagar(contasDe(p, false), p.gastos, hoje)
          .filter((v) => v.mes.slice(0, 7) <= mes)
          .map((v) => v.conta),
      )
    : 0;

  /* Do que falta cair, só o deste mês: o atrasado do mês anterior aparece
     na lista, mas não é dinheiro com que se conte. */
  const aReceber = corrente
    ? soma(
        aPagar(contasDe(p, true), p.gastos, hoje)
          .filter((v) => v.mes.slice(0, 7) === mes)
          .map((v) => v.conta),
      )
    : 0;

  /* Quem não fixou um valor gasta do que recebe. */
  const base = p.para_gastar ?? (centavos(recebido + aReceber) || null);
  const sobra = base === null ? null : centavos(base - gasto - falta);
  const [ano, m] = partes(mes);
  const diasRestantes = corrente ? ultimoDia(ano, m) - partes(hoje)[2] + 1 : 0;

  const conhecidas = new Set(p.categorias.map((c) => c.id));
  const porCategoria: PorCategoria[] = p.categorias.map((categoria) => {
    const total = soma(gastos.filter((g) => g.categoria_id === categoria.id));
    return { categoria, gasto: total, situacao: situacaoDoLimite(total, categoria.limite) };
  });
  const soltos = soma(gastos.filter((g) => !g.categoria_id || !conhecidas.has(g.categoria_id)));
  if (soltos) porCategoria.push({ categoria: null, gasto: soltos, situacao: "ok" });
  porCategoria.sort((a, b) => b.gasto - a.gasto);

  return {
    gastos,
    recebimentos,
    gasto,
    recebido,
    aReceber,
    /** O que entrou menos o que saiu, sem contar o que ainda vai cair. */
    saldo: centavos(recebido - gasto),
    falta,
    base,
    sobra,
    /** Dividido pelos dias que faltam, contando hoje. */
    porDia: sobra !== null && sobra > 0 && diasRestantes ? sobra / diasRestantes : 0,
    porCategoria,
  };
}

export type MesResumido = { mes: string; recebido: number; gasto: number };

/** Os últimos meses, do mais novo para o mais antigo, sem os vazios do começo. */
export function mesAMes(p: Pessoal, hoje: string, quantos = 6): MesResumido[] {
  const lista = Array.from({ length: quantos }, (_, i) => {
    const mes = somarMes(hoje.slice(0, 7), -i);
    const doMes = p.gastos.filter((g) => g.data.slice(0, 7) === mes);
    return {
      mes,
      recebido: soma(doMes.filter((g) => g.entrada)),
      gasto: soma(doMes.filter((g) => !g.entrada)),
    };
  });
  while (lista.length > 1 && !lista[lista.length - 1].recebido && !lista[lista.length - 1].gasto) lista.pop();
  return lista;
}
