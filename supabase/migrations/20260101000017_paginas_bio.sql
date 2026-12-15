-- ════════════════════════════════════════════════════════════════
-- MR GROW · 0017 — Páginas de Bio para clientes
--
-- Cada cliente da agência pode ter uma ou mais páginas de link na
-- bio servidas em `bio.mrgrowagencia.com.br/<slug>` (e em
-- `mrgrowagencia.com.br/bio/<slug>`).
--
-- - `paginas_bio`: perfil, tema visual, redes, rastreamento e SEO.
-- - `links_bio`: botões/cards/divisores exibidos na página.
-- - `eventos_bio`: histórico leve de visualizações e cliques para
--   calcular acessos, cliques por botão e CTR no painel.
-- ════════════════════════════════════════════════════════════════

create table if not exists public.paginas_bio (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  cliente_id uuid references public.clientes(id) on delete set null,

  slug citext not null unique,
  publicada boolean not null default false,

  titulo text not null,
  subtitulo text,
  bio text,
  avatar_url text,
  capa_url text,

  -- Paleta e aparência: preset, cor_destaque, estilo_botao, fonte, mostrar_marca_agencia
  tema jsonb not null default '{"preset":"estetica_nude","cor_destaque":"#b88a68","estilo_botao":"arredondado","mostrar_marca_agencia":true}'::jsonb,

  -- Atalhos sociais no topo/rodapé: instagram, whatsapp, tiktok, youtube, site, email, maps
  redes_sociais jsonb not null default '{}'::jsonb,

  -- Rastreamento próprio do cliente: meta_pixel_id, ga4_id, gtm_id
  rastreamento jsonb not null default '{}'::jsonb,

  -- SEO e Open Graph: titulo, descricao
  seo jsonb not null default '{}'::jsonb,

  visualizacoes_total bigint not null default 0,
  cliques_total bigint not null default 0,

  criado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_paginas_bio_org on public.paginas_bio(organizacao_id);
create index if not exists idx_paginas_bio_cliente on public.paginas_bio(cliente_id);
create index if not exists idx_paginas_bio_slug_pub on public.paginas_bio(slug) where publicada = true;

create table if not exists public.links_bio (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  pagina_bio_id uuid not null references public.paginas_bio(id) on delete cascade,

  tipo text not null default 'link' check (tipo in ('link', 'whatsapp', 'destaque', 'mapa', 'divisor')),
  titulo text not null,
  subtitulo text,
  url text,
  icone text,
  imagem_url text,
  destaque boolean not null default false,
  ativo boolean not null default true,
  ordem int not null default 0,
  cliques bigint not null default 0,

  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_links_bio_pagina on public.links_bio(pagina_bio_id, ordem);

create table if not exists public.eventos_bio (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  pagina_bio_id uuid not null references public.paginas_bio(id) on delete cascade,
  link_bio_id uuid references public.links_bio(id) on delete set null,
  tipo text not null check (tipo in ('visualizacao', 'clique')),
  utm_source text,
  utm_medium text,
  utm_campaign text,
  referrer text,
  criado_em timestamptz not null default now()
);

create index if not exists idx_eventos_bio_pagina_data on public.eventos_bio(pagina_bio_id, criado_em desc);
create index if not exists idx_eventos_bio_link on public.eventos_bio(link_bio_id);

-- ── Triggers de atualizado_em ────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['paginas_bio', 'links_bio'] loop
    execute format(
      'drop trigger if exists trg_%1$s_atualizado on public.%1$s;
       create trigger trg_%1$s_atualizado before update on public.%1$s
       for each row execute function public.tocar_atualizado_em();', t);
  end loop;
end $$;

-- ── Contadores agregados ao inserir evento ───────────────────────
create or replace function public.incrementar_metrica_bio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.tipo = 'visualizacao' then
    update public.paginas_bio
      set visualizacoes_total = visualizacoes_total + 1
      where id = new.pagina_bio_id;
  elsif new.tipo = 'clique' then
    update public.paginas_bio
      set cliques_total = cliques_total + 1
      where id = new.pagina_bio_id;
    if new.link_bio_id is not null then
      update public.links_bio
        set cliques = cliques + 1
        where id = new.link_bio_id;
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_eventos_bio_metrica on public.eventos_bio;
create trigger trg_eventos_bio_metrica
after insert on public.eventos_bio
for each row execute function public.incrementar_metrica_bio();

-- ── RLS ──────────────────────────────────────────────────────────
alter table public.paginas_bio enable row level security;
alter table public.links_bio enable row level security;
alter table public.eventos_bio enable row level security;

-- Leitura pública apenas para páginas publicadas (e seus links ativos)
drop policy if exists paginas_bio_publico on public.paginas_bio;
create policy paginas_bio_publico on public.paginas_bio
  for select using (publicada = true);

drop policy if exists paginas_bio_equipe_ler on public.paginas_bio;
create policy paginas_bio_equipe_ler on public.paginas_bio
  for select to authenticated using (public.e_equipe(organizacao_id));

drop policy if exists paginas_bio_equipe_escrever on public.paginas_bio;
create policy paginas_bio_equipe_escrever on public.paginas_bio
  for all to authenticated
  using (public.e_equipe(organizacao_id))
  with check (public.e_equipe(organizacao_id));

drop policy if exists links_bio_publico on public.links_bio;
create policy links_bio_publico on public.links_bio
  for select using (
    ativo = true
    and exists (
      select 1 from public.paginas_bio p
      where p.id = pagina_bio_id and p.publicada = true
    )
  );

drop policy if exists links_bio_equipe_ler on public.links_bio;
create policy links_bio_equipe_ler on public.links_bio
  for select to authenticated using (public.e_equipe(organizacao_id));

drop policy if exists links_bio_equipe_escrever on public.links_bio;
create policy links_bio_equipe_escrever on public.links_bio
  for all to authenticated
  using (public.e_equipe(organizacao_id))
  with check (public.e_equipe(organizacao_id));

drop policy if exists eventos_bio_equipe_ler on public.eventos_bio;
create policy eventos_bio_equipe_ler on public.eventos_bio
  for select to authenticated using (public.e_equipe(organizacao_id));
