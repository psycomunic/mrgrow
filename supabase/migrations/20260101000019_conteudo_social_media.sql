-- ════════════════════════════════════════════════════════════════
-- MR GROW · 0019 — Área de Criação de Conteúdo & Social Media
--
-- Cobre todo o ciclo de produção de conteúdo de agência:
-- - `conteudos`: pauta, roteiro, gancho, copy/legenda, canais,
--   pilar editorial, responsáveis (social media, editor, designer),
--   pipeline estilo Trello, data/hora de postagem e aprovação.
-- - `arquivos_conteudo`: capas, artes, vídeos finais e versões.
-- - `comentarios_conteudo`: comentários internos vs. feedback do cliente.
-- - `metas_conteudo_cliente`: cota mensal contratada por cliente.
-- ════════════════════════════════════════════════════════════════

create table if not exists public.conteudos (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  cliente_id uuid references public.clientes(id) on delete set null,

  titulo text not null,
  etapa text not null default 'ideias' check (
    etapa in (
      'ideias',
      'roteiro',
      'captacao',
      'edicao',
      'revisao',
      'aprovacao',
      'ajustes',
      'agendado',
      'publicado'
    )
  ),
  formato text not null default 'reels',
  canais text[] not null default array['instagram_reels']::text[],
  pilar text not null default 'autoridade',
  objetivo text,

  -- Produção (O QUÊ e COMO fazer)
  gancho text,
  roteiro text,
  legenda text,
  hashtags text,
  primeiro_comentario text,
  cta text,
  audio_referencia text,
  link_brutos text,
  referencias jsonb not null default '[]'::jsonb,
  checklist jsonb not null default '[]'::jsonb,

  -- Mídia principal (capa + arte/vídeo final)
  capa_url text,
  midia_url text,
  midia_tipo text, -- imagem | video | carrossel
  laminas jsonb not null default '[]'::jsonb, -- URLs de lâminas de carrossel ou versões

  -- Datas & Prazos (QUANDO)
  data_publicacao timestamptz,
  prazo_entrega date,
  publicado_em timestamptz,
  link_publicado text,

  -- Responsáveis por frente
  social_media_id uuid references public.perfis(id) on delete set null,
  editor_id uuid references public.perfis(id) on delete set null,
  designer_id uuid references public.perfis(id) on delete set null,

  -- Aprovação do cliente (link público sem login em /aprovar/[token])
  status_aprovacao text not null default 'rascunho' check (
    status_aprovacao in ('rascunho', 'aguardando', 'aprovado', 'ajustes')
  ),
  token_aprovacao text not null unique default encode(gen_random_bytes(16), 'hex'),
  aprovado_por_nome text,
  aprovado_em timestamptz,
  feedback_cliente text,

  ordem_kanban int not null default 0,
  criado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_conteudos_org_etapa on public.conteudos(organizacao_id, etapa, ordem_kanban);
create index if not exists idx_conteudos_cliente_pub on public.conteudos(cliente_id, data_publicacao desc);
create index if not exists idx_conteudos_token on public.conteudos(token_aprovacao);

create table if not exists public.comentarios_conteudo (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  conteudo_id uuid not null references public.conteudos(id) on delete cascade,
  autor_id uuid references public.perfis(id) on delete set null,
  autor_nome text not null,
  visivel_ao_cliente boolean not null default false,
  mensagem text not null,
  criado_em timestamptz not null default now()
);

create index if not exists idx_comentarios_conteudo on public.comentarios_conteudo(conteudo_id, criado_em asc);

create table if not exists public.metas_conteudo_cliente (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  reels_mes int not null default 8,
  carrosseis_mes int not null default 4,
  estaticos_mes int not null default 4,
  stories_mes int not null default 20,
  criativos_ads_mes int not null default 4,
  atualizado_em timestamptz not null default now(),
  unique (organizacao_id, cliente_id)
);

-- ── Triggers atualizado_em ───────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['conteudos', 'metas_conteudo_cliente'] loop
    execute format(
      'drop trigger if exists trg_%1$s_atualizado on public.%1$s;
       create trigger trg_%1$s_atualizado before update on public.%1$s
       for each row execute function public.tocar_atualizado_em();', t);
  end loop;
end $$;

-- ── RLS ──────────────────────────────────────────────────────────
alter table public.conteudos enable row level security;
alter table public.comentarios_conteudo enable row level security;
alter table public.metas_conteudo_cliente enable row level security;

drop policy if exists conteudos_equipe_ler on public.conteudos;
create policy conteudos_equipe_ler on public.conteudos
  for select to authenticated using (public.e_equipe(organizacao_id));

drop policy if exists conteudos_equipe_escrever on public.conteudos;
create policy conteudos_equipe_escrever on public.conteudos
  for all to authenticated
  using (public.e_equipe(organizacao_id))
  with check (public.e_equipe(organizacao_id));

drop policy if exists comentarios_conteudo_equipe on public.comentarios_conteudo;
create policy comentarios_conteudo_equipe on public.comentarios_conteudo
  for all to authenticated
  using (public.e_equipe(organizacao_id))
  with check (public.e_equipe(organizacao_id));

drop policy if exists metas_conteudo_equipe on public.metas_conteudo_cliente;
create policy metas_conteudo_equipe on public.metas_conteudo_cliente
  for all to authenticated
  using (public.e_equipe(organizacao_id))
  with check (public.e_equipe(organizacao_id));

-- Permite formatos personalizados criados direto no painel
alter table public.conteudos drop constraint if exists conteudos_formato_check;
