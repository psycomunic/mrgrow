"use server";

import { revalidatePath } from "next/cache";
import { falha, type Resultado } from "@/lib/acoes";
import { contextoPessoal } from "@/lib/pessoal-trava";
import type { CategoriaPessoal, ContaPessoal, Gasto } from "@/lib/pessoal";
import { hoje } from "@/lib/tempo";

const DUPLICADO = "23505";
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const recusa = (erro: string) => ({ ok: false, demo: false, erro }) as const;
const dataOk = (d: string) => DATA.test(d) && !Number.isNaN(Date.parse(d));
const valorOk = (v: number) => Number.isFinite(v) && v > 0 && v < 10_000_000;
const novoId = () => `demo-${crypto.randomUUID()}`;

/**
 * Grava numa tabela da área pessoal e devolve a linha.
 *
 * O dono sai sempre da sessão, nunca do navegador, e o filtro por ele
 * repete a RLS: são duas travas para o mesmo segredo.
 */
async function gravar<T extends { id: string }>(
  tabela: "pessoal_gastos" | "pessoal_contas" | "pessoal_categorias",
  id: string | null,
  linha: Record<string, unknown>,
  colunas: string,
  repetido: string,
): Promise<Resultado & { item?: T }> {
  const ctx = await contextoPessoal(id ? "editar" : "criar");
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, item: { ...linha, id: id ?? novoId() } as unknown as T };
  }
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const eu = ctx.sessao.usuarioId;
  try {
    const t = ctx.db.from(tabela);
    const { data, error } = id
      ? await t.update(linha).eq("id", id).eq("usuario_id", eu).select(colunas)
      : await t.insert({ ...linha, usuario_id: eu }).select(colunas);
    if (error?.code === DUPLICADO) return recusa(repetido);
    if (error) return falha(`pessoal/${tabela}`, error, "Não foi possível salvar.");
    const salvo = (data as unknown as T[] | null)?.[0];
    if (!salvo) return recusa("Não encontrado. Atualize a página.");
    revalidatePath("/painel/minhas-financas");
    return { ok: true, demo: false, item: salvo };
  } catch (e) {
    return falha(`pessoal/${tabela}`, e, "Não foi possível salvar.");
  }
}

async function apagar(
  tabela: "pessoal_gastos" | "pessoal_contas" | "pessoal_categorias",
  id: string,
): Promise<Resultado> {
  const ctx = await contextoPessoal("excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  try {
    const { data, error } = await ctx.db
      .from(tabela)
      .delete()
      .eq("id", id)
      .eq("usuario_id", ctx.sessao.usuarioId)
      .select("id");
    if (error) return falha(`pessoal/${tabela}/apagar`, error, "Não foi possível excluir.");
    if (!data?.length) return recusa("Não encontrado. Atualize a página.");
    revalidatePath("/painel/minhas-financas");
    return { ok: true, demo: false };
  } catch (e) {
    return falha(`pessoal/${tabela}/apagar`, e, "Não foi possível excluir.");
  }
}

export type DadosGasto = Omit<Gasto, "id"> & { id: string | null };

export async function salvarGasto(d: DadosGasto): Promise<Resultado & { item?: Gasto }> {
  if (!valorOk(d.valor)) return recusa("Informe o valor.");
  if (!dataOk(d.data)) return recusa("Informe a data.");
  if (d.mes_conta && !dataOk(d.mes_conta)) return recusa("Mês da conta inválido.");
  if (d.descricao.length > 120) return recusa("A descrição ficou longa demais.");
  const comum = {
    descricao: d.descricao.trim(),
    valor: d.valor,
    data: d.data,
    categoria_id: d.categoria_id || null,
  };
  /* Editando, a origem não muda: é ela que diz qual conta foi paga. */
  const origem = {
    conta_id: d.conta_id || null,
    mes_conta: d.conta_id ? d.mes_conta : null,
    lancamento_id: d.lancamento_id || null,
    entrada: d.entrada === true,
  };
  const r = await gravar<Gasto>(
    "pessoal_gastos",
    d.id,
    d.id ? comum : { ...comum, ...origem },
    "id, descricao, valor, data, categoria_id, conta_id, mes_conta, lancamento_id, entrada",
    d.conta_id ? (d.entrada ? "Este recebimento já está marcado neste mês." : "Esta conta já está paga neste mês.") : "Este gasto já foi aceito.",
  );
  return r.item ? { ...r, item: { ...origem, ...r.item, valor: Number(r.item.valor) } } : r;
}

