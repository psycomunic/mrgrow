import "server-only";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/servidor";
import { modoDemonstracao, registrarFalha } from "@/lib/dados";
import { exigirPermissao } from "@/lib/sessao";
import {
  checklistPadrao,
  type ComentarioConteudo,
  type Conteudo,
  type EtapaConteudo,
  type FormatoConteudo,
  type ItemChecklist,
  type MetaConteudoCliente,
  type ReferenciaConteudo,
  type StatusAprovacao,
} from "@/lib/conteudo-dados";

type LinhaConteudo = {
  id: string;
  organizacao_id: string;
  cliente_id: string | null;
  titulo: string;
  etapa: string;
  formato: string;
  canais: string[] | null;
  pilar: string | null;
  objetivo: string | null;
  gancho: string | null;
  roteiro: string | null;
  legenda: string | null;
  hashtags: string | null;
  primeiro_comentario: string | null;
  cta: string | null;
  audio_referencia: string | null;
  link_brutos: string | null;
  referencias: unknown;
  checklist: unknown;
  capa_url: string | null;
  midia_url: string | null;
  midia_tipo: string | null;
  laminas: unknown;
  data_publicacao: string | null;
  prazo_entrega: string | null;
  publicado_em: string | null;
  link_publicado: string | null;
  social_media_id: string | null;
  editor_id: string | null;
  designer_id: string | null;
  status_aprovacao: string | null;
  token_aprovacao: string;
  aprovado_por_nome: string | null;
  aprovado_em: string | null;
  feedback_cliente: string | null;
  ordem_kanban: number | null;
  criado_em: string;
  atualizado_em: string;
  clientes?: { nome: string } | { nome: string }[] | null;
  social?: { nome_completo: string | null } | { nome_completo: string | null }[] | null;
  editor?: { nome_completo: string | null } | { nome_completo: string | null }[] | null;
  designer?: { nome_completo: string | null } | { nome_completo: string | null }[] | null;
};

function um<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

function mapearConteudo(l: LinhaConteudo): Conteudo {
  const cli = um(l.clientes);
  const social = um(l.social);
  const editor = um(l.editor);
  const designer = um(l.designer);
  const formato = (l.formato || "reels") as FormatoConteudo;

  return {
    id: l.id,
    organizacao_id: l.organizacao_id,
    cliente_id: l.cliente_id,
    cliente_nome: cli?.nome ?? null,
    titulo: l.titulo,
    etapa: (l.etapa || "ideias") as EtapaConteudo,
    formato,
    canais: Array.isArray(l.canais) ? l.canais : ["instagram_reels"],
    pilar: l.pilar || "autoridade",
    objetivo: l.objetivo,
    gancho: l.gancho,
    roteiro: l.roteiro,
    legenda: l.legenda,
    hashtags: l.hashtags,
    primeiro_comentario: l.primeiro_comentario,
    cta: l.cta,
    audio_referencia: l.audio_referencia,
    link_brutos: l.link_brutos,
    referencias: Array.isArray(l.referencias) ? (l.referencias as ReferenciaConteudo[]) : [],
    checklist: Array.isArray(l.checklist) ? (l.checklist as ItemChecklist[]) : [],
    capa_url: l.capa_url,
    midia_url: l.midia_url,
    midia_tipo: l.midia_tipo,
    laminas: Array.isArray(l.laminas) ? (l.laminas as string[]) : [],
    data_publicacao: l.data_publicacao,
    prazo_entrega: l.prazo_entrega,
    publicado_em: l.publicado_em,
    link_publicado: l.link_publicado,
    social_media_id: l.social_media_id,
    social_media_nome: social?.nome_completo ?? null,
    editor_id: l.editor_id,
    editor_nome: editor?.nome_completo ?? null,
    designer_id: l.designer_id,
    designer_nome: designer?.nome_completo ?? null,
    status_aprovacao: (l.status_aprovacao || "rascunho") as StatusAprovacao,
    token_aprovacao: l.token_aprovacao,
    aprovado_por_nome: l.aprovado_por_nome,
    aprovado_em: l.aprovado_em,
    feedback_cliente: l.feedback_cliente,
    ordem_kanban: Number(l.ordem_kanban ?? 0),
    criado_em: l.criado_em,
    atualizado_em: l.atualizado_em,
  };
}

const DEMO_CONTEUDOS: Conteudo[] = [
  {
    id: "demo-1",
    organizacao_id: "demo",
    cliente_id: "demo-c1",
    cliente_nome: "Elun Estética",
    titulo: "Antes e depois Brow Lamination natural",
    etapa: "aprovacao",
    formato: "reels",
    canais: ["instagram_reels", "tiktok"],
    pilar: "prova_social",
    objetivo: "Agendamentos no WhatsApp",
    gancho: "Sobrancelha alinhada por até 6 semanas sem parecer artificial",
    roteiro: "[00:00-00:03] Close do antes.\n[00:03-00:15] Processo rápido com música suave.\n[00:15-00:25] Resultado final + CTA.",
    legenda: "Naturalidade e elegância em cada fio. Agende seu horário pelo link da bio!",
    hashtags: "#browlamination #estetica #sobrancelhasnaturais",
    primeiro_comentario: null,
    cta: "Clique no link da bio para agendar",
    audio_referencia: null,
    link_brutos: null,
    referencias: [],
    checklist: checklistPadrao("reels"),
    capa_url: null,
    midia_url: null,
    midia_tipo: null,
    laminas: [],
    data_publicacao: new Date().toISOString(),
    prazo_entrega: new Date().toISOString().slice(0, 10),
    publicado_em: null,
    link_publicado: null,
    social_media_id: null,
    social_media_nome: "Equipe Social",
    editor_id: null,
    editor_nome: null,
    designer_id: null,
    designer_nome: null,
    status_aprovacao: "aguardando",
    token_aprovacao: "demo-token",
    aprovado_por_nome: null,
    aprovado_em: null,
    feedback_cliente: null,
    ordem_kanban: 0,
    criado_em: new Date().toISOString(),
    atualizado_em: new Date().toISOString(),
  },
];

