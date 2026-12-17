"use server";

import { revalidatePath } from "next/cache";
import { contextoDeAcao, falha, fkDaOrganizacao, type Resultado } from "@/lib/acoes";
import { hoje } from "@/lib/tempo";

export type { Resultado };

export type DadosLancamento = {
  descricao: string;
  tipo: string;
  status: string;
  valor: number;
  valor_pago: number;
  vencimento: string;
  competencia: string;
  pago_em: string | null;
  forma_pagamento: string;
  categoria_id: string | null;
  cliente_id: string | null;
  /** Caminho do comprovante no Storage — o arquivo já subiu antes daqui. */
  comprovante: string | null;
  observacoes: string;
};


const TIPOS = ["receita", "despesa"];
const STATUS = ["pendente", "previsto", "pago", "atrasado", "cancelado"];

function validar(d: DadosLancamento): string | null {
  if (!d.descricao.trim()) return "Informe a descrição.";
  if (d.descricao.trim().length > 200) return "A descrição ficou longa demais.";
  if (!TIPOS.includes(d.tipo)) return "Tipo inválido.";
  if (!STATUS.includes(d.status)) return "Status inválido.";
  if (!Number.isFinite(d.valor) || d.valor <= 0) return "O valor precisa ser maior que zero.";
  if (d.valor > 100_000_000) return "Valor fora da faixa.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.vencimento)) return "Informe o vencimento.";
  if (Number.isNaN(new Date(d.vencimento).getTime())) return "Data de vencimento inválida.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.competencia)) return "Informe a competência.";
  if (d.pago_em && !/^\d{4}-\d{2}-\d{2}$/.test(d.pago_em)) return "Data de pagamento inválida.";

  if (!Number.isFinite(d.valor_pago) || d.valor_pago < 0) return "Valor pago inválido.";
  if (d.valor_pago > 100_000_000) return "Valor pago fora da faixa.";

  if (d.forma_pagamento && d.forma_pagamento.trim().length > 60) {
    return "Forma de pagamento longa demais.";
  }

  /* Marcar como pago sem dizer quando deixa o fluxo de caixa sem data
     para alocar o dinheiro — o lançamento sumiria do mês. */
  if (d.status === "pago" && !d.pago_em) return "Informe a data em que foi pago.";

  if (d.observacoes.length > 2000) return "As observações ficaram longas demais.";
  return null;
}

function paraBanco(d: DadosLancamento) {
  const pago = d.status === "pago";
  return {
    descricao: d.descricao.trim(),
    tipo: d.tipo,
    status: d.status,
    valor: d.valor,
    vencimento: d.vencimento,
    /* Competência é separada do vencimento porque são perguntas
       diferentes: a competência diz a que mês o valor pertence, o
       vencimento diz quando o dinheiro entra. Um fee de setembro pago em
       outubro conta no resultado de setembro e no caixa de outubro. */
    competencia: d.competencia,
    categoria_id: d.categoria_id || null,
    cliente_id: d.cliente_id || null,
    forma_pagamento: d.forma_pagamento || null,
    documento_url: d.comprovante || null,
    observacoes: d.observacoes.trim() || null,
    pago_em: pago ? d.pago_em : null,
    /* Pago sem valor informado quita o total — é o caso comum. Valor
       menor fica como está, para registrar pagamento parcial. */
    valor_pago: pago ? d.valor_pago || d.valor : 0,
  };
}

export async function criarLancamento(d: DadosLancamento): Promise<Resultado> {
  const erro = validar(d);
  if (erro) return { ok: false, demo: false, erro };

  const ctx = await contextoDeAcao("financeiro", "criar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    if (!(await fkDaOrganizacao(db, "clientes", d.cliente_id, sessao.organizacaoId))) {
      return { ok: false, demo: false, erro: "Cliente não encontrado." };
    }

    const { error } = await db.from("lancamentos").insert({
      organizacao_id: sessao.organizacaoId,
      criado_por: sessao.usuarioId,
      ...paraBanco(d),
    });

    if (error) return falha("criarLancamento", error, "Não foi possível criar o lançamento.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("criarLancamento", e, "Não foi possível criar o lançamento.");
  }
}

export async function atualizarLancamento(id: string, d: DadosLancamento): Promise<Resultado> {
  const erro = validar(d);
  if (erro) return { ok: false, demo: false, erro };

  const ctx = await contextoDeAcao("financeiro", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    if (!(await fkDaOrganizacao(db, "clientes", d.cliente_id, sessao.organizacaoId))) {
      return { ok: false, demo: false, erro: "Cliente não encontrado." };
    }

    /* `.select("id")` não é enfeite: sem ele, um id inexistente ou de outra
       organização devolve zero linhas afetadas sem erro — e a tela mostraria
       "salvo" para uma escrita que não aconteceu. */
    const { data, error } = await db
      .from("lancamentos")
      .update(paraBanco(d))
      .eq("id", id)
      .eq("organizacao_id", sessao.organizacaoId)
      .select("id");

    if (error) return falha("atualizarLancamento", error, "Não foi possível salvar.");
    if (!data?.length) return { ok: false, demo: false, erro: "Lançamento não encontrado." };
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("atualizarLancamento", e, "Não foi possível salvar.");
  }
}

