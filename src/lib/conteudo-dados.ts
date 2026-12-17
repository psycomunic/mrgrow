/**
 * Tipos, colunas do pipeline, formatos, canais, pilares, checklists padrão
 * e templates de roteiro para a área de Criação de Conteúdo & Social Media.
 */

export type EtapaConteudo =
  | "ideias"
  | "roteiro"
  | "captacao"
  | "edicao"
  | "revisao"
  | "aprovacao"
  | "ajustes"
  | "agendado"
  | "publicado";

export type FormatoConteudo = string;

export type StatusAprovacao = "rascunho" | "aguardando" | "aprovado" | "ajustes";

export type ItemChecklist = {
  id: string;
  texto: string;
  feito: boolean;
};

export type ReferenciaConteudo = {
  id: string;
  titulo: string;
  url: string;
};

export type ComentarioConteudo = {
  id: string;
  autor_nome: string;
  visivel_ao_cliente: boolean;
  mensagem: string;
  criado_em: string;
};

export type Conteudo = {
  id: string;
  organizacao_id: string;
  cliente_id: string | null;
  cliente_nome: string | null;
  titulo: string;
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
  publicado_em: string | null;
  link_publicado: string | null;
  social_media_id: string | null;
  social_media_nome: string | null;
  editor_id: string | null;
  editor_nome: string | null;
  designer_id: string | null;
  designer_nome: string | null;
  status_aprovacao: StatusAprovacao;
  token_aprovacao: string;
  aprovado_por_nome: string | null;
  aprovado_em: string | null;
  feedback_cliente: string | null;
  ordem_kanban: number;
  criado_em: string;
  atualizado_em: string;
};

export type MetaConteudoCliente = {
  cliente_id: string;
  reels_mes: number;
  carrosseis_mes: number;
  estaticos_mes: number;
  stories_mes: number;
  criativos_ads_mes: number;
};

