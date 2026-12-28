-- ════════════════════════════════════════════════════════════════
-- MR GROW · 0023 — Minhas finanças
--
-- Gastos pessoais, separados do financeiro da agência. Aqui a regra de
-- acesso é outra: não é a organização que decide, é a pessoa. Nem os
-- outros administradores leem estas tabelas pelo sistema.
--
-- Aplicar ANTES de publicar o código, que já lê `lancamentos.pessoal_de`.
-- ════════════════════════════════════════════════════════════════

create table if not exists public.pessoal_perfil (
  usuario_id uuid primary key default auth.uid() references public.perfis(id) on delete cascade,
  -- Quanto a pessoa tem para gastar no mês; nulo = ainda não disse.
  para_gastar numeric(12,2) check (para_gastar > 0),
  criado_em timestamptz not null default now()
);

create table if not exists public.pessoal_categorias (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.perfis(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 40),
  icone text not null default 'outros',
  limite numeric(12,2) check (limite > 0),
  criado_em timestamptz not null default now()
);
create unique index if not exists uq_pessoal_categorias_nome
  on public.pessoal_categorias (usuario_id, lower(nome));

-- Conta fixa ou parcelada. As parcelas não viram linhas: a data de cada
-- uma sai do primeiro vencimento, então não há o que gerar todo mês.
create table if not exists public.pessoal_contas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.perfis(id) on delete cascade,
  descricao text not null check (char_length(btrim(descricao)) between 2 and 120),
  valor numeric(12,2) not null check (valor > 0),
  categoria_id uuid references public.pessoal_categorias(id) on delete set null,
  primeiro_vencimento date not null,
  parcelas int check (parcelas between 1 and 480),   -- nulo = todo mês
  criado_em timestamptz not null default now()
);
create index if not exists idx_pessoal_contas_usuario on public.pessoal_contas (usuario_id);

create table if not exists public.pessoal_gastos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.perfis(id) on delete cascade,
  descricao text not null default '' check (char_length(descricao) <= 120),
  valor numeric(12,2) not null check (valor > 0),
  data date not null,
  categoria_id uuid references public.pessoal_categorias(id) on delete set null,
  conta_id uuid references public.pessoal_contas(id) on delete set null,
  mes_conta date,          -- qual mês da conta este gasto quitou
  lancamento_id uuid references public.lancamentos(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists idx_pessoal_gastos_data on public.pessoal_gastos (usuario_id, data desc);
-- Dois toques em "Paguei" não viram dois pagamentos.
create unique index if not exists uq_pessoal_gastos_conta
  on public.pessoal_gastos (conta_id, mes_conta) where conta_id is not null;
create unique index if not exists uq_pessoal_gastos_lancamento
  on public.pessoal_gastos (usuario_id, lancamento_id) where lancamento_id is not null;

-- ── Ponte com a agência ─────────────────────────────────────────
-- O financeiro marca de quem é a despesa; a pessoa a recebe na área
-- dela e decide. Ninguém escreve na área pessoal de outra pessoa.
alter table public.lancamentos
  add column if not exists pessoal_de uuid references public.perfis(id) on delete set null;
create index if not exists idx_lancamentos_pessoal_de
  on public.lancamentos (pessoal_de) where pessoal_de is not null;

-- ── RLS: cada pessoa só vê e só grava o que é dela ──────────────
alter table public.pessoal_perfil enable row level security;
alter table public.pessoal_categorias enable row level security;
alter table public.pessoal_contas enable row level security;
alter table public.pessoal_gastos enable row level security;

drop policy if exists pessoal_perfil_dono on public.pessoal_perfil;
create policy pessoal_perfil_dono on public.pessoal_perfil
  for all to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

drop policy if exists pessoal_categorias_dono on public.pessoal_categorias;
create policy pessoal_categorias_dono on public.pessoal_categorias
  for all to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

-- A categoria e a conta apontadas também precisam ser da pessoa. As
-- subconsultas passam pela RLS acima: a de outra pessoa nem aparece.
drop policy if exists pessoal_contas_dono on public.pessoal_contas;
create policy pessoal_contas_dono on public.pessoal_contas
  for all to authenticated
  using (usuario_id = auth.uid())
  with check (
    usuario_id = auth.uid()
    and (categoria_id is null
         or exists (select 1 from public.pessoal_categorias c where c.id = categoria_id))
  );

drop policy if exists pessoal_gastos_dono on public.pessoal_gastos;
create policy pessoal_gastos_dono on public.pessoal_gastos
  for all to authenticated
  using (usuario_id = auth.uid())
  with check (
    usuario_id = auth.uid()
    and (categoria_id is null
         or exists (select 1 from public.pessoal_categorias c where c.id = categoria_id))
    and (conta_id is null
         or exists (select 1 from public.pessoal_contas k where k.id = conta_id))
    and (lancamento_id is null
         or exists (select 1 from public.lancamentos l
                     where l.id = lancamento_id and l.pessoal_de = auth.uid()))
  );

-- ── Primeira visita: categorias prontas ─────────────────────────
-- Só quando o perfil acaba de nascer: quem apagou "Lazer" não o vê voltar.
create or replace function public.pessoal_iniciar()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  insert into pessoal_perfil (usuario_id) values (auth.uid()) on conflict do nothing;
  if not found then return; end if;
  insert into pessoal_categorias (nome, icone) values
    ('Mercado', 'mercado'), ('Casa', 'casa'), ('Transporte', 'transporte'),
    ('Comida fora', 'comida'), ('Saúde', 'saude'), ('Lazer', 'lazer')
  on conflict do nothing;
end;
$$;
revoke all on function public.pessoal_iniciar() from public, anon;
grant execute on function public.pessoal_iniciar() to authenticated;
