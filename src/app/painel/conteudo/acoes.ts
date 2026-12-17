"use server";

import { revalidatePath } from "next/cache";
import { contextoDeAcao, falha, fkDaOrganizacao, pertence, type Resultado } from "@/lib/acoes";
import { guardarArquivo } from "@/lib/arquivos";
import {
  checklistPadrao,
  type EtapaConteudo,
  type FormatoConteudo,
  type ItemChecklist,
  type MetaConteudoCliente,
  type ReferenciaConteudo,
  type StatusAprovacao,
} from "@/lib/conteudo-dados";

export type DadosCriarConteudo = {
  titulo: string;
  cliente_id: string | null;
  etapa: EtapaConteudo;
  formato: FormatoConteudo;
  canais: string[];
  pilar: string;
  objetivo?: string | null;
  data_publicacao?: string | null;
  prazo_entrega?: string | null;
  gancho?: string | null;
  roteiro?: string | null;
  legenda?: string | null;
  cta?: string | null;
  link_brutos?: string | null;
  social_media_id?: string | null;
  editor_id?: string | null;
  designer_id?: string | null;
};

export async function criarConteudo(
  d: DadosCriarConteudo,
): Promise<Resultado & { id?: string }> {
  if (!d.titulo.trim()) return { ok: false, demo: false, erro: "Informe o título do conteúdo." };

  const ctx = await contextoDeAcao("conteudo", "criar");
  if (ctx.estado === "demo") return { ok: true, demo: true, id: `demo-${Date.now()}` };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  if (d.cliente_id && !(await fkDaOrganizacao(ctx.db, "clientes", d.cliente_id, ctx.sessao.organizacaoId))) {
    return { ok: false, demo: false, erro: "Cliente não encontrado." };
  }

  const { data, error } = await ctx.db
    .from("conteudos")
    .insert({
      organizacao_id: ctx.sessao.organizacaoId,
      cliente_id: d.cliente_id || null,
      titulo: d.titulo.trim(),
      etapa: d.etapa || "ideias",
      formato: d.formato || "reels",
      canais: d.canais.length ? d.canais : ["instagram_reels"],
      pilar: d.pilar || "autoridade",
      objetivo: d.objetivo?.trim() || null,
      data_publicacao: d.data_publicacao || null,
      prazo_entrega: d.prazo_entrega || null,
      gancho: d.gancho?.trim() || null,
      roteiro: d.roteiro?.trim() || null,
      legenda: d.legenda?.trim() || null,
      cta: d.cta?.trim() || null,
      link_brutos: d.link_brutos?.trim() || null,
      checklist: checklistPadrao(d.formato || "reels"),
      criado_por: ctx.sessao.usuarioId,
      social_media_id: d.social_media_id || ctx.sessao.usuarioId,
      editor_id: d.editor_id || null,
      designer_id: d.designer_id || null,
    })
    .select("id")
    .single();

  if (error) return falha("criarConteudo", error, "Não foi possível criar o conteúdo.");

  revalidatePath("/painel/conteudo");
  return { ok: true, demo: false, id: (data as { id: string }).id };
}

export type PayloadSalvarConteudo = {
  titulo: string;
  cliente_id: string | null;
  etapa: EtapaConteudo;
  formato: FormatoConteudo;
  canais: string[];
  pilar: string;
  objetivo: string | null;
  gancho: string | null;
  roteiro: string | null;
  legenda: string | null;
  hashtags: string | null;
  primeiro_comentario: string | null;
  cta: string | null;
  audio_referencia: string | null;
  link_brutos: string | null;
  referencias: ReferenciaConteudo[];
  checklist: ItemChecklist[];
  capa_url: string | null;
  midia_url: string | null;
  midia_tipo: string | null;
  laminas: string[];
  data_publicacao: string | null;
  prazo_entrega: string | null;
  link_publicado: string | null;
  social_media_id: string | null;
  editor_id: string | null;
  designer_id: string | null;
  status_aprovacao: StatusAprovacao;
};