export type MembroEquipe = {
  id: string;
  nome: string;
  papel: string;
  avatar_url?: string | null;
};
export type ClienteSimples = {
  id: string;
  nome: string;
  status: string;
  logo_url?: string | null;
};

export async function carregarCentralConteudo(): Promise<{
  conteudos: Conteudo[];
  clientes: ClienteSimples[];
  equipe: MembroEquipe[];
  metas: MetaConteudoCliente[];
  demo: boolean;
  tabelaAusente?: boolean;
}> {
  if (modoDemonstracao()) {
    return {
      conteudos: DEMO_CONTEUDOS,
      clientes: [{ id: "demo-c1", nome: "Elun Estética", status: "ativo" }],
      equipe: [{ id: "demo-u1", nome: "Mateus Rodrigues", papel: "proprietario" }],
      metas: [],
      demo: true,
    };
  }

  const sessao = await exigirPermissao("conteudo", "ver");
  const db = await criarClienteServidor();

  const [resConteudos, resClientes, resEquipe, resMetas] = await Promise.all([
    db
      .from("conteudos")
      .select(
        "*, clientes(nome), social:social_media_id(nome_completo), editor:editor_id(nome_completo), designer:designer_id(nome_completo)",
      )
      .eq("organizacao_id", sessao.organizacaoId)
      .order("ordem_kanban", { ascending: true })
      .order("criado_em", { ascending: false }),
    db
      .from("clientes")
      .select("id, nome, status, logo_url")
      .eq("organizacao_id", sessao.organizacaoId)
      .order("nome", { ascending: true }),
    db
      .from("membros_organizacao")
      .select("usuario_id, papel, perfis(nome_completo, avatar_url)")
      .eq("organizacao_id", sessao.organizacaoId)
      .eq("ativo", true),
    db
      .from("metas_conteudo_cliente")
      .select("cliente_id, reels_mes, carrosseis_mes, estaticos_mes, stories_mes, criativos_ads_mes")
      .eq("organizacao_id", sessao.organizacaoId),
  ]);

  const ORDEM_STATUS: Record<string, number> = {
    ativo: 0,
    onboarding: 1,
    pausado: 2,
    prospecto: 3,
    encerrado: 4,
  };
  const clientes = ((resClientes.data ?? []) as ClienteSimples[]).sort((a, b) => {
    const oa = ORDEM_STATUS[a.status] ?? 5;
    const ob = ORDEM_STATUS[b.status] ?? 5;
    if (oa !== ob) return oa - ob;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });
  const equipe: MembroEquipe[] = ((resEquipe.data ?? []) as unknown as {
    usuario_id: string;
    papel: string;
    perfis:
      | { nome_completo: string | null; avatar_url: string | null }
      | { nome_completo: string | null; avatar_url: string | null }[]
      | null;
  }[]).map((m) => {
    const p = um(m.perfis);
    return {
      id: m.usuario_id,
      nome: p?.nome_completo ?? "Membro",
      papel: m.papel,
      avatar_url: p?.avatar_url ?? null,
    };
  });

  if (resConteudos.error) {
    registrarFalha("carregarCentralConteudo", resConteudos.error);
    const msg = resConteudos.error.message ?? "";
    const tabelaAusente =
      msg.includes("conteudos") &&
      (msg.includes("does not exist") || msg.includes("schema cache"));
    return {
      conteudos: [],
      clientes,
      equipe,
      metas: [],
      demo: false,
      tabelaAusente,
    };
  }

  return {
    conteudos: ((resConteudos.data ?? []) as unknown as LinhaConteudo[]).map(mapearConteudo),
    clientes,
    equipe,
    metas: (resMetas.data ?? []) as MetaConteudoCliente[],
    demo: false,
  };
}

export async function carregarConteudoPorToken(token: string): Promise<{
  conteudo: Conteudo | null;
  comentarios: ComentarioConteudo[];
}> {
  if (!token || token.length < 8) return { conteudo: null, comentarios: [] };

  try {
    const admin = criarClienteAdmin();
    const { data, error } = await admin
      .from("conteudos")
      .select("*, clientes(nome)")
      .eq("token_aprovacao", token)
      .maybeSingle();

    if (error || !data) return { conteudo: null, comentarios: [] };

    const conteudo = mapearConteudo(data as unknown as LinhaConteudo);
    const { data: coms } = await admin
      .from("comentarios_conteudo")
      .select("id, autor_nome, visivel_ao_cliente, mensagem, criado_em")
      .eq("conteudo_id", conteudo.id)
      .eq("visivel_ao_cliente", true)
      .order("criado_em", { ascending: true });

    return {
      conteudo,
      comentarios: (coms ?? []) as ComentarioConteudo[],
    };
  } catch (e) {
    registrarFalha("carregarConteudoPorToken", e);
    return { conteudo: null, comentarios: [] };
  }
}