export async function excluirGasto(id: string) {
  return apagar("pessoal_gastos", id);
}

export type DadosContaPessoal = Omit<ContaPessoal, "id"> & { id: string | null };

export async function salvarContaPessoal(
  d: DadosContaPessoal,
): Promise<Resultado & { item?: ContaPessoal }> {
  const descricao = d.descricao.trim();
  if (descricao.length < 2 || descricao.length > 120) return recusa(d.entrada ? "Diga de onde vem." : "Diga o nome da conta.");
  if (!valorOk(d.valor)) return recusa("Informe o valor.");
  if (!dataOk(d.primeiro_vencimento)) return recusa("Informe a data.");
  if (d.parcelas !== null && !(Number.isInteger(d.parcelas) && d.parcelas >= 1 && d.parcelas <= 480)) {
    return recusa("Informe em quantas parcelas (de 1 a 480).");
  }
  const r = await gravar<ContaPessoal>(
    "pessoal_contas",
    d.id,
    {
      descricao,
      valor: d.valor,
      categoria_id: d.categoria_id || null,
      primeiro_vencimento: d.primeiro_vencimento,
      parcelas: d.parcelas,
      entrada: d.entrada === true,
    },
    "id, descricao, valor, categoria_id, primeiro_vencimento, parcelas, entrada",
    "Esta conta já existe.",
  );
  return r.item ? { ...r, item: { ...r.item, valor: Number(r.item.valor) } } : r;
}

/** Os pagamentos já feitos continuam na lista de gastos. */
export async function excluirContaPessoal(id: string) {
  return apagar("pessoal_contas", id);
}

export async function salvarCategoriaPessoal(
  d: Omit<CategoriaPessoal, "id"> & { id: string | null },
): Promise<Resultado & { item?: CategoriaPessoal }> {
  const nome = d.nome.trim();
  if (nome.length < 2 || nome.length > 40) return recusa("Informe um nome de 2 a 40 letras.");
  if (d.limite !== null && !valorOk(d.limite)) return recusa("Limite inválido.");
  const r = await gravar<CategoriaPessoal>(
    "pessoal_categorias",
    d.id,
    { nome, icone: d.icone.slice(0, 30) || "outros", limite: d.limite },
    "id, nome, icone, limite",
    "Já existe uma categoria com este nome.",
  );
  return r.item
    ? { ...r, item: { ...r.item, limite: r.item.limite === null ? null : Number(r.item.limite) } }
    : r;
}

/** Os gastos dela continuam, sem categoria. */
export async function excluirCategoriaPessoal(id: string) {
  return apagar("pessoal_categorias", id);
}

export async function salvarParaGastar(valor: number | null): Promise<Resultado> {
  if (valor !== null && !valorOk(valor)) return recusa("Informe o valor.");
  const ctx = await contextoPessoal("editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  try {
    const { error } = await ctx.db
      .from("pessoal_perfil")
      .upsert({ usuario_id: ctx.sessao.usuarioId, para_gastar: valor });
    if (error) return falha("salvarParaGastar", error, "Não foi possível salvar.");
    revalidatePath("/painel/minhas-financas");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("salvarParaGastar", e, "Não foi possível salvar.");
  }
}

/** "Paguei" ou "Recebi": vira um registro de hoje, com os dados da conta. */
export async function pagarConta(conta: ContaPessoal, mes: string) {
  return salvarGasto({
    id: null,
    descricao: conta.descricao,
    valor: conta.valor,
    data: hoje(),
    categoria_id: conta.categoria_id,
    conta_id: conta.id,
    mes_conta: mes,
    lancamento_id: null,
    entrada: conta.entrada,
  });
}

/** Devolve à agência uma despesa marcada como pessoal por engano. */
export async function devolverParaAgencia(id: string): Promise<Resultado> {
  const ctx = await contextoPessoal("editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  try {
    const { data, error } = await ctx.db
      .from("lancamentos")
      /* Sem categoria, ela volta a aparecer entre as que falta classificar. */
      .update({ pessoal_de: null, categoria_id: null })
      .eq("id", id)
      .eq("organizacao_id", ctx.sessao.organizacaoId)
      .eq("pessoal_de", ctx.sessao.usuarioId)
      .select("id");
    if (error) return falha("devolverParaAgencia", error, "Não foi possível devolver.");
    if (!data?.length) return recusa("Não encontrado. Atualize a página.");
    revalidatePath("/painel/minhas-financas");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("devolverParaAgencia", e, "Não foi possível devolver.");
  }
}
