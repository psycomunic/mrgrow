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
  conta_id: string | null;
  /** Caminho do comprovante no Storage — o arquivo já subiu antes daqui. */
  comprovante: string | null;
  observacoes: string;
};


const TIPOS = ["receita", "despesa"];
const STATUS = ["pendente", "previsto", "pago", "atrasado", "cancelado"];

/** O extrato informa a conta uma vez só, para o arquivo inteiro. */
type SemConta = Omit<DadosLancamento, "conta_id">;

function validar(d: SemConta): string | null {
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

function paraBanco(d: SemConta) {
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
    if (!(await fkDaOrganizacao(db, "contas_bancarias", d.conta_id, sessao.organizacaoId))) {
      return { ok: false, demo: false, erro: "Conta não encontrada." };
    }

    const { error } = await db.from("lancamentos").insert({
      organizacao_id: sessao.organizacaoId,
      criado_por: sessao.usuarioId,
      ...paraBanco(d),
      conta_id: d.conta_id || null,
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
    if (!(await fkDaOrganizacao(db, "contas_bancarias", d.conta_id, sessao.organizacaoId))) {
      return { ok: false, demo: false, erro: "Conta não encontrada." };
    }

    /* `.select("id")` não é enfeite: sem ele, um id inexistente ou de outra
       organização devolve zero linhas afetadas sem erro — e a tela mostraria
       "salvo" para uma escrita que não aconteceu. */
    const { data, error } = await db
      .from("lancamentos")
      .update({ ...paraBanco(d), conta_id: d.conta_id || null })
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

export type ResultadoImportacaoLote = Resultado & {
  criados?: number;
  vinculados?: number;
  /** Já estavam no sistema: outra pessoa importou no meio do caminho. */
  ignorados?: number;
};

export type ItemImportacao = SemConta & {
  id_extrato: string | null;
  /** Lançamento existente que esta linha paga; nulo cria um novo. */
  lancamento_id: string | null;
};

export type ExtratoImportado = {
  conta_id: string | null;
  arquivo: string;
  saldo_final: number | null;
  saldo_em: string | null;
};

/** Importa múltiplos lançamentos revisados de um extrato/foto/PDF em uma única operação. */
export async function importarLancamentosEmLote(
  itens: ItemImportacao[],
  extrato: ExtratoImportado,
): Promise<ResultadoImportacaoLote> {
  if (!itens.length) {
    return { ok: false, demo: false, erro: "Selecione ao menos um lançamento para importar." };
  }
  if (itens.length > 1000) {
    return { ok: false, demo: false, erro: "Máximo de 1000 lançamentos por importação." };
  }

  for (let i = 0; i < itens.length; i++) {
    const err = validar(itens[i]);
    if (err) {
      return { ok: false, demo: false, erro: `Linha ${i + 1}: ${err}` };
    }
  }

  const vinculos = itens.flatMap((i) => (i.lancamento_id ? [i.lancamento_id] : []));
  if (new Set(vinculos).size !== vinculos.length) {
    return { ok: false, demo: false, erro: "Duas linhas estão vinculadas ao mesmo lançamento." };
  }
  if (extrato.saldo_final !== null && !Number.isFinite(extrato.saldo_final)) {
    return { ok: false, demo: false, erro: "Saldo final do extrato inválido." };
  }
  if (extrato.saldo_final !== null && !/^\d{4}-\d{2}-\d{2}$/.test(extrato.saldo_em ?? "")) {
    return { ok: false, demo: false, erro: "Informe a data do saldo final." };
  }

  const ctx = await contextoDeAcao("financeiro", "criar");
  if (ctx.estado === "demo") {
    return {
      ok: true,
      demo: true,
      criados: itens.length - vinculos.length,
      vinculados: vinculos.length,
      ignorados: 0,
    };
  }
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  try {
    /* As FKs chegam do navegador: categoria e cliente precisam ser desta
       organização, e a categoria do mesmo tipo da linha. */
    const { data: cats, error: erroCats } = await ctx.db
      .from("categorias_financeiras")
      .select("id, tipo")
      .eq("organizacao_id", ctx.sessao.organizacaoId);
    if (erroCats) {
      return falha("importarLancamentosEmLote/categorias", erroCats, "Não foi possível conferir as categorias.");
    }
    const tipoDaCategoria = new Map(
      ((cats ?? []) as { id: string; tipo: string }[]).map((c) => [c.id, c.tipo]),
    );
    const invalida = itens.findIndex(
      (d) => d.categoria_id && tipoDaCategoria.get(d.categoria_id) !== d.tipo,
    );
    if (invalida >= 0) {
      return {
        ok: false,
        demo: false,
        erro: `Linha ${invalida + 1}: a categoria não existe mais ou é de outro tipo. Escolha outra.`,
      };
    }

    const idsClientes = [...new Set(itens.map((d) => d.cliente_id).filter((x) => x !== null))];
    const clientesOk = await Promise.all(
      idsClientes.map((id) => fkDaOrganizacao(ctx.db, "clientes", id, ctx.sessao.organizacaoId)),
    );
    if (clientesOk.includes(false)) {
      return { ok: false, demo: false, erro: "Um dos clientes reconhecidos não foi encontrado." };
    }

    /* Uma função no banco, e não insert + updates daqui: ou o extrato entra
       inteiro, ou nada entra. Meio extrato gravado é saldo que não bate. */
    const { data, error } = await ctx.db.rpc("importar_extrato", {
      p_org: ctx.sessao.organizacaoId,
      p_conta: extrato.conta_id,
      p_arquivo: extrato.arquivo.slice(0, 200),
      p_saldo: extrato.saldo_final,
      p_saldo_em: extrato.saldo_final === null ? null : extrato.saldo_em,
      p_itens: itens.map((d) => ({
        ...paraBanco(d),
        id_extrato: d.id_extrato,
        lancamento_id: d.lancamento_id,
      })),
    });

    if (error) {
      return falha(
        "importarLancamentosEmLote",
        error,
        error.message.includes("vinculo_invalido")
          ? "Um dos lançamentos vinculados mudou enquanto você revisava. Nada foi gravado: envie o arquivo de novo."
          : error.message.includes("conta_invalida")
            ? "Conta não encontrada."
            : "Não foi possível salvar. Nada foi gravado.",
      );
    }

    revalidatePath("/painel/financeiro");
    revalidatePath("/painel/recebimentos");
    revalidatePath("/painel");
    return {
      ok: true,
      demo: false,
      ...(data as { criados: number; vinculados: number; ignorados: number }),
    };
  } catch (e) {
    return falha("importarLancamentosEmLote", e, "Não foi possível salvar os lançamentos importados.");
  }
}
