"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contextoDeAcao, falha, fkDaOrganizacao, pertence, type Resultado } from "@/lib/acoes";
import { guardarArquivo } from "@/lib/arquivos";
import {
  normalizarSlugBio,
  normalizarTema,
  type LinkBio,
  type RastreamentoBio,
  type RedesSociaisBio,
  type SeoBio,
  type TemaBio,
} from "@/lib/bio-temas";

const EsquemaCriar = z.object({
  titulo: z.string().trim().min(2, "Informe o nome exibido na bio.").max(120),
  slug: z.string().trim().min(2, "Informe o slug da URL.").max(60),
  subtitulo: z.string().trim().max(160).optional().nullable(),
  bio: z.string().trim().max(500).optional().nullable(),
  cliente_id: z.string().uuid().optional().nullable(),
  preset: z.enum(["estetica_nude", "luxo_escuro", "clean_claro", "mr_grow_dark"]).optional(),
  instagram: z.string().trim().max(240).optional().nullable(),
  whatsapp: z.string().trim().max(240).optional().nullable(),
  incluirLinksIniciais: z.boolean().optional(),
});

export type ResultadoCriarBio = Resultado & { id?: string };

export async function criarPaginaBio(entrada: z.input<typeof EsquemaCriar>): Promise<ResultadoCriarBio> {
  const ctx = await contextoDeAcao("bio", "criar");
  if (ctx.estado === "demo") return { ok: true, demo: true, id: "demo-rayle" };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  const parsed = EsquemaCriar.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, demo: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const dados = parsed.data;
  const slug = normalizarSlugBio(dados.slug);
  if (slug.length < 2) {
    return { ok: false, demo: false, erro: "O slug precisa ter ao menos 2 letras ou números." };
  }

  if (dados.cliente_id && !(await fkDaOrganizacao(ctx.db, "clientes", dados.cliente_id, ctx.sessao.organizacaoId))) {
    return { ok: false, demo: false, erro: "Cliente não encontrado." };
  }

  const tema = normalizarTema({ preset: dados.preset ?? "estetica_nude" });
  const redes: RedesSociaisBio = {};
  if (dados.instagram?.trim()) redes.instagram = dados.instagram.trim();
  if (dados.whatsapp?.trim()) redes.whatsapp = dados.whatsapp.trim();

  const { data: criada, error } = await ctx.db
    .from("paginas_bio")
    .insert({
      organizacao_id: ctx.sessao.organizacaoId,
      cliente_id: dados.cliente_id ?? null,
      slug,
      publicada: false,
      titulo: dados.titulo,
      subtitulo: dados.subtitulo?.trim() || null,
      bio: dados.bio?.trim() || null,
      tema,
      redes_sociais: redes,
      criado_por: ctx.sessao.usuarioId,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, demo: false, erro: `O endereço "${slug}" já está em uso. Escolha outro slug.` };
    }
    return falha("criarPaginaBio", error, "Não foi possível criar a página de bio.");
  }

  const paginaId = (criada as { id: string }).id;

  if (dados.incluirLinksIniciais !== false) {
    const linksIniciais = [
      {
        organizacao_id: ctx.sessao.organizacaoId,
        pagina_bio_id: paginaId,
        tipo: "whatsapp",
        titulo: "Agendar pelo WhatsApp",
        subtitulo: "Fale diretamente com nossa equipe",
        url: dados.whatsapp?.trim() || "https://wa.me/",
        icone: "whatsapp",
        destaque: true,
        ativo: true,
        ordem: 0,
      },
      {
        organizacao_id: ctx.sessao.organizacaoId,
        pagina_bio_id: paginaId,
        tipo: "link",
        titulo: "Nosso Instagram",
        subtitulo: "Acompanhe novidades e resultados",
        url: dados.instagram?.trim() || "https://www.instagram.com/",
        icone: "instagram",
        destaque: false,
        ativo: true,
        ordem: 1,
      },
    ];
    await ctx.db.from("links_bio").insert(linksIniciais);
  }

  revalidatePath("/painel/bio");
  return { ok: true, demo: false, id: paginaId };
}

export type PayloadSalvarBio = {
  slug: string;
  publicada: boolean;
  cliente_id: string | null;
  titulo: string;
  subtitulo: string | null;
  bio: string | null;
  avatar_url: string | null;
  capa_url: string | null;
  tema: TemaBio;
  redes_sociais: RedesSociaisBio;
  rastreamento: RastreamentoBio;
  seo: SeoBio;
  links: Omit<LinkBio, "pagina_bio_id" | "cliques">[];
};

