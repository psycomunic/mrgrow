import "server-only";
import { clientePessoal } from "@/lib/pessoal-trava";
import { modoDemonstracao, registrarFalha } from "@/lib/dados";
import type { Sessao } from "@/lib/sessao";
import { emDias, hoje } from "@/lib/tempo";
import { somarMes, type CategoriaPessoal, type ContaPessoal, type DaAgencia, type Gasto, type Pessoal } from "@/lib/pessoal";

function demo(): Pessoal {
  const cat = (id: string, nome: string, limite: number | null = null): CategoriaPessoal => ({
    id, nome, icone: id, limite,
  });
  const gasto = (id: string, descricao: string, valor: number, dias: number, categoria_id: string): Gasto => ({
    id, descricao, valor, data: emDias(dias), categoria_id, conta_id: null, mes_conta: null, lancamento_id: null, entrada: false,
  });
  const entrou = (id: string, descricao: string, valor: number, data: string): Gasto => ({
    ...gasto(id, descricao, valor, 0, ""), categoria_id: null, data, entrada: true,
  });
  const passado = `${somarMes(hoje().slice(0, 7), -1)}-10`;
  return {
    para_gastar: 4500,
    categorias: [
      cat("mercado", "Mercado", 900), cat("casa", "Casa"), cat("transporte", "Transporte", 400),
      cat("comida", "Comida fora", 300), cat("saude", "Saúde"), cat("lazer", "Lazer", 250),
    ],
    contas: [
      { id: "aluguel", descricao: "Aluguel", valor: 1400, categoria_id: "casa", primeiro_vencimento: `${somarMes(hoje().slice(0, 7), -5)}-${emDias(1).slice(8)}`, parcelas: null, entrada: false },
      { id: "celular", descricao: "Celular novo", valor: 189.9, categoria_id: "lazer", primeiro_vencimento: emDias(3), parcelas: 10, entrada: false },
      { id: "pro-labore", descricao: "Pró-labore", valor: 6000, categoria_id: null, primeiro_vencimento: hoje(), parcelas: null, entrada: true },
    ],
    gastos: [
      gasto("g1", "Mercado do bairro", 312.4, 0, "mercado"),
      gasto("g2", "Combustível", 220, -1, "transporte"),
      gasto("g3", "Almoço com a família", 268.5, -2, "comida"),
      gasto("g4", "Feira", 96.3, -3, "mercado"),
      gasto("g5", "Farmácia", 74.9, -4, "saude"),
      entrou("r1", "Venda da bicicleta", 850, hoje()),
      { ...gasto("g6", "Compras do mês", 2380, 0, "mercado"), data: passado },
      entrou("r2", "Pró-labore", 6000, passado),
    ],
    da_agencia: [{ id: "a1", descricao: "Pix · Supermercado Central", valor: 187.35, data: emDias(-2) }],
  };
}

/** `null` quando a leitura falhou: a tela avisa em vez de mostrar zeros. */
export async function carregarPessoal(sessao: Sessao): Promise<Pessoal | null> {
  if (modoDemonstracao()) return demo();

  try {
    const db = await clientePessoal();
    const eu = sessao.usuarioId;
    const lerPerfil = () =>
      db.from("pessoal_perfil").select("para_gastar").eq("usuario_id", eu).maybeSingle();

    let perfil = await lerPerfil();
    if (!perfil.error && !perfil.data) {
      const { error } = await db.rpc("pessoal_iniciar");
      if (error) throw error;
      perfil = await lerPerfil();
    }

    const desde = `${somarMes(hoje().slice(0, 7), -11)}-01`;
    /* A RLS já limita à pessoa; o filtro repete a regra de propósito. */
    const [cats, contas, gastos, agencia] = await Promise.all([
      db.from("pessoal_categorias").select("id, nome, icone, limite").eq("usuario_id", eu).order("nome"),
      db.from("pessoal_contas")
        .select("id, descricao, valor, categoria_id, primeiro_vencimento, parcelas, entrada")
        .eq("usuario_id", eu)
        .order("descricao"),
      db.from("pessoal_gastos")
        .select("id, descricao, valor, data, categoria_id, conta_id, mes_conta, lancamento_id, entrada")
        .eq("usuario_id", eu)
        .gte("data", desde)
        .order("data", { ascending: false })
        .order("criado_em", { ascending: false })
        .limit(5000),
      db.from("lancamentos")
        .select("id, descricao, valor, valor_pago, vencimento, pago_em, pessoal_gastos(id)")
        .eq("organizacao_id", sessao.organizacaoId)
        .eq("pessoal_de", eu)
        .order("vencimento", { ascending: false })
        .limit(500),
    ]);
    const erro = perfil.error ?? cats.error ?? contas.error ?? gastos.error ?? agencia.error;
    if (erro) throw erro;

    const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    type LinhaAgencia = {
      id: string; descricao: string; valor: number; valor_pago: number | null;
      vencimento: string; pago_em: string | null; pessoal_gastos: { id: string }[];
    };
    return {
      para_gastar: num((perfil.data as { para_gastar: unknown } | null)?.para_gastar),
      categorias: ((cats.data ?? []) as CategoriaPessoal[]).map((c) => ({ ...c, limite: num(c.limite) })),
      contas: ((contas.data ?? []) as ContaPessoal[]).map((c) => ({ ...c, valor: Number(c.valor) })),
      gastos: ((gastos.data ?? []) as Gasto[]).map((g) => ({ ...g, valor: Number(g.valor) })),
      da_agencia: ((agencia.data ?? []) as unknown as LinhaAgencia[])
        .filter((l) => !l.pessoal_gastos.length)
        .map((l): DaAgencia => ({
          id: l.id,
          descricao: l.descricao,
          valor: Number(l.valor_pago) || Number(l.valor),
          data: l.pago_em ?? l.vencimento,
        })),
    };
  } catch (e) {
    registrarFalha("carregarPessoal", e);
    return null;
  }
}
