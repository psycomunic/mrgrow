import "server-only";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/servidor";
import { modoDemonstracao, registrarFalha } from "@/lib/dados";
import { exigirPermissao } from "@/lib/sessao";
import {
  BIO_RAYLE_MODELO,
  normalizarSlugBio,
  normalizarTema,
  type LinkBio,
  type PaginaBio,
  type RastreamentoBio,
  type RedesSociaisBio,
  type SeoBio,
} from "@/lib/bio-temas";

type LinhaBio = {
  id: string;
  organizacao_id: string;
  cliente_id: string | null;
  slug: string;
  publicada: boolean;
  titulo: string;
  subtitulo: string | null;
  bio: string | null;
  avatar_url: string | null;
  capa_url: string | null;
  tema: unknown;
  redes_sociais: unknown;
  rastreamento: unknown;
  seo: unknown;
  visualizacoes_total: number | string | null;
  cliques_total: number | string | null;
  criado_em: string;
  atualizado_em: string;
  clientes?: { nome: string } | { nome: string }[] | null;
  links_bio?: LinhaLink[] | null;
};

type LinhaLink = {
  id: string;
  pagina_bio_id: string;
  tipo: string;
  titulo: string;
  subtitulo: string | null;
  url: string | null;
  icone: string | null;
  imagem_url: string | null;
  destaque: boolean;
  ativo: boolean;
  ordem: number;
  cliques: number | string | null;
};

function mapearLink(l: LinhaLink): LinkBio {
  const tipo =
    l.tipo === "whatsapp" || l.tipo === "destaque" || l.tipo === "mapa" || l.tipo === "divisor"
      ? l.tipo
      : "link";
  return {
    id: l.id,
    pagina_bio_id: l.pagina_bio_id,
    tipo,
    titulo: l.titulo,
    subtitulo: l.subtitulo,
    url: l.url,
    icone: l.icone,
    imagem_url: l.imagem_url,
    destaque: !!l.destaque,
    ativo: l.ativo !== false,
    ordem: Number(l.ordem ?? 0),
    cliques: Number(l.cliques ?? 0),
  };
}

function mapearPagina(linha: LinhaBio): PaginaBio {
  const cli = Array.isArray(linha.clientes) ? linha.clientes[0] : linha.clientes;
  const links = (linha.links_bio ?? [])
    .map(mapearLink)
    .sort((a, b) => a.ordem - b.ordem);

  return {
    id: linha.id,
    organizacao_id: linha.organizacao_id,
    cliente_id: linha.cliente_id,
    cliente_nome: cli?.nome ?? null,
    slug: linha.slug,
    publicada: !!linha.publicada,
    titulo: linha.titulo,
    subtitulo: linha.subtitulo,
    bio: linha.bio,
    avatar_url: linha.avatar_url,
    capa_url: linha.capa_url,
    tema: normalizarTema(linha.tema),
    redes_sociais: (linha.redes_sociais && typeof linha.redes_sociais === "object"
      ? linha.redes_sociais
      : {}) as RedesSociaisBio,
    rastreamento: (linha.rastreamento && typeof linha.rastreamento === "object"
      ? linha.rastreamento
      : {}) as RastreamentoBio,
    seo: (linha.seo && typeof linha.seo === "object" ? linha.seo : {}) as SeoBio,
    visualizacoes_total: Number(linha.visualizacoes_total ?? 0),
    cliques_total: Number(linha.cliques_total ?? 0),
    criado_em: linha.criado_em,
    atualizado_em: linha.atualizado_em,
    links,
  };
}

const DEMO_BIO: PaginaBio = {
  ...BIO_RAYLE_MODELO,
  id: "demo-rayle",
  organizacao_id: "demo",
  criado_em: new Date().toISOString(),
  atualizado_em: new Date().toISOString(),
};

