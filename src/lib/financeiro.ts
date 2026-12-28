import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { modoDemonstracao, registrarFalha } from "@/lib/dados";
import { obterSessao } from "@/lib/sessao";
import { DEMO_LANCAMENTOS } from "@/lib/demo";
import { PAPEIS_COM_AREA_PESSOAL } from "@/lib/papeis";
import type { Categoria, Classificacao } from "@/lib/plano-contas";
import type { SaldoConta } from "@/lib/conciliacao";
import type { FormaPagamento } from "@/lib/formas-pagamento";

export type Lancamento = {
  id: string;
  descricao: string;
  cliente: string | null;
  cliente_id: string | null;
  tipo: string;
  status: string;
  valor: number;
  vencimento: string;
  pago_em: string | null;
  observacoes: string | null;
  /* Campos que a tabela já tinha e nenhuma tela lia. */
  competencia: string;
  valor_pago: number;
  forma_pagamento: string | null;
  categoria_id: string | null;
  categoria: string | null;
  /** Caminho do comprovante no Storage, quando houver. */
  comprovante: string | null;
  comprovante_nome: string | null;
  conta_id: string | null;
  /** Quando foi conferido com o banco; nulo = ainda não. */
  conciliado_em: string | null;
  /** De quem é, quando a agência pagou uma despesa pessoal. */
  pessoal_de: string | null;
};

export type Financeiro = { lancamentos: Lancamento[]; demo: boolean };

function demo(): Financeiro {
  return {
    lancamentos: DEMO_LANCAMENTOS.map((l) => ({
      id: l.id,
      descricao: l.descricao,
      cliente: l.cliente ?? null,
      cliente_id: null,
      tipo: l.tipo,
      status: l.status,
      valor: l.valor,
      vencimento: l.vencimento,
      pago_em: null,
      observacoes: null,
      competencia: l.vencimento.slice(0, 8) + "01",
      valor_pago: l.status === "pago" ? l.valor : 0,
      forma_pagamento: null,
      categoria_id: null,
      categoria: null,
      comprovante: null,
      comprovante_nome: null,
      conta_id: null,
      conciliado_em: null,
      pessoal_de: null,
    })),
    demo: true,
  };
}

type Linha = {
  id: string;
  descricao: string;
  cliente_id: string | null;
  tipo: string;
  status: string;
  valor: number | string | null;
  vencimento: string;
  pago_em: string | null;
  observacoes: string | null;
  competencia: string;
  valor_pago: number | string | null;
  forma_pagamento: string | null;
  documento_url: string | null;
  categoria_id: string | null;
  conta_id: string | null;
  conciliado_em: string | null;
  pessoal_de: string | null;
  clientes: { nome: string } | { nome: string }[] | null;
  categorias_financeiras: { nome: string } | { nome: string }[] | null;
};

const VAZIO: Financeiro = { lancamentos: [], demo: false };

export async function carregarFinanceiro(): Promise<Financeiro> {
  if (modoDemonstracao()) return demo();

  try {
    const sessao = await obterSessao();
    if (!sessao) return VAZIO;

    const db = await criarClienteServidor();
    const { data, error } = await db
      .from("lancamentos")
      .select(
        "id, descricao, cliente_id, tipo, status, valor, valor_pago, vencimento, competencia, pago_em, forma_pagamento, documento_url, categoria_id, conta_id, conciliado_em, pessoal_de, observacoes, clientes(nome), categorias_financeiras(nome)",
      )
      .eq("organizacao_id", sessao.organizacaoId)
      .order("vencimento", { ascending: false })
      .limit(2000);

    if (error) {
      registrarFalha("carregarFinanceiro", error);
      return VAZIO;
    }
    if (!data) return VAZIO;

    return {
      lancamentos: (data as unknown as Linha[]).map((l) => {
        const c = Array.isArray(l.clientes) ? l.clientes[0] : l.clientes;
        return {
          id: l.id,
          descricao: l.descricao,
          cliente: c?.nome ?? null,
          cliente_id: l.cliente_id,
          tipo: l.tipo,
          status: l.status,
          valor: Number(l.valor ?? 0),
          vencimento: l.vencimento,
          pago_em: l.pago_em,
          observacoes: l.observacoes,
          competencia: l.competencia,
          valor_pago: Number(l.valor_pago ?? 0),
          forma_pagamento: l.forma_pagamento,
          categoria_id: l.categoria_id,
          categoria:
            (Array.isArray(l.categorias_financeiras)
              ? l.categorias_financeiras[0]
              : l.categorias_financeiras)?.nome ?? null,
          conta_id: l.conta_id,
          conciliado_em: l.conciliado_em,
          pessoal_de: l.pessoal_de,
          comprovante: l.documento_url,
          /* O nome original fica na tabela `arquivos`; aqui vem o que o
             caminho guarda, já higienizado. Serve para a tela mostrar algo
             legível sem uma consulta a mais por lançamento. */
          comprovante_nome: l.documento_url
            ? decodeURIComponent(l.documento_url.split("/").pop() ?? "").replace(
                /^[0-9a-f-]{36}-/i,
                "",
              )
            : null,
        };
      }),
      demo: false,
    };
  } catch (e) {
    registrarFalha("carregarFinanceiro", e);
    return VAZIO;
  }
}

