"use server";

import { revalidatePath } from "next/cache";
import { contextoDeAcao, falha, type Banco, type Resultado } from "@/lib/acoes";
import type { Categoria, Classificacao } from "@/lib/plano-contas";

const TIPOS = ["receita", "despesa"];
const DUPLICADO = "23505";

function validarNome(nome: string): string | null {
  if (nome.length < 2) return "Informe um nome com pelo menos 2 letras.";
  if (nome.length > 80) return "O nome ficou longo demais.";
  return null;
}

const recusa = (erro: string) => ({ ok: false, demo: false, erro }) as const;

/** Confere que a linha é da organização e do tipo esperado. */
async function existeDoTipo(
  db: Banco,
  tabela: "classificacoes_financeiras" | "categorias_financeiras",
  id: string,
  tipo: string,
  organizacaoId: string,
) {
  const { data } = await db
    .from(tabela)
    .select("id")
    .eq("id", id)
    .eq("tipo", tipo)
    .eq("organizacao_id", organizacaoId)
    .maybeSingle();
  return !!data;
}

/* ── Classificações ─────────────────────────────────────────────── */

export async function criarClassificacao(dados: {
  nome: string;
  tipo: string;
}): Promise<Resultado & { item?: Classificacao }> {
  const nome = dados.nome.trim();
  const erro = validarNome(nome);
  if (erro) return recusa(erro);
  if (!TIPOS.includes(dados.tipo)) return recusa("Tipo inválido.");

  const ctx = await contextoDeAcao("financeiro", "criar");
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, item: { id: `demo-${crypto.randomUUID()}`, nome, tipo: dados.tipo } };
  }
  if (ctx.estado === "negado") return recusa(ctx.erro);

  try {
    const { data, error } = await ctx.db
      .from("classificacoes_financeiras")
      .insert({ organizacao_id: ctx.sessao.organizacaoId, nome, tipo: dados.tipo })
      .select("id, nome, tipo")
      .single();
    if (error?.code === DUPLICADO) return recusa("Já existe uma classificação com este nome.");
    if (error) return falha("criarClassificacao", error, "Não foi possível criar a classificação.");

    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false, item: data as Classificacao };
  } catch (e) {
    return falha("criarClassificacao", e, "Não foi possível criar a classificação.");
  }
}

export async function renomearClassificacao(id: string, novoNome: string): Promise<Resultado> {
  const nome = novoNome.trim();
  const erro = validarNome(nome);
  if (erro) return recusa(erro);

  const ctx = await contextoDeAcao("financeiro", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);

  try {
    const { data, error } = await ctx.db
      .from("classificacoes_financeiras")
      .update({ nome })
      .eq("id", id)
      .eq("organizacao_id", ctx.sessao.organizacaoId)
      .select("id");
    if (error?.code === DUPLICADO) return recusa("Já existe uma classificação com este nome.");
    if (error) return falha("renomearClassificacao", error, "Não foi possível renomear.");
    if (!data?.length) return recusa("Classificação não encontrada.");

    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("renomearClassificacao", e, "Não foi possível renomear.");
  }
}

/** As categorias dela ficam sem classificação; nenhum lançamento muda. */
export async function excluirClassificacao(id: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("financeiro", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);

  try {
    const { data, error } = await ctx.db
      .from("classificacoes_financeiras")
      .delete()
      .eq("id", id)
      .eq("organizacao_id", ctx.sessao.organizacaoId)
      .select("id");
    if (error) return falha("excluirClassificacao", error, "Não foi possível excluir.");
    if (!data?.length) return recusa("Classificação não encontrada.");

    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("excluirClassificacao", e, "Não foi possível excluir.");
  }
}

/* ── Categorias ─────────────────────────────────────────────────── */

export async function criarCategoria(dados: {
  nome: string;
  tipo: string;
  classificacao_id: string | null;
}): Promise<Resultado & { item?: Categoria }> {
  const nome = dados.nome.trim();
  const erro = validarNome(nome);
  if (erro) return recusa(erro);
  if (!TIPOS.includes(dados.tipo)) return recusa("Tipo inválido.");

  const ctx = await contextoDeAcao("financeiro", "criar");
  const linha = { nome, tipo: dados.tipo, classificacao_id: dados.classificacao_id };
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, item: { id: `demo-${crypto.randomUUID()}`, ...linha } };
  }
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const org = ctx.sessao.organizacaoId;

  try {
    if (
      linha.classificacao_id &&
      !(await existeDoTipo(ctx.db, "classificacoes_financeiras", linha.classificacao_id, linha.tipo, org))
    ) {
      return recusa("Classificação não encontrada.");
    }

    const { data, error } = await ctx.db
      .from("categorias_financeiras")
      .insert({ organizacao_id: org, ...linha })
      .select("id, nome, tipo, classificacao_id")
      .single();
    if (error?.code === DUPLICADO) return recusa("Já existe uma categoria com este nome.");
    if (error) return falha("criarCategoria", error, "Não foi possível criar a categoria.");

    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false, item: data as Categoria };
  } catch (e) {
    return falha("criarCategoria", e, "Não foi possível criar a categoria.");
  }
}