/** Lista todas as páginas de bio da organização (uso no painel). */
export async function carregarPaginasBio(): Promise<{
  paginas: PaginaBio[];
  clientes: { id: string; nome: string; slug: string; instagram: string | null }[];
  demo: boolean;
  tabelaAusente?: boolean;
}> {
  if (modoDemonstracao()) {
    return {
      paginas: [DEMO_BIO],
      clientes: [{ id: "demo-c1", nome: "Rayle Cunha PMU", slug: "rayle", instagram: "@raylecunhapmu" }],
      demo: true,
    };
  }

  const sessao = await exigirPermissao("bio", "ver");
  const db = await criarClienteServidor();

  const [resBios, resClientes] = await Promise.all([
    db
      .from("paginas_bio")
      .select("*, clientes(nome), links_bio(*)")
      .eq("organizacao_id", sessao.organizacaoId)
      .order("atualizado_em", { ascending: false }),
    db
      .from("clientes")
      .select("id, nome, slug, instagram")
      .eq("organizacao_id", sessao.organizacaoId)
      .order("nome", { ascending: true }),
  ]);

  if (resBios.error) {
    registrarFalha("carregarPaginasBio", resBios.error);
    const msg = resBios.error.message ?? "";
    const tabelaAusente = msg.includes("paginas_bio") && (msg.includes("does not exist") || msg.includes("schema cache"));
    return {
      paginas: [],
      clientes: (resClientes.data ?? []) as { id: string; nome: string; slug: string; instagram: string | null }[],
      demo: false,
      tabelaAusente,
    };
  }

  return {
    paginas: ((resBios.data ?? []) as unknown as LinhaBio[]).map(mapearPagina),
    clientes: (resClientes.data ?? []) as { id: string; nome: string; slug: string; instagram: string | null }[],
    demo: false,
  };
}

/** Carrega uma página de bio específica para o editor do painel. */
export async function carregarPaginaBioPorId(id: string): Promise<{
  pagina: PaginaBio | null;
  clientes: { id: string; nome: string; slug: string; instagram: string | null }[];
  ultimos30Dias: { visualizacoes: number; cliques: number };
  demo: boolean;
}> {
  if (modoDemonstracao()) {
    return {
      pagina: id === "demo-rayle" ? DEMO_BIO : null,
      clientes: [{ id: "demo-c1", nome: "Rayle Cunha PMU", slug: "rayle", instagram: "@raylecunhapmu" }],
      ultimos30Dias: { visualizacoes: 0, cliques: 0 },
      demo: true,
    };
  }

  const sessao = await exigirPermissao("bio", "ver");
  const db = await criarClienteServidor();

  const desde = new Date(Date.now() - 30 * 86400 * 1000).toISOString();

  const [resBio, resClientes, resEventos] = await Promise.all([
    db
      .from("paginas_bio")
      .select("*, clientes(nome), links_bio(*)")
      .eq("id", id)
      .eq("organizacao_id", sessao.organizacaoId)
      .maybeSingle(),
    db
      .from("clientes")
      .select("id, nome, slug, instagram")
      .eq("organizacao_id", sessao.organizacaoId)
      .order("nome", { ascending: true }),
    db
      .from("eventos_bio")
      .select("tipo")
      .eq("pagina_bio_id", id)
      .eq("organizacao_id", sessao.organizacaoId)
      .gte("criado_em", desde),
  ]);

  if (resBio.error) {
    registrarFalha("carregarPaginaBioPorId", resBio.error);
    return { pagina: null, clientes: [], ultimos30Dias: { visualizacoes: 0, cliques: 0 }, demo: false };
  }

  const eventos = (resEventos.data ?? []) as { tipo: string }[];
  const ultimos30Dias = {
    visualizacoes: eventos.filter((e) => e.tipo === "visualizacao").length,
    cliques: eventos.filter((e) => e.tipo === "clique").length,
  };

  return {
    pagina: resBio.data ? mapearPagina(resBio.data as unknown as LinhaBio) : null,
    clientes: (resClientes.data ?? []) as { id: string; nome: string; slug: string; instagram: string | null }[],
    ultimos30Dias,
    demo: false,
  };
}

/** Carrega uma página de bio pública pelo slug (sem exigir login). */
export async function carregarPaginaBioPublica(slugBruto: string): Promise<PaginaBio | null> {
  const slug = normalizarSlugBio(slugBruto);
  if (!slug) return null;

  if (modoDemonstracao()) {
    return slug === "rayle" || slug === "raylecunha" ? DEMO_BIO : null;
  }

  try {
    const admin = criarClienteAdmin();
    const { data, error } = await admin
      .from("paginas_bio")
      .select("*, clientes(nome), links_bio(*)")
      .ilike("slug", slug)
      .eq("publicada", true)
      .maybeSingle();

    if (error) {
      registrarFalha("carregarPaginaBioPublica", error);
      return null;
    }
    if (!data) return null;

    const pagina = mapearPagina(data as unknown as LinhaBio);
    pagina.links = pagina.links.filter((l) => l.ativo);
    return pagina;
  } catch (e) {
    registrarFalha("carregarPaginaBioPublica", e);
    return null;
  }
}
