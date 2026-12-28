"use server";

import { revalidatePath } from "next/cache";
import { contextoDeAcao, falha, type Resultado } from "@/lib/acoes";
import { eFormaFixa, type FormaPagamento } from "@/lib/formas-pagamento";
import { slugLivre } from "@/lib/slug-cliente";

const DUPLICADO = "23505";
const recusa = (erro: string) => ({ ok: false, demo: false, erro }) as const;

function erroDaForma(nome: string): string | null {
  if (nome.length < 2) return "Informe um nome com pelo menos 2 letras.";
  if (nome.length > 60) return "O nome ficou longo demais.";
  if (eFormaFixa(nome)) return "Esta forma já está na lista.";
  return null;
}

export async function criarForma(texto: string): Promise<Resultado & { item?: FormaPagamento }> {
  const nome = texto.trim();
  const erro = erroDaForma(nome);
  if (erro) return recusa(erro);

  const ctx = await contextoDeAcao("financeiro", "criar");
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, item: { id: `demo-${crypto.randomUUID()}`, nome } };
  }
  if (ctx.estado === "negado") return recusa(ctx.erro);

  try {
    const { data, error } = await ctx.db
      .from("formas_pagamento")
      .insert({ organizacao_id: ctx.sessao.organizacaoId, nome })
      .select("id, nome")
      .single();
    if (error?.code === DUPLICADO) return recusa("Esta forma já está na lista.");
    if (error) return falha("criarForma", error, "Não foi possível criar a forma de pagamento.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false, item: data as FormaPagamento };
  } catch (e) {
    return falha("criarForma", e, "Não foi possível criar a forma de pagamento.");
  }
}

/** Os lançamentos que usam o nome antigo mudam junto, por gatilho no banco. */
export async function renomearForma(id: string, texto: string): Promise<Resultado> {
  const nome = texto.trim();
  const erro = erroDaForma(nome);
  if (erro) return recusa(erro);

  const ctx = await contextoDeAcao("financeiro", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);

  try {
    const { data, error } = await ctx.db
      .from("formas_pagamento")
      .update({ nome })
      .eq("id", id)
      .eq("organizacao_id", ctx.sessao.organizacaoId)
      .select("id");
    if (error?.code === DUPLICADO) return recusa("Esta forma já está na lista.");
    if (error) return falha("renomearForma", error, "Não foi possível renomear.");
    if (!data?.length) return recusa("Forma de pagamento não encontrada.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("renomearForma", e, "Não foi possível renomear.");
  }
}

/** Sai da lista; os lançamentos que já usam continuam como estão. */
export async function excluirForma(id: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("financeiro", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);

  try {
    const { data, error } = await ctx.db
      .from("formas_pagamento")
      .delete()
      .eq("id", id)
      .eq("organizacao_id", ctx.sessao.organizacaoId)
      .select("id");
    if (error) return falha("excluirForma", error, "Não foi possível excluir.");
    if (!data?.length) return recusa("Forma de pagamento não encontrada.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("excluirForma", e, "Não foi possível excluir.");
  }
}

/**
 * Cliente só com o nome, a partir do lançamento.
 *
 * Usa a permissão do financeiro de propósito: o papel não edita nem apaga
 * clientes, e abrir `clientes:criar` para ele liberaria a ficha inteira.
 */
export async function criarClientePeloNome(
  texto: string,
): Promise<Resultado & { item?: { id: string; nome: string } }> {
  const nome = texto.trim();
  if (nome.length < 2) return recusa("Informe um nome com pelo menos 2 letras.");
  if (nome.length > 120) return recusa("O nome ficou longo demais.");

  const ctx = await contextoDeAcao("financeiro", "criar");
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, item: { id: `demo-${crypto.randomUUID()}`, nome } };
  }
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const org = ctx.sessao.organizacaoId;

  try {
    const slug = await slugLivre(ctx.db, org, nome);
    if (!slug) return recusa("O nome precisa ter letras ou números.");
    const { data, error } = await ctx.db
      .from("clientes")
      .insert({ organizacao_id: org, nome, slug, responsavel_id: ctx.sessao.usuarioId })
      .select("id, nome")
      .single();
    if (error) return falha("criarClientePeloNome", error, "Não foi possível criar o cliente.");
    revalidatePath("/painel/financeiro");
    revalidatePath("/painel/clientes");
    return { ok: true, demo: false, item: data as { id: string; nome: string } };
  } catch (e) {
    return falha("criarClientePeloNome", e, "Não foi possível criar o cliente.");
  }
}