/** Renomeia a categoria ou a muda de classificação. */
export async function atualizarCategoria(c: Categoria): Promise<Resultado> {
  const nome = c.nome.trim();
  const erro = validarNome(nome);
  if (erro) return recusa(erro);

  const ctx = await contextoDeAcao("financeiro", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const org = ctx.sessao.organizacaoId;

  try {
    if (
      c.classificacao_id &&
      !(await existeDoTipo(ctx.db, "classificacoes_financeiras", c.classificacao_id, c.tipo, org))
    ) {
      return recusa("Classificação não encontrada.");
    }

    /* O tipo entra no filtro, e não no update: ele nunca muda, porque os
       lançamentos já gravados ficariam com categoria do tipo errado. */
    const { data, error } = await ctx.db
      .from("categorias_financeiras")
      .update({ nome, classificacao_id: c.classificacao_id })
      .eq("id", c.id)
      .eq("tipo", c.tipo)
      .eq("organizacao_id", org)
      .select("id");
    if (error?.code === DUPLICADO) return recusa("Já existe uma categoria com este nome.");
    if (error) return falha("atualizarCategoria", error, "Não foi possível salvar.");
    if (!data?.length) return recusa("Categoria não encontrada.");

    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("atualizarCategoria", e, "Não foi possível salvar.");
  }
}

async function contarUso(db: Banco, categoriaId: string, organizacaoId: string) {
  const { count, error } = await db
    .from("lancamentos")
    .select("id", { count: "exact", head: true })
    .eq("categoria_id", categoriaId)
    .eq("organizacao_id", organizacaoId);
  if (error) throw error;
  return count ?? 0;
}

/** Quantos lançamentos usam a categoria — contado no banco, não na tela. */
export async function usoDaCategoria(id: string): Promise<Resultado & { uso?: number }> {
  const ctx = await contextoDeAcao("financeiro", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true, uso: 0 };
  if (ctx.estado === "negado") return recusa(ctx.erro);

  try {
    return { ok: true, demo: false, uso: await contarUso(ctx.db, id, ctx.sessao.organizacaoId) };
  } catch (e) {
    return falha("usoDaCategoria", e, "Não foi possível conferir o uso da categoria.");
  }
}

/**
 * Exclui a categoria, levando antes os lançamentos para o destino.
 *
 * `destino` indefinido quer dizer "ninguém escolheu": se houver
 * lançamentos, a exclusão é recusada. `null` é a escolha explícita de
 * deixá-los sem categoria. A mudança vem antes da exclusão: se algo falhar
 * no meio, sobra uma categoria vazia, e nunca lançamento órfão.
 */
export async function excluirCategoria(
  id: string,
  tipo: string,
  destino?: string | null,
): Promise<Resultado> {
  if (destino === id) return recusa("Escolha outra categoria como destino.");

  const ctx = await contextoDeAcao("financeiro", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const { db } = ctx;
  const org = ctx.sessao.organizacaoId;

  try {
    if (!(await existeDoTipo(db, "categorias_financeiras", id, tipo, org))) {
      return recusa("Categoria não encontrada.");
    }

    if (destino === undefined) {
      const uso = await contarUso(db, id, org);
      if (uso > 0) return recusa(`A categoria tem ${uso} lançamento(s). Escolha para onde vão.`);
    } else if (destino) {
      if (!(await existeDoTipo(db, "categorias_financeiras", destino, tipo, org))) {
        return recusa("A categoria de destino não foi encontrada.");
      }
      const { error } = await db
        .from("lancamentos")
        .update({ categoria_id: destino })
        .eq("categoria_id", id)
        .eq("organizacao_id", org);
      if (error) return falha("excluirCategoria/mover", error, "Não foi possível mover os lançamentos.");
    }

    const { data, error } = await db
      .from("categorias_financeiras")
      .delete()
      .eq("id", id)
      .eq("organizacao_id", org)
      .select("id");
    if (error) return falha("excluirCategoria", error, "Não foi possível excluir.");
    if (!data?.length) return recusa("Categoria não encontrada.");

    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("excluirCategoria", e, "Não foi possível excluir.");
  }
}

/** Troca a categoria direto na lista, sem abrir o formulário. */
export async function trocarCategoria(
  lancamentoId: string,
  tipo: string,
  categoriaId: string | null,
): Promise<Resultado> {
  const ctx = await contextoDeAcao("financeiro", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const org = ctx.sessao.organizacaoId;

  try {
    if (categoriaId && !(await existeDoTipo(ctx.db, "categorias_financeiras", categoriaId, tipo, org))) {
      return recusa("Categoria não encontrada.");
    }
    const { data, error } = await ctx.db
      .from("lancamentos")
      .update({ categoria_id: categoriaId })
      .eq("id", lancamentoId)
      .eq("tipo", tipo)
      .eq("organizacao_id", org)
      .select("id");
    if (error) return falha("trocarCategoria", error, "Não foi possível trocar a categoria.");
    if (!data?.length) return recusa("Lançamento não encontrado.");

    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("trocarCategoria", e, "Não foi possível trocar a categoria.");
  }
}
