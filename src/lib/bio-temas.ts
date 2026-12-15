/**
 * Tipos, presets visuais e utilitários compartilhados entre o editor
 * do painel e a página pública `bio.mrgrowagencia.com.br/<slug>`.
 *
 * Sem imports de servidor: pode ser usado tanto em Server Components
 * quanto no preview ao vivo do cliente.
 */

export type PresetTemaBio =
  | "estetica_nude"
  | "luxo_escuro"
  | "clean_claro"
  | "mr_grow_dark";

export type EstiloBotaoBio = "arredondado" | "pilula" | "contorno";

export type TemaBio = {
  preset: PresetTemaBio;
  cor_destaque: string;
  estilo_botao: EstiloBotaoBio;
  mostrar_marca_agencia: boolean;
};

export type RedesSociaisBio = {
  instagram?: string;
  whatsapp?: string;
  tiktok?: string;
  youtube?: string;
  site?: string;
  email?: string;
  maps?: string;
};

export type RastreamentoBio = {
  meta_pixel_id?: string;
  ga4_id?: string;
};

export type SeoBio = {
  titulo?: string;
  descricao?: string;
};

export type TipoLinkBio = "link" | "whatsapp" | "destaque" | "mapa" | "divisor";

export type LinkBio = {
  id: string;
  pagina_bio_id: string;
  tipo: TipoLinkBio;
  titulo: string;
  subtitulo: string | null;
  url: string | null;
  icone: string | null;
  imagem_url: string | null;
  destaque: boolean;
  ativo: boolean;
  ordem: number;
  cliques: number;
};

export type PaginaBio = {
  id: string;
  organizacao_id: string;
  cliente_id: string | null;
  cliente_nome: string | null;
  slug: string;
  publicada: boolean;
  titulo: string;
  subtitulo: string | null;
  bio: string | null;
  avatar_url: string | null;
  capa_url: string | null;
  tema: TemaBio;
  redes_sociais: RedesSociaisBio;
  rastreamento: RastreamentoBio;
  seo: SeoBio;
  visualizacoes_total: number;
  cliques_total: number;
  criado_em: string;
  atualizado_em: string;
  links: LinkBio[];
};

export type DefinicaoPreset = {
  id: PresetTemaBio;
  nome: string;
  descricao: string;
  corPadrao: string;
  fundo: string;
  fundoGradiente: string;
  superficie: string;
  borda: string;
  texto: string;
  textoSuave: string;
  botaoTextoDestaque: string;
  escuro: boolean;
};

export const PRESETS_TEMA_BIO: Record<PresetTemaBio, DefinicaoPreset> = {
  estetica_nude: {
    id: "estetica_nude",
    nome: "Estética Nude",
    descricao: "Editorial claro em tons creme, champagne e dourado envelhecido. Ideal para beleza e PMU.",
    corPadrao: "#9c865e",
    fundo: "#f7f4ee",
    fundoGradiente:
      "radial-gradient(ellipse 85% 45% at 50% -5%, rgba(212, 191, 158, 0.32), transparent 68%), radial-gradient(circle at 92% 38%, rgba(212, 191, 158, 0.2), transparent 40%), linear-gradient(180deg, #f8f5ef 0%, #f1ebe0 100%)",
    superficie: "rgba(255, 253, 249, 0.88)",
    borda: "rgba(156, 134, 94, 0.34)",
    texto: "#2a211b",
    textoSuave: "#68584a",
    botaoTextoDestaque: "#ffffff",
    escuro: false,
  },
  luxo_escuro: {
    id: "luxo_escuro",
    nome: "Luxo Escuro",
    descricao: "Fundo grafite profundo com acabamento dourado e contraste alto.",
    corPadrao: "#d4af37",
    fundo: "#0c0b0a",
    fundoGradiente:
      "radial-gradient(ellipse 80% 45% at 50% -10%, rgba(212, 175, 55, 0.22), transparent 65%), linear-gradient(180deg, #0c0b0a 0%, #151311 100%)",
    superficie: "rgba(255, 255, 255, 0.05)",
    borda: "rgba(212, 175, 55, 0.24)",
    texto: "#f8f4ec",
    textoSuave: "#b5aa98",
    botaoTextoDestaque: "#120f0a",
    escuro: true,
  },
  clean_claro: {
    id: "clean_claro",
    nome: "Clean Claro",
    descricao: "Minimalista branco e grafite para clínicas, consultórios e serviços.",
    corPadrao: "#111827",
    fundo: "#f8fafc",
    fundoGradiente: "linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)",
    superficie: "#ffffff",
    borda: "rgba(15, 23, 42, 0.1)",
    texto: "#0f172a",
    textoSuave: "#475569",
    botaoTextoDestaque: "#ffffff",
    escuro: false,
  },
  mr_grow_dark: {
    id: "mr_grow_dark",
    nome: "MR Grow Dark",
    descricao: "Visual noturno de performance com brilho azul/ciano.",
    corPadrao: "#38bdf8",
    fundo: "#05070e",
    fundoGradiente:
      "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(56, 189, 248, 0.22), transparent 65%), linear-gradient(180deg, #05070e 0%, #0b1120 100%)",
    superficie: "rgba(255, 255, 255, 0.05)",
    borda: "rgba(148, 163, 184, 0.18)",
    texto: "#f8fafc",
    textoSuave: "#94a3b8",
    botaoTextoDestaque: "#04121f",
    escuro: true,
  },
};