/** Baixa rápida na tabela, sem abrir o formulário. */
export async function marcarPago(id: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("financeiro", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    const { data, error } = await db
      .from("lancamentos")
      .select("valor")
      .eq("id", id)
      .eq("organizacao_id", sessao.organizacaoId)
      .maybeSingle();

    if (error) return falha("marcarPago/leitura", error, "Não foi possível dar baixa.");
    if (!data) return { ok: false, demo: false, erro: "Lançamento não encontrado." };

    const { error: erroBaixa } = await db
      .from("lancamentos")
      .update({ status: "pago", pago_em: hoje(), valor_pago: Number(data.valor ?? 0) })
      .eq("id", id)
      .eq("organizacao_id", sessao.organizacaoId);

    if (erroBaixa) return falha("marcarPago", erroBaixa, "Não foi possível dar baixa.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("marcarPago", e, "Não foi possível dar baixa.");
  }
}

export async function excluirLancamento(id: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("financeiro", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    const { data, error } = await db
      .from("lancamentos")
      .delete()
      .eq("id", id)
      .eq("organizacao_id", sessao.organizacaoId)
      .select("id");

    if (error) return falha("excluirLancamento", error, "Não foi possível excluir.");
    if (!data?.length) return { ok: false, demo: false, erro: "Lançamento não encontrado." };
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("excluirLancamento", e, "Não foi possível excluir.");
  }
}

export type ResultadoCategoria = Resultado & {
  categoria?: { id: string; nome: string; tipo: string };
};

export async function criarCategoriaFinanceira(dados: {
  nome: string;
  tipo: "receita" | "despesa";
}): Promise<ResultadoCategoria> {
  const nome = dados.nome.trim();
  if (nome.length < 2) return { ok: false, demo: false, erro: "Informe o nome da categoria." };
  if (nome.length > 80) return { ok: false, demo: false, erro: "Nome muito longo." };
  if (!TIPOS.includes(dados.tipo)) return { ok: false, demo: false, erro: "Tipo inválido." };

  const ctx = await contextoDeAcao("financeiro", "criar");
  if (ctx.estado === "demo") {
    return {
      ok: true,
      demo: true,
      categoria: { id: `demo-${Date.now()}`, nome, tipo: dados.tipo },
    };
  }
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  try {
    const { data, error } = await ctx.db
      .from("categorias_financeiras")
      .insert({
        organizacao_id: ctx.sessao.organizacaoId,
        nome,
        tipo: dados.tipo,
      })
      .select("id, nome, tipo")
      .single();

    if (error) {
      if (error.code === "23505") {
        return { ok: false, demo: false, erro: "Já existe uma categoria com este nome." };
      }
      return falha("criarCategoriaFinanceira", error, "Não foi possível criar a categoria.");
    }

    revalidatePath("/painel/financeiro");
    return {
      ok: true,
      demo: false,
      categoria: data as { id: string; nome: string; tipo: string },
    };
  } catch (e) {
    return falha("criarCategoriaFinanceira", e, "Não foi possível criar a categoria.");
  }
}

export type ResultadoImportacaoLote = Resultado & {
  quantidade?: number;
  ids?: string[];
};

/** Importa múltiplos lançamentos revisados de um extrato/foto/PDF em uma única operação. */
export async function importarLancamentosEmLote(
  itens: DadosLancamento[],
): Promise<ResultadoImportacaoLote> {
  if (!itens.length) {
    return { ok: false, demo: false, erro: "Selecione ao menos um lançamento para importar." };
  }
  if (itens.length > 200) {
    return { ok: false, demo: false, erro: "Máximo de 200 lançamentos por importação." };
  }

  for (let i = 0; i < itens.length; i++) {
    const err = validar(itens[i]);
    if (err) {
      return { ok: false, demo: false, erro: `Linha ${i + 1}: ${err}` };
    }
  }

  const ctx = await contextoDeAcao("financeiro", "criar");
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, quantidade: itens.length, ids: itens.map((_, i) => `demo-${Date.now()}-${i}`) };
  }
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  try {
    const linhas = itens.map((d) => ({
      organizacao_id: ctx.sessao.organizacaoId,
      ...paraBanco(d),
    }));

    const { data, error } = await ctx.db
      .from("lancamentos")
      .insert(linhas)
      .select("id");

    if (error) {
      return falha("importarLancamentosEmLote", error, "Não foi possível salvar os lançamentos importados.");
    }

    revalidatePath("/painel/financeiro");
    revalidatePath("/painel/recebimentos");
    revalidatePath("/painel");

    const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
    return { ok: true, demo: false, quantidade: ids.length, ids };
  } catch (e) {
    return falha("importarLancamentosEmLote", e, "Não foi possível salvar os lançamentos importados.");
  }
}
