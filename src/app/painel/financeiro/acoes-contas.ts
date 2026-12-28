"use server";

import { revalidatePath } from "next/cache";
import { contextoDeAcao, falha, fkDaOrganizacao, type Resultado } from "@/lib/acoes";
import {
  DIAS_ADIANTADO,
  DIAS_ATRASO,
  sugerir,
  type Candidato,
  type LinhaExtrato,
  type SaldoConta,
  type Sugestao,
} from "@/lib/conciliacao";
import { carregarFinanceiro } from "@/lib/financeiro";
import { PAPEIS_COM_AREA_PESSOAL } from "@/lib/papeis";
import type { Categoria } from "@/lib/plano-contas";

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const recusa = (erro: string) => ({ ok: false, demo: false, erro }) as const;

export type DadosConta = {
  id: string | null;
  nome: string;
  instituicao: string;
  saldo_inicial: number;
  saldo_inicial_em: string;
};

export async function salvarConta(d: DadosConta): Promise<Resultado & { conta?: SaldoConta }> {
  const nome = d.nome.trim();
  if (nome.length < 2 || nome.length > 80) return recusa("Informe o nome da conta (até 80 letras).");
  if (d.instituicao.length > 80) return recusa("O nome do banco ficou longo demais.");
  if (!Number.isFinite(d.saldo_inicial) || Math.abs(d.saldo_inicial) > 100_000_000) {
    return recusa("Saldo inicial inválido.");
  }
  if (!DATA.test(d.saldo_inicial_em)) return recusa("Informe a data do saldo inicial.");

  const linha = {
    nome,
    instituicao: d.instituicao.trim() || null,
    saldo_inicial: d.saldo_inicial,
    saldo_inicial_em: d.saldo_inicial_em,
  };
  const conta = (id: string): SaldoConta => ({
    id,
    ...linha,
    saldo_atual: linha.saldo_inicial,
    extrato_saldo: null,
    extrato_em: null,
    sistema_no_extrato: null,
    nao_conciliados: 0,
  });

  const ctx = await contextoDeAcao("financeiro", d.id ? "editar" : "criar");
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, conta: conta(d.id ?? `demo-${crypto.randomUUID()}`) };
  }
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const org = ctx.sessao.organizacaoId;

  try {
    const tabela = ctx.db.from("contas_bancarias");
    const { data, error } = d.id
      ? await tabela.update(linha).eq("id", d.id).eq("organizacao_id", org).select("id")
      : await tabela.insert({ organizacao_id: org, ...linha }).select("id");
    if (error) return falha("salvarConta", error, "Não foi possível salvar a conta.");
    if (!data?.length) return recusa("Conta não encontrada.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false, conta: conta((data[0] as { id: string }).id) };
  } catch (e) {
    return falha("salvarConta", e, "Não foi possível salvar a conta.");
  }
}

/** Arquiva em vez de apagar: os lançamentos seguem ligados à conta. */
export async function arquivarConta(id: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("financeiro", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  try {
    const { data, error } = await ctx.db
      .from("contas_bancarias")
      .update({ ativa: false })
      .eq("id", id)
      .eq("organizacao_id", ctx.sessao.organizacaoId)
      .select("id");
    if (error) return falha("arquivarConta", error, "Não foi possível arquivar.");
    if (!data?.length) return recusa("Conta não encontrada.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("arquivarConta", e, "Não foi possível arquivar.");
  }
}

function somarDias(iso: string, n: number) {
  return new Date(Date.parse(iso) + n * 86_400_000).toISOString().slice(0, 10);
}

function emLotes<T>(lista: T[], n: number): T[][] {
  return Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, i * n + n));
}

type LinhaCandidata = Omit<Candidato, "cliente" | "valor"> & {
  valor: number | string;
  conta_id: string | null;
  clientes: { nome: string } | { nome: string }[] | null;
};

