/**
 * Matriz de permissões da plataforma.
 * A RLS no Postgres é a barreira real; isto controla a interface.
 */

export type Papel =
  | "proprietario"
  | "administrador"
  | "gestor"
  | "comercial"
  | "marketing"
  | "web_design"
  | "social_media"
  | "editor_video"
  | "operador"
  | "financeiro"
  | "cliente";

export const ROTULO_PAPEL: Record<Papel, string> = {
  proprietario: "Proprietário",
  administrador: "Administrador",
  gestor: "Gestor",
  comercial: "Comercial",
  marketing: "Marketing",
  web_design: "Web design",
  social_media: "Social media",
  editor_video: "Editor de vídeo",
  operador: "Operador",
  financeiro: "Financeiro",
  cliente: "Cliente",
};

export type Recurso =
  | "visao"
  | "crm"
  | "clientes"
  | "propostas"
  | "financeiro"
  /** Finanças pessoais: o papel abre a tela, mas cada um só vê as suas. */
  | "pessoal"
  | "projetos"
  | "tarefas"
  | "metricas"
  | "integracoes"
  | "automacoes"
  | "relatorios"
  | "bio"
  | "conteudo"
  | "equipe"
  | "configuracoes";

export type Acao = "ver" | "criar" | "editar" | "excluir";

const TUDO: Acao[] = ["ver", "criar", "editar", "excluir"];
const LEITURA: Acao[] = ["ver"];
const EDICAO: Acao[] = ["ver", "criar", "editar"];

export const MATRIZ: Record<Papel, Partial<Record<Recurso, Acao[]>>> = {
  proprietario: {
    visao: TUDO, crm: TUDO, clientes: TUDO, propostas: TUDO, financeiro: TUDO, pessoal: TUDO,
    projetos: TUDO, tarefas: TUDO, metricas: TUDO, integracoes: TUDO,
    automacoes: TUDO, relatorios: TUDO, bio: TUDO, conteudo: TUDO, equipe: TUDO, configuracoes: TUDO,
  },
  administrador: {
    visao: TUDO, crm: TUDO, clientes: TUDO, propostas: TUDO, financeiro: TUDO, pessoal: TUDO,
    projetos: TUDO, tarefas: TUDO, metricas: TUDO, integracoes: TUDO,
    automacoes: TUDO, relatorios: TUDO, bio: TUDO, conteudo: TUDO, equipe: TUDO, configuracoes: EDICAO,
  },
  gestor: {
    visao: LEITURA, crm: TUDO, clientes: EDICAO, propostas: TUDO, financeiro: LEITURA,
    projetos: TUDO, tarefas: TUDO, metricas: LEITURA, integracoes: EDICAO,
    automacoes: EDICAO, relatorios: EDICAO, bio: TUDO, conteudo: TUDO, equipe: LEITURA,
  },
  /* Comercial vive no funil: fecha negócio, monta proposta e cadastra a
     conta que entra. Não toca em mídia nem em dinheiro — vê o próprio
     resultado em Métricas, e só. */
  comercial: {
    visao: LEITURA, crm: TUDO, propostas: TUDO, clientes: EDICAO,
    tarefas: TUDO, projetos: LEITURA, metricas: LEITURA, relatorios: LEITURA, bio: LEITURA, conteudo: LEITURA,
  },
  /* Marketing toca a entrega: campanha, criativo, projeto e relatório.
     Enxerga o funil para saber o que está entrando, mas não mexe nele. */
  marketing: {
    visao: LEITURA, crm: LEITURA, clientes: LEITURA,
    projetos: TUDO, tarefas: TUDO, metricas: LEITURA,
    integracoes: EDICAO, automacoes: EDICAO, relatorios: TUDO, bio: TUDO, conteudo: TUDO,
  },
  /* Os três papéis de produção dividem o mesmo território: entregam o
     que foi vendido. Nenhum abre o funil, o financeiro ou as
     configurações — antes todos caíam em 'operador', que abre o CRM. */

  /* Web design constrói: página, site, landing. Manda no próprio projeto
     porque é ele quem sabe o que falta para a página ir ao ar. */
  web_design: {
    visao: LEITURA, clientes: LEITURA,
    projetos: TUDO, tarefas: TUDO, relatorios: LEITURA, bio: TUDO, conteudo: EDICAO,
  },

  /* Social media precisa ver métrica: é o único jeito de saber qual post
     rendeu e repetir o que funcionou. */
  social_media: {
    visao: LEITURA, clientes: LEITURA,
    projetos: EDICAO, tarefas: TUDO, metricas: LEITURA, relatorios: LEITURA, bio: EDICAO, conteudo: TUDO,
  },

  /* O editor recebe demanda e entrega corte. Não precisa de métrica nem
     de relatório — precisa saber de quem é o vídeo e para quando. */
  editor_video: {
    visao: LEITURA, clientes: LEITURA,
    projetos: EDICAO, tarefas: TUDO, conteudo: EDICAO,
  },

  operador: {
    visao: LEITURA, crm: EDICAO, clientes: LEITURA, propostas: LEITURA,
    projetos: EDICAO, tarefas: TUDO, metricas: LEITURA, relatorios: LEITURA, bio: LEITURA, conteudo: LEITURA,
  },
  financeiro: {
    visao: LEITURA, clientes: LEITURA, propostas: LEITURA, financeiro: TUDO,
    relatorios: LEITURA,
  },
  cliente: {
    metricas: LEITURA, relatorios: LEITURA, tarefas: LEITURA, financeiro: LEITURA, bio: LEITURA, conteudo: LEITURA,
  },
};

export function pode(papel: Papel | null | undefined, recurso: Recurso, acao: Acao = "ver") {
  if (!papel) return false;
  return MATRIZ[papel]?.[recurso]?.includes(acao) ?? false;
}

export const ehEquipe = (papel?: Papel | null) => !!papel && papel !== "cliente";

export const PAPEIS_COM_AREA_PESSOAL = (Object.keys(MATRIZ) as Papel[]).filter((p) => pode(p, "pessoal"));
