-- ════════════════════════════════════════════════════════════════
-- MR GROW · 0020 — Classificações do plano de contas
--
-- A classificação é o grupo ("Despesas com Pessoal") e a categoria mora
-- dentro dela ("Salários"). O lançamento continua guardando só a
-- categoria: a classificação é sempre lida através dela, para que mover
-- uma categoria de grupo reorganize o histórico inteiro de uma vez.
--
-- Nada é cadastrado nem apagado aqui: quem monta a lista é o financeiro.
-- Aplicar ANTES de publicar o código, que já lê a coluna nova.
-- ════════════════════════════════════════════════════════════════

create table if not exists public.classificacoes_financeiras (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  nome text not null,
  tipo tipo_lancamento not null,
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  unique (organizacao_id, nome, tipo)
);

-- Excluir a classificação solta as categorias, nunca as apaga.
alter table public.categorias_financeiras
  add column if not exists classificacao_id uuid
  references public.classificacoes_financeiras(id) on delete set null;

create index if not exists idx_categorias_classificacao
  on public.categorias_financeiras(classificacao_id);

-- Usado para contar e mover lançamentos ao excluir uma categoria.
create index if not exists idx_lancamentos_categoria
  on public.lancamentos(categoria_id);

-- ── RLS: mesma regra de categorias_financeiras ──────────────────
alter table public.classificacoes_financeiras enable row level security;

drop policy if exists classificacoes_financeiras_ler on public.classificacoes_financeiras;
create policy classificacoes_financeiras_ler on public.classificacoes_financeiras
  for select to authenticated using (public.e_equipe(organizacao_id));

drop policy if exists classificacoes_financeiras_escrever on public.classificacoes_financeiras;
create policy classificacoes_financeiras_escrever on public.classificacoes_financeiras
  for all to authenticated
  using (public.e_equipe(organizacao_id))
  with check (public.e_equipe(organizacao_id));