export const ETAPAS_CONTEUDO: {
  id: EtapaConteudo;
  rotulo: string;
  cor: string;
  badge: string;
}[] = [
  { id: "ideias", rotulo: "Ideias / Pauta", cor: "#64748b", badge: "bg-slate-500/15 text-slate-600 dark:text-slate-300" },
  { id: "roteiro", rotulo: "Roteiro & Copy", cor: "#6366f1", badge: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300" },
  { id: "captacao", rotulo: "Captação", cor: "#0ea5e9", badge: "bg-sky-500/15 text-sky-600 dark:text-sky-300" },
  { id: "edicao", rotulo: "Edição / Design", cor: "#8b5cf6", badge: "bg-violet-500/15 text-violet-600 dark:text-violet-300" },
  { id: "revisao", rotulo: "Revisão Interna", cor: "#f59e0b", badge: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  { id: "aprovacao", rotulo: "Aprovação Cliente", cor: "#ec4899", badge: "bg-pink-500/15 text-pink-600 dark:text-pink-300" },
  { id: "ajustes", rotulo: "Ajustes", cor: "#ef4444", badge: "bg-red-500/15 text-red-600 dark:text-red-300" },
  { id: "agendado", rotulo: "Agendado", cor: "#14b8a6", badge: "bg-teal-500/15 text-teal-600 dark:text-teal-300" },
  { id: "publicado", rotulo: "Publicado", cor: "#22c55e", badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
];

export const FORMATOS_CONTEUDO: { id: FormatoConteudo; rotulo: string; curto: string }[] = [
  { id: "reels", rotulo: "Reels / Vídeo curto", curto: "Reels" },
  { id: "carrossel", rotulo: "Carrossel", curto: "Carrossel" },
  { id: "estatico", rotulo: "Post Estático", curto: "Estático" },
  { id: "stories", rotulo: "Sequência de Stories", curto: "Stories" },
  { id: "criativo_ads", rotulo: "Criativo Tráfego Pago", curto: "Ads" },
  { id: "tiktok", rotulo: "TikTok", curto: "TikTok" },
  { id: "youtube", rotulo: "YouTube / Shorts", curto: "YouTube" },
];

export const CANAIS_CONTEUDO: { id: string; rotulo: string; curto: string }[] = [
  { id: "instagram_reels", rotulo: "Instagram Reels", curto: "IG Reels" },
  { id: "instagram_feed", rotulo: "Instagram Feed", curto: "IG Feed" },
  { id: "instagram_stories", rotulo: "Instagram Stories", curto: "IG Stories" },
  { id: "tiktok", rotulo: "TikTok", curto: "TikTok" },
  { id: "youtube_shorts", rotulo: "YouTube Shorts", curto: "YT Shorts" },
  { id: "facebook", rotulo: "Facebook", curto: "Facebook" },
  { id: "linkedin", rotulo: "LinkedIn", curto: "LinkedIn" },
  { id: "meta_ads", rotulo: "Meta Ads (Tráfego)", curto: "Meta Ads" },
  { id: "whatsapp_status", rotulo: "WhatsApp Status", curto: "WA Status" },
];

export const PILARES_CONTEUDO = [
  { id: "atracao", rotulo: "Atração / Topo de funil" },
  { id: "autoridade", rotulo: "Autoridade & Educativo" },
  { id: "prova_social", rotulo: "Prova Social / Resultado" },
  { id: "oferta", rotulo: "Oferta & Conversão" },
  { id: "bastidores", rotulo: "Bastidores & Conexão" },
  { id: "trend", rotulo: "Trend / Viral" },
] as const;

export const OBJETIVOS_CONTEUDO = [
  { id: "Agendamentos no WhatsApp", rotulo: "Agendamentos no WhatsApp" },
  { id: "Vendas diretas / Oferta", rotulo: "Vendas diretas / Oferta" },
  { id: "Crescimento de seguidores", rotulo: "Crescimento de seguidores" },
  { id: "Autoridade e salvamentos", rotulo: "Autoridade e salvamentos" },
  { id: "Cliques no link da bio", rotulo: "Cliques no link da bio" },
  { id: "Engajamento e Direct", rotulo: "Engajamento e Direct" },
] as const;

export function checklistPadrao(formato: FormatoConteudo): ItemChecklist[] {
  const itens =
    formato === "reels" || formato === "tiktok" || formato === "youtube"
      ? [
          "Gancho (3s) e roteiro aprovados",
          "Captação / gravação concluída",
          "Corte dinâmico + legendas + trilha",
          "Capa (thumbnail) desenhada",
          "Copy da legenda + CTA + hashtags",
          "Aprovado pelo cliente e agendado",
        ]
      : formato === "carrossel"
        ? [
            "Estrutura dos slides (capa + conteúdo + CTA)",
            "Design das lâminas finalizado",
            "Revisão ortográfica e visual",
            "Legenda + hashtags prontas",
            "Aprovado pelo cliente e agendado",
          ]
        : formato === "criativo_ads"
          ? [
              "Ângulo de oferta e gancho definidos",
              "Variações de criativo (9:16 e 4:5)",
              "Revisão de políticas Meta/Google",
              "Subido no Gerenciador de Anúncios",
            ]
          : [
              "Briefing e copy definidos",
              "Arte / mídia finalizada",
              "Revisão interna concluída",
              "Aprovado pelo cliente e agendado",
            ];

  return itens.map((texto, i) => ({ id: `chk-${i + 1}`, texto, feito: false }));
}

export const TEMPLATES_ROTEIRO: {
  id: string;
  nome: string;
  gancho: string;
  roteiro: string;
  cta: string;
}[] = [
  {
    id: "reels_dor_solucao",
    nome: "Reels · Dor → Solução → CTA",
    gancho: "Você ainda comete esse erro que está travando o seu resultado?",
    roteiro:
      "[00:00–00:03 · GANCHO]\nEnquadramento fechado, olhar direto na câmera + texto grande na tela.\n\n[00:03–00:12 · PROBLEMA]\nMostre a dor real do cliente no dia a dia com B-roll.\n\n[00:12–00:30 · VIRADA / SOLUÇÃO]\nApresente o método / procedimento em 3 passos objetivos.\n\n[00:30–00:40 · PROVA + CTA]\nMostre resultado real e direcione para o link da bio ou Direct.",
    cta: "Comenta 'QUERO' ou clica no link da bio para agendar!",
  },
  {
    id: "carrossel_autoridade",
    nome: "Carrossel · Educativo 7 Slides",
    gancho: "7 sinais de que chegou a hora de profissionalizar isso hoje",
    roteiro:
      "Slide 1 (Capa): Título forte com promessa clara + elemento visual limpo.\nSlide 2: Contexto — por que a maioria erra nisso.\nSlide 3 a 5: 3 pilares práticos (1 ideia por slide, texto curto).\nSlide 6: Resumo / Antes x Depois.\nSlide 7 (CTA): Salve este post e clique no link da bio para falar com a equipe.",
    cta: "Salva esse conteúdo para consultar depois e envia para quem precisa ver!",
  },
  {
    id: "criativo_ads_direto",
    nome: "Criativo Ads · Oferta Direta",
    gancho: "Atenção [público-alvo]: pare de perder tempo tentando fazer sozinho.",
    roteiro:
      "[00:00–00:03] Quebra de padrão visual + chamada direta para o público.\n[00:03–00:15] Benefício principal + diferencial único.\n[00:15–00:25] Prova social / garantia.\n[00:25–00:30] Chamada direta para clicar em 'Saiba mais' e falar no WhatsApp.",
    cta: "Clique em Saiba Mais e fale com nossa equipe agora no WhatsApp.",
  },
  {
    id: "stories_venda",
    nome: "Stories · Sequência de Venda (5 telas)",
    gancho: "Abri 3 horários extras esta semana — olha esse resultado:",
    roteiro:
      "Story 1: Foto/vídeo de bastidor ou resultado + enquete simples.\nStory 2: Quebra de objeção principal (preço, tempo ou dor).\nStory 3: Print de depoimento / antes e depois.\nStory 4: Explicação rápida de como funciona o atendimento.\nStory 5: Link direto pro WhatsApp + urgência real de vagas.",
    cta: "Toque no link acima para garantir seu horário no WhatsApp.",
  },
];

export function urlAprovacaoConteudo(token: string): string {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "https://mrgrowagencia.com.br";
  return `${base}/aprovar/${token}`;
}