export async function salvarPaginaBio(id: string, payload: PayloadSalvarBio): Promise<Resultado> {
  const ctx = await contextoDeAcao("bio", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  if (!(await pertence(ctx.db, "paginas_bio", id, ctx.sessao.organizacaoId))) {
    return { ok: false, demo: false, erro: "Página de bio não encontrada." };
  }

  const slug = normalizarSlugBio(payload.slug);
  if (slug.length < 2) {
    return { ok: false, demo: false, erro: "Informe um slug válido com ao menos 2 caracteres." };
  }

  if (!payload.titulo.trim()) {
    return { ok: false, demo: false, erro: "Informe o nome exibido na página." };
  }

  if (payload.cliente_id && !(await fkDaOrganizacao(ctx.db, "clientes", payload.cliente_id, ctx.sessao.organizacaoId))) {
    return { ok: false, demo: false, erro: "Cliente inválido." };
  }

  const { error: erroBio } = await ctx.db
    .from("paginas_bio")
    .update({
      slug,
      publicada: !!payload.publicada,
      cliente_id: payload.cliente_id || null,
      titulo: payload.titulo.trim(),
      subtitulo: payload.subtitulo?.trim() || null,
      bio: payload.bio?.trim() || null,
      avatar_url: payload.avatar_url?.trim() || null,
      capa_url: payload.capa_url?.trim() || null,
      tema: normalizarTema(payload.tema),
      redes_sociais: payload.redes_sociais ?? {},
      rastreamento: payload.rastreamento ?? {},
      seo: payload.seo ?? {},
    })
    .eq("id", id)
    .eq("organizacao_id", ctx.sessao.organizacaoId);

  if (erroBio) {
    if (erroBio.code === "23505") {
      return { ok: false, demo: false, erro: `O endereço "${slug}" já está em uso por outra página.` };
    }
    return falha("salvarPaginaBio", erroBio, "Não foi possível salvar a página de bio.");
  }

  // Sincroniza os links (atualiza existentes, cria novos, remove os excluídos)
  const { data: existentes } = await ctx.db
    .from("links_bio")
    .select("id")
    .eq("pagina_bio_id", id)
    .eq("organizacao_id", ctx.sessao.organizacaoId);

  const idsExistentes = new Set(((existentes ?? []) as { id: string }[]).map((l) => l.id));
  const idsMantidos = new Set<string>();

  for (let i = 0; i < payload.links.length; i++) {
    const item = payload.links[i];
    const ehExistente = idsExistentes.has(item.id);
    const registro = {
      tipo: item.tipo,
      titulo: item.titulo.trim() || "Link",
      subtitulo: item.subtitulo?.trim() || null,
      url: item.url?.trim() || null,
      icone: item.icone || null,
      imagem_url: item.imagem_url?.trim() || null,
      destaque: !!item.destaque,
      ativo: item.ativo !== false,
      ordem: i,
    };

    if (ehExistente) {
      idsMantidos.add(item.id);
      const { error: errUpd } = await ctx.db
        .from("links_bio")
        .update(registro)
        .eq("id", item.id)
        .eq("organizacao_id", ctx.sessao.organizacaoId);
      if (errUpd) return falha("salvarPaginaBio/updateLink", errUpd, "Erro ao atualizar links.");
    } else {
      const { error: errIns } = await ctx.db.from("links_bio").insert({
        ...registro,
        organizacao_id: ctx.sessao.organizacaoId,
        pagina_bio_id: id,
      });
      if (errIns) return falha("salvarPaginaBio/insertLink", errIns, "Erro ao adicionar novo link.");
    }
  }

  const idsRemover = [...idsExistentes].filter((lid) => !idsMantidos.has(lid));
  if (idsRemover.length > 0) {
    await ctx.db
      .from("links_bio")
      .delete()
      .in("id", idsRemover)
      .eq("organizacao_id", ctx.sessao.organizacaoId);
  }

  revalidatePath("/painel/bio");
  revalidatePath(`/painel/bio/${id}`);
  revalidatePath(`/bio/${slug}`);
  return { ok: true, demo: false };
}

export async function excluirPaginaBio(id: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("bio", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };

  if (!(await pertence(ctx.db, "paginas_bio", id, ctx.sessao.organizacaoId))) {
    return { ok: false, demo: false, erro: "Página de bio não encontrada." };
  }

  const { error } = await ctx.db
    .from("paginas_bio")
    .delete()
    .eq("id", id)
    .eq("organizacao_id", ctx.sessao.organizacaoId);

  if (error) return falha("excluirPaginaBio", error, "Não foi possível excluir a página.");

  revalidatePath("/painel/bio");
  return { ok: true, demo: false };
}

export async function enviarImagemBio(
  formData: FormData,
): Promise<{ ok: true; url: string } | { ok: false; erro: string }> {
  const ctx = await contextoDeAcao("bio", "editar");
  if (ctx.estado === "demo") return { ok: false, erro: "Upload desativado em modo demonstração." };
  if (ctx.estado === "negado") return { ok: false, erro: ctx.erro };

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File)) {
    return { ok: false, erro: "Nenhum arquivo selecionado." };
  }

  const clienteId = formData.get("cliente_id");
  const salvo = await guardarArquivo(arquivo, {
    organizacaoId: ctx.sessao.organizacaoId,
    escopo: "bio",
    publico: true,
    clienteId: typeof clienteId === "string" && clienteId ? clienteId : null,
    usuarioId: ctx.sessao.usuarioId,
    visivelAoCliente: true,
  });

  if (!salvo.ok || !salvo.arquivo.url) {
    return { ok: false, erro: salvo.ok ? "URL pública indisponível." : salvo.erro };
  }

  return { ok: true, url: salvo.arquivo.url };
}