/** Confere o extrato contra o que já existe, antes de gravar qualquer coisa. */
export async function buscarCorrespondencias(
  contaId: string | null,
  linhas: (LinhaExtrato & { chave: string | null })[],
): Promise<Resultado & { jaImportadas?: string[]; sugestoes?: [string, Sugestao][] }> {
  if (!linhas.length) return { ok: true, demo: false, jaImportadas: [], sugestoes: [] };
  if (linhas.length > 1000) return recusa("O arquivo tem mais de 1000 linhas. Exporte um período menor.");
  if (linhas.some((l) => !DATA.test(l.data) || !Number.isFinite(l.valor))) {
    return recusa("Há linhas com data ou valor inválido.");
  }

  const ctx = await contextoDeAcao("financeiro", "criar");
  if (ctx.estado === "demo") {
    const { lancamentos } = await carregarFinanceiro();
    return { ok: true, demo: true, jaImportadas: [], sugestoes: [...sugerir(linhas, lancamentos)] };
  }
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const { db } = ctx;
  const org = ctx.sessao.organizacaoId;

  try {
    const chaves = contaId ? linhas.flatMap((l) => (l.chave ? [l.chave] : [])) : [];
    const datas = linhas.map((l) => l.data).sort();
    /* Margem dos dois lados: o vencimento pode estar longe do pagamento. */
    const de = somarDias(datas[0], -(DIAS_ATRASO + 30));
    const ate = somarDias(datas[datas.length - 1], DIAS_ADIANTADO + 30);
    const valores = [...new Set(linhas.map((l) => l.valor))];

    const [existentes, candidatos] = await Promise.all([
      Promise.all(
        emLotes(chaves, 50).map((c) =>
          db.from("lancamentos").select("id_extrato").eq("organizacao_id", org).eq("conta_id", contaId!).in("id_extrato", c),
        ),
      ),
      Promise.all(
        emLotes(valores, 40).map((v) =>
          db
            .from("lancamentos")
            .select("id, tipo, status, valor, vencimento, pago_em, descricao, categoria_id, conta_id, clientes(nome)")
            .eq("organizacao_id", org)
            .is("id_extrato", null)
            .neq("status", "cancelado")
            .gte("vencimento", de)
            .lte("vencimento", ate)
            .in("valor", v)
            .order("vencimento", { ascending: false }),
        ),
      ),
    ]);
    const erro = [...existentes, ...candidatos].find((r) => r.error)?.error;
    if (erro) return falha("buscarCorrespondencias", erro, "Não foi possível conferir o que já existe.");

    const jaTem = new Set(
      existentes.flatMap((r) => ((r.data ?? []) as { id_extrato: string }[]).map((x) => x.id_extrato)),
    );
    const jaImportadas = linhas.filter((l) => l.chave && jaTem.has(l.chave)).map((l) => l.ref);
    const fora = new Set(jaImportadas);
    const abertos = candidatos
      .flatMap((r) => (r.data ?? []) as unknown as LinhaCandidata[])
      .filter((c) => !c.conta_id || c.conta_id === contaId)
      .map(({ clientes, ...c }): Candidato => ({
        ...c,
        valor: Number(c.valor),
        cliente: (Array.isArray(clientes) ? clientes[0] : clientes)?.nome ?? null,
      }));
    return {
      ok: true,
      demo: false,
      jaImportadas,
      sugestoes: [...sugerir(linhas.filter((l) => !fora.has(l.ref)), abertos)],
    };
  } catch (e) {
    return falha("buscarCorrespondencias", e, "Não foi possível conferir o que já existe.");
  }
}