export const TEMA_PADRAO: TemaBio = {
  preset: "estetica_nude",
  cor_destaque: PRESETS_TEMA_BIO.estetica_nude.corPadrao,
  estilo_botao: "arredondado",
  mostrar_marca_agencia: true,
};

export function normalizarTema(raw: unknown): TemaBio {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<TemaBio>;
  const preset: PresetTemaBio =
    obj.preset && obj.preset in PRESETS_TEMA_BIO ? obj.preset : "estetica_nude";
  const estilo: EstiloBotaoBio =
    obj.estilo_botao === "pilula" || obj.estilo_botao === "contorno"
      ? obj.estilo_botao
      : "arredondado";
  return {
    preset,
    cor_destaque:
      typeof obj.cor_destaque === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.cor_destaque)
        ? obj.cor_destaque
        : PRESETS_TEMA_BIO[preset].corPadrao,
    estilo_botao: estilo,
    mostrar_marca_agencia: obj.mostrar_marca_agencia !== false,
  };
}

export function normalizarSlugBio(entrada: string): string {
  return entrada
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function urlPublicaBio(slug: string): string {
  const base =
    process.env.NEXT_PUBLIC_BIO_BASE_URL?.replace(/\/$/, "") ||
    "https://bio.mrgrowagencia.com.br";
  return `${base}/${slug}`;
}

export function montarLinkWhatsapp(numeroOuUrl: string, mensagem?: string): string {
  const limpo = numeroOuUrl.trim();
  if (/^https?:\/\//i.test(limpo)) return limpo;
  const digitos = limpo.replace(/\D/g, "");
  if (!digitos) return "#";
  const comDdi = digitos.startsWith("55") || digitos.length > 11 ? digitos : `55${digitos}`;
  const texto = mensagem ? `?text=${encodeURIComponent(mensagem)}` : "";
  return `https://wa.me/${comDdi}${texto}`;
}

export const ICONES_BIO = [
  { id: "whatsapp", rotulo: "WhatsApp" },
  { id: "instagram", rotulo: "Instagram" },
  { id: "sparkles", rotulo: "Estética / Destaque" },
  { id: "calendar", rotulo: "Agendamento" },
  { id: "map-pin", rotulo: "Localização" },
  { id: "globe", rotulo: "Site" },
  { id: "camera", rotulo: "Portfólio" },
  { id: "graduation", rotulo: "Curso / Mentoria" },
  { id: "phone", rotulo: "Telefone" },
  { id: "mail", rotulo: "E-mail" },
  { id: "shopping", rotulo: "Loja / Produtos" },
  { id: "link", rotulo: "Link padrão" },
] as const;

export const BIO_RAYLE_MODELO: Omit<PaginaBio, "id" | "organizacao_id" | "criado_em" | "atualizado_em"> = {
  cliente_id: null,
  cliente_nome: "Rayle Cunha PMU",
  slug: "rayle",
  publicada: true,
  titulo: "Rayle Cunha",
  subtitulo: "Micropigmentação • PMU & Beleza Natural",
  bio: "Realçando sua beleza com naturalidade, técnica e precisão. Agende seu horário ou conheça meus procedimentos.",
  avatar_url: null,
  capa_url: null,
  tema: {
    preset: "estetica_nude",
    cor_destaque: "#b47d5a",
    estilo_botao: "arredondado",
    mostrar_marca_agencia: true,
  },
  redes_sociais: {
    instagram: "https://www.instagram.com/raylecunhapmu/",
  },
  rastreamento: {},
  seo: {
    titulo: "Rayle Cunha · Micropigmentação & PMU",
    descricao: "Agende seu procedimento com Rayle Cunha PMU.",
  },
  visualizacoes_total: 0,
  cliques_total: 0,
  links: [
    {
      id: "demo-1",
      pagina_bio_id: "demo-rayle",
      tipo: "whatsapp",
      titulo: "Agendar meu horário pelo WhatsApp",
      subtitulo: "Atendimento personalizado e dúvidas sobre procedimentos",
      url: "https://wa.me/",
      icone: "whatsapp",
      imagem_url: null,
      destaque: true,
      ativo: true,
      ordem: 0,
      cliques: 0,
    },
    {
      id: "demo-2",
      pagina_bio_id: "demo-rayle",
      tipo: "link",
      titulo: "Procedimentos e Valores",
      subtitulo: "Sobrancelhas, lábios e cuidados pós-procedimento",
      url: "https://www.instagram.com/raylecunhapmu/",
      icone: "sparkles",
      imagem_url: null,
      destaque: false,
      ativo: true,
      ordem: 1,
      cliques: 0,
    },
    {
      id: "demo-3",
      pagina_bio_id: "demo-rayle",
      tipo: "link",
      titulo: "Portfólio no Instagram",
      subtitulo: "@raylecunhapmu · Antes e depois reais",
      url: "https://www.instagram.com/raylecunhapmu/",
      icone: "instagram",
      imagem_url: null,
      destaque: false,
      ativo: true,
      ordem: 2,
      cliques: 0,
    },
    {
      id: "demo-4",
      pagina_bio_id: "demo-rayle",
      tipo: "mapa",
      titulo: "Como chegar ao estúdio",
      subtitulo: "Abrir localização no Google Maps",
      url: "https://maps.google.com/",
      icone: "map-pin",
      imagem_url: null,
      destaque: false,
      ativo: true,
      ordem: 3,
      cliques: 0,
    },
  ],
};