export async function salvarConteudo(
  id: string,
  d: PayloadSalvarConteudo,
): Promise<Resultado> {
  if (!d.titulo.trim()) return { ok: false, demo: false, erro: "Informe o título." };

  const ctx = await contextoDeAcao("conteudo", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  if (!(await pertence(ctx.db, "conteudos", id, ctx.sessao.organizacaoId))) {
    return { ok: false, demo: false, erro: "Conteúdo não encontrado." };
  }

  const { error } = await ctx.db
    .from("conteudos")
    .update({
      titulo: d.titulo.trim(),
      cliente_id: d.cliente_id || null,
      etapa: d.etapa,
      formato: d.formato,
      canais: d.canais.length ? d.canais : ["instagram_reels"],
      pilar: d.pilar || "autoridade",
      objetivo: d.objetivo?.trim() || null,
      gancho: d.gancho?.trim() || null,
      roteiro: d.roteiro?.trim() || null,
      legenda: d.legenda?.trim() || null,
      hashtags: d.hashtags?.trim() || null,
      primeiro_comentario: d.primeiro_comentario?.trim() || null,
      cta: d.cta?.trim() || null,
      audio_referencia: d.audio_referencia?.trim() || null,
      link_brutos: d.link_brutos?.trim() || null,
      referencias: d.referencias ?? [],
      checklist: d.checklist ?? [],
      capa_url: d.capa_url || null,
      midia_url: d.midia_url || null,
      midia_tipo: d.midia_tipo || null,
      laminas: d.laminas ?? [],
      data_publicacao: d.data_publicacao || null,
      prazo_entrega: d.prazo_entrega || null,
      link_publicado: d.link_publicado?.trim() || null,
      publicado_em: d.etapa === "publicado" ? new Date().toISOString() : null,
      social_media_id: d.social_media_id || null,
      editor_id: d.editor_id || null,
      designer_id: d.designer_id || null,
      status_aprovacao:
        d.etapa === "aprovacao" && d.status_aprovacao === "rascunho"
          ? "aguardando"
          : d.status_aprovacao,
    })
    .eq("id", id)
    .eq("organizacao_id", ctx.sessao.organizacaoId);

  if (error) return falha("salvarConteudo", error, "Não foi possível salvar o conteúdo.");

  revalidatePath("/painel/conteudo");
  return { ok: true, demo: false };
}

export async function moverEtapaConteudo(
  id: string,
  novaEtapa: EtapaConteudo,
): Promise<Resultado> {
  const ctx = await contextoDeAcao("conteudo", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  const patch: Record<string, unknown> = { etapa: novaEtapa };
  if (novaEtapa === "aprovacao") patch.status_aprovacao = "aguardando";
  if (novaEtapa === "publicado") patch.publicado_em = new Date().toISOString();

  const { error } = await ctx.db
    .from("conteudos")
    .update(patch)
    .eq("id", id)
    .eq("organizacao_id", ctx.sessao.organizacaoId);

  if (error) return falha("moverEtapaConteudo", error, "Erro ao mover card.");
  revalidatePath("/painel/conteudo");
  return { ok: true, demo: false };
}

export async function reagendarConteudo(
  id: string,
  novaDataIso: string,
): Promise<Resultado> {
  const ctx = await contextoDeAcao("conteudo", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  const { error } = await ctx.db
    .from("conteudos")
    .update({ data_publicacao: novaDataIso })
    .eq("id", id)
    .eq("organizacao_id", ctx.sessao.organizacaoId);

  if (error) return falha("reagendarConteudo", error, "Erro ao reagendar.");
  revalidatePath("/painel/conteudo");
  return { ok: true, demo: false };
}

export async function excluirConteudo(id: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("conteudo", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  const { error } = await ctx.db
    .from("conteudos")
    .delete()
    .eq("id", id)
    .eq("organizacao_id", ctx.sessao.organizacaoId);

  if (error) return falha("excluirConteudo", error, "Não foi possível excluir.");
  revalidatePath("/painel/conteudo");
  return { ok: true, demo: false };
}

export async function enviarMidiaConteudo(
  formData: FormData,
): Promise<{ ok: true; url: string; tipo: string } | { ok: false; erro: string }> {
  const ctx = await contextoDeAcao("conteudo", "editar");
  if (ctx.estado === "demo") return { ok: false, erro: "Upload desativado no modo demo." };
  if (ctx.estado === "negado") return { ok: false, erro: ctx.erro };

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File)) return { ok: false, erro: "Nenhum arquivo selecionado." };

  const ehVideo = arquivo.type.startsWith("video/");
  const clienteId = formData.get("cliente_id");
  const salvo = await guardarArquivo(arquivo, {
    organizacaoId: ctx.sessao.organizacaoId,
    escopo: "conteudo",
    publico: !ehVideo,
    clienteId: typeof clienteId === "string" && clienteId ? clienteId : null,
    usuarioId: ctx.sessao.usuarioId,
    visivelAoCliente: true,
  });

  if (!salvo.ok) return { ok: false, erro: salvo.erro };
  return {
    ok: true,
    url: salvo.arquivo.url ?? salvo.arquivo.caminho,
    tipo: ehVideo ? "video" : "imagem",
  };
}

export async function salvarMetaConteudo(meta: MetaConteudoCliente): Promise<Resultado> {
  const ctx = await contextoDeAcao("conteudo", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  const { error } = await ctx.db
    .from("metas_conteudo_cliente")
    .upsert(
      {
        organizacao_id: ctx.sessao.organizacaoId,
        ...meta,
      },
      { onConflict: "organizacao_id,cliente_id" },
    );

  if (error) return falha("salvarMetaConteudo", error, "Não foi possível salvar a meta mensal.");
  revalidatePath("/painel/conteudo");
  return { ok: true, demo: false };
}
