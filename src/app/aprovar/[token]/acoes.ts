"use server";

import { revalidatePath } from "next/cache";
import { criarClienteAdmin } from "@/lib/supabase/servidor";
import { registrarFalha } from "@/lib/dados";

export async function responderAprovacaoConteudo(dados: {
  token: string;
  decisao: "aprovado" | "ajustes";
  nome: string;
  feedback?: string;
}): Promise<{ ok: boolean; erro?: string }> {
  const nome = dados.nome.trim() || "Cliente";
  const feedback = dados.feedback?.trim() || null;

  if (dados.decisao === "ajustes" && !feedback) {
    return { ok: false, erro: "Escreva o que gostaria de ajustar." };
  }

  try {
    const admin = criarClienteAdmin();
    const { data: item } = await admin
      .from("conteudos")
      .select("id, organizacao_id")
      .eq("token_aprovacao", dados.token)
      .maybeSingle();

    if (!item) return { ok: false, erro: "Link de aprovação inválido ou expirado." };

    const { id, organizacao_id } = item as { id: string; organizacao_id: string };

    const { error } = await admin
      .from("conteudos")
      .update({
        status_aprovacao: dados.decisao,
        etapa: dados.decisao === "aprovado" ? "agendado" : "ajustes",
        aprovado_por_nome: nome,
        aprovado_em: new Date().toISOString(),
        feedback_cliente: feedback,
      })
      .eq("id", id);

    if (error) {
      registrarFalha("responderAprovacaoConteudo", error);
      return { ok: false, erro: "Não foi possível registrar sua resposta." };
    }

    if (feedback) {
      await admin.from("comentarios_conteudo").insert({
        organizacao_id,
        conteudo_id: id,
        autor_nome: nome,
        visivel_ao_cliente: true,
        mensagem: feedback,
      });
    }

    revalidatePath(`/aprovar/${dados.token}`);
    revalidatePath("/painel/conteudo");
    return { ok: true };
  } catch (e) {
    registrarFalha("responderAprovacaoConteudo", e);
    return { ok: false, erro: "Erro interno ao registrar resposta." };
  }
}