/** Conferência à mão, para o que não veio de extrato. */
export async function conciliar(
  id: string,
  contaId: string,
  pagoEm: string,
): Promise<Resultado> {
  if (!DATA.test(pagoEm)) return recusa("Informe a data em que o dinheiro passou na conta.");
  const ctx = await contextoDeAcao("financeiro", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const org = ctx.sessao.organizacaoId;
  try {
    if (!contaId || !(await fkDaOrganizacao(ctx.db, "contas_bancarias", contaId, org))) {
      return recusa("Escolha a conta.");
    }
    const { data, error } = await ctx.db
      .from("lancamentos")
      .update({ conta_id: contaId, pago_em: pagoEm, conciliado_em: new Date().toISOString() })
      .eq("id", id)
      .eq("organizacao_id", org)
      .eq("status", "pago")
      .select("id");
    if (error) return falha("conciliar", error, "Não foi possível conciliar.");
    if (!data?.length) return recusa("Só dá para conciliar lançamento pago.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("conciliar", e, "Não foi possível conciliar.");
  }
}

export async function desfazerConciliacao(id: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("financeiro", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return recusa(ctx.erro);
  try {
    const { data, error } = await ctx.db
      .from("lancamentos")
      .update({ conciliado_em: null })
      .eq("id", id)
      .eq("organizacao_id", ctx.sessao.organizacaoId)
      .select("id");
    if (error) return falha("desfazerConciliacao", error, "Não foi possível desfazer.");
    if (!data?.length) return recusa("Lançamento não encontrado.");
    revalidatePath("/painel/financeiro");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("desfazerConciliacao", e, "Não foi possível desfazer.");
  }
}

const RETIRADA = "Retirada de sócio";

/**
 * Diz que uma despesa paga pela agência é de um sócio, ou desfaz (`null`).
 *
 * Na agência ela vira retirada. Para a pessoa, aparece em "Minhas
 * finanças" esperando o aceite: daqui ninguém grava na área dela.
 */
export async function marcarPessoal(
  id: string,
  socioId: string | null,
): Promise<Resultado & { categoria?: Categoria }> {
  const ctx = await contextoDeAcao("financeiro", "editar");
  const base = { nome: RETIRADA, tipo: "despesa", classificacao_id: null };
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, categoria: socioId ? { id: "demo-retirada", ...base } : undefined };
  }
  if (ctx.estado === "negado") return recusa(ctx.erro);
  const org = ctx.sessao.organizacaoId;
  try {
    let categoria: Categoria | undefined;
    if (socioId) {
      const { data: socio } = await ctx.db
        .from("membros_organizacao")
        .select("usuario_id")
        .eq("organizacao_id", org)
        .eq("usuario_id", socioId)
        .eq("ativo", true)
        .in("papel", PAPEIS_COM_AREA_PESSOAL)
        .maybeSingle();
      if (!socio) return recusa("Esta pessoa não tem área pessoal.");

      const colunas = "id, nome, tipo, classificacao_id";
      const { data: existente, error: erroBusca } = await ctx.db
        .from("categorias_financeiras")
        .select(colunas)
        .eq("organizacao_id", org)
        .eq("tipo", "despesa")
        .ilike("nome", RETIRADA)
        .limit(1)
        .maybeSingle();
      if (erroBusca) return falha("marcarPessoal/categoria", erroBusca, "Não foi possível salvar.");
      if (existente) categoria = existente as Categoria;
      else {
        const { data, error } = await ctx.db
          .from("categorias_financeiras")
          .insert({ organizacao_id: org, nome: RETIRADA, tipo: "despesa" })
          .select(colunas)
          .single();
        if (error) return falha("marcarPessoal/criar", error, "Não foi possível salvar.");
        categoria = data as Categoria;
      }
    }

    const { data, error } = await ctx.db
      .from("lancamentos")
      .update({ pessoal_de: socioId, categoria_id: categoria?.id ?? null })
      .eq("id", id)
      .eq("organizacao_id", org)
      .eq("tipo", "despesa")
      .select("id");
    if (error) return falha("marcarPessoal", error, "Não foi possível salvar.");
    if (!data?.length) return recusa("Lançamento não encontrado.");
    revalidatePath("/painel/financeiro");
    revalidatePath("/painel/minhas-financas");
    return { ok: true, demo: false, categoria };
  } catch (e) {
    return falha("marcarPessoal", e, "Não foi possível salvar.");
  }
}