/** Nomes para o seletor de cliente do formulário. */
export async function listarClientesSimples(): Promise<{ id: string; nome: string }[]> {
  if (modoDemonstracao()) return [];
  try {
    const sessao = await obterSessao();
    if (!sessao) return [];
    const db = await criarClienteServidor();
    const { data } = await db
      .from("clientes")
      .select("id, nome")
      .eq("organizacao_id", sessao.organizacaoId)
      .order("nome");
    return (data ?? []) as { id: string; nome: string }[];
  } catch (e) {
    registrarFalha("listarClientesSimples", e);
    return [];
  }
}

/**
 * Categorias do plano de contas, para o seletor do lançamento.
 *
 * O tipo vem junto porque receita e despesa têm listas próprias: oferecer
 * "Impostos" num lançamento de receita só serviria para errar.
 */
export async function listarCategorias(): Promise<Categoria[]> {
  if (modoDemonstracao()) return [];

  try {
    const sessao = await obterSessao();
    if (!sessao) return [];

    const db = await criarClienteServidor();
    const { data, error } = await db
      .from("categorias_financeiras")
      .select("id, nome, tipo, classificacao_id")
      .eq("organizacao_id", sessao.organizacaoId)
      .order("tipo")
      .order("nome");

    if (error) {
      registrarFalha("listarCategorias", error);
      return [];
    }
    return (data ?? []) as Categoria[];
  } catch (e) {
    registrarFalha("listarCategorias", e);
    return [];
  }
}

/** Classificações: os grupos onde as categorias moram. */
export async function listarClassificacoes(): Promise<Classificacao[]> {
  if (modoDemonstracao()) return [];

  try {
    const sessao = await obterSessao();
    if (!sessao) return [];

    const db = await criarClienteServidor();
    const { data, error } = await db
      .from("classificacoes_financeiras")
      .select("id, nome, tipo")
      .eq("organizacao_id", sessao.organizacaoId)
      .order("nome");

    if (error) {
      registrarFalha("listarClassificacoes", error);
      return [];
    }
    return (data ?? []) as Classificacao[];
  } catch (e) {
    registrarFalha("listarClassificacoes", e);
    return [];
  }
}

/** Formas de pagamento criadas pela equipe, além das fixas. */
export async function listarFormas(): Promise<FormaPagamento[]> {
  if (modoDemonstracao()) return [];

  try {
    const sessao = await obterSessao();
    if (!sessao) return [];

    const db = await criarClienteServidor();
    const { data, error } = await db
      .from("formas_pagamento")
      .select("id, nome")
      .eq("organizacao_id", sessao.organizacaoId)
      .order("nome");

    if (error) {
      registrarFalha("listarFormas", error);
      return [];
    }
    return (data ?? []) as FormaPagamento[];
  } catch (e) {
    registrarFalha("listarFormas", e);
    return [];
  }
}

/** Quem tem área pessoal: a quem uma despesa pode ser atribuída. */
export async function listarSocios(): Promise<{ id: string; nome: string }[]> {
  if (modoDemonstracao()) return [{ id: "demo", nome: "Mateus Rodrigues" }];

  try {
    const sessao = await obterSessao();
    if (!sessao) return [];

    const db = await criarClienteServidor();
    const { data, error } = await db
      .from("membros_organizacao")
      .select("usuario_id, perfis(nome_completo, email)")
      .eq("organizacao_id", sessao.organizacaoId)
      .eq("ativo", true)
      .in("papel", PAPEIS_COM_AREA_PESSOAL);
    if (error) {
      registrarFalha("listarSocios", error);
      return [];
    }
    type Perfil = { nome_completo: string | null; email: string | null };
    return ((data ?? []) as unknown as { usuario_id: string; perfis: Perfil | Perfil[] | null }[]).map((m) => {
      const p = Array.isArray(m.perfis) ? m.perfis[0] : m.perfis;
      return { id: m.usuario_id, nome: p?.nome_completo ?? p?.email?.split("@")[0] ?? "Sem nome" };
    });
  } catch (e) {
    registrarFalha("listarSocios", e);
    return [];
  }
}

/** Contas ativas com o saldo já somado no banco. */
export async function listarContas(): Promise<SaldoConta[]> {
  if (modoDemonstracao()) return [];

  try {
    const sessao = await obterSessao();
    if (!sessao) return [];

    const db = await criarClienteServidor();
    const { data, error } = await db.rpc("saldos_das_contas", { p_org: sessao.organizacaoId });
    if (error) {
      registrarFalha("listarContas", error);
      return [];
    }
    const num = (v: number | string | null) => (v === null ? null : Number(v));
    return ((data ?? []) as SaldoConta[]).map((c) => ({
      ...c,
      saldo_inicial: Number(c.saldo_inicial),
      saldo_atual: Number(c.saldo_atual),
      extrato_saldo: num(c.extrato_saldo),
      sistema_no_extrato: num(c.sistema_no_extrato),
      nao_conciliados: Number(c.nao_conciliados),
    }));
  } catch (e) {
    registrarFalha("listarContas", e);
    return [];
  }
}
