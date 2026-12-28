-- ════════════════════════════════════════════════════════════════
-- MR GROW · 0024 — Senha de "Minhas finanças"
--
-- Mais de uma pessoa usa o mesmo acesso, então o login sozinho não prova
-- quem está na frente da tela. A área pessoal ganha uma senha própria, e
-- quem a cobra é o banco: sem ela, as tabelas `pessoal_*` voltam vazias
-- até para quem está logado na conta.
--
-- Senha certa devolve uma chave de uso, que o servidor manda no cabeçalho
-- `x-pessoal`. Ela morre com 15 minutos sem uso.
--
-- Esqueceu a senha? Pelo SQL Editor do Supabase, trocando o e-mail:
--   delete from public.pessoal_trava where usuario_id =
--     (select id from public.perfis where email = 'EMAIL');
-- Os gastos continuam lá, e a tela pede uma senha nova.
-- ════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.pessoal_trava (
  usuario_id uuid primary key references public.perfis(id) on delete cascade,
  senha_hash text not null,
  tentativas int not null default 0,
  bloqueada_ate timestamptz,
  criado_em timestamptz not null default now()
);

create table if not exists public.pessoal_chaves (
  chave_hash bytea primary key,
  usuario_id uuid not null references public.pessoal_trava(usuario_id) on delete cascade,
  expira_em timestamptz not null
);
create index if not exists idx_pessoal_chaves_usuario on public.pessoal_chaves (usuario_id);

-- RLS ligada e nenhuma política: ninguém lê nem grava direto, só pelas
-- funções abaixo.
alter table public.pessoal_trava enable row level security;
alter table public.pessoal_chaves enable row level security;
revoke all on public.pessoal_trava, public.pessoal_chaves from anon, authenticated;

-- ── Funções internas ────────────────────────────────────────────
create or replace function public.pessoal_chave_atual()
returns bytea
language sql stable
set search_path = public
as $$
  select sha256(convert_to(
    nullif(current_setting('request.headers', true), '')::json ->> 'x-pessoal', 'UTF8'));
$$;

/* É o que a RLS consulta. Sem cabeçalho a chave é nula e nada confere. */
create or replace function public.pessoal_liberado()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from pessoal_chaves
     where chave_hash = pessoal_chave_atual()
       and usuario_id = auth.uid()
       and expira_em > now());
$$;

create or replace function public.pessoal_nova_chave()
returns text
language plpgsql security definer
set search_path = public
as $$
declare v_chave text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  delete from pessoal_chaves where usuario_id = auth.uid() and expira_em <= now();
  insert into pessoal_chaves values
    (sha256(convert_to(v_chave, 'UTF8')), auth.uid(), now() + interval '15 minutes');
  return v_chave;
end;
$$;

-- ── O que a tela chama ──────────────────────────────────────────
/* 'criar', 'trancada' ou 'aberta'. Aberta, renova os 15 minutos. */
create or replace function public.pessoal_estado()
returns text
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from pessoal_trava where usuario_id = auth.uid()) then
    return 'criar';
  end if;
  update pessoal_chaves set expira_em = now() + interval '15 minutes'
   where chave_hash = pessoal_chave_atual() and usuario_id = auth.uid() and expira_em > now();
  return case when found then 'aberta' else 'trancada' end;
end;
$$;

create or replace function public.pessoal_criar_senha(p_senha text)
returns jsonb
language plpgsql security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then return jsonb_build_object('erro', 'sessao'); end if;
  if char_length(p_senha) not between 6 and 60 then return jsonb_build_object('erro', 'tamanho'); end if;
  insert into pessoal_trava (usuario_id, senha_hash)
  values (auth.uid(), crypt(p_senha, gen_salt('bf', 10)))
  on conflict do nothing;
  /* Já tem senha: criar por cima seria o jeito de entrar sem ela. */
  if not found then return jsonb_build_object('erro', 'existe'); end if;
  return jsonb_build_object('chave', pessoal_nova_chave());
end;
$$;

/* Devolve o erro em vez de lançar: exceção desfaria a contagem. */
create or replace function public.pessoal_abrir(p_senha text)
returns jsonb
language plpgsql security definer
set search_path = public, extensions
as $$
declare v pessoal_trava;
begin
  select * into v from pessoal_trava where usuario_id = auth.uid() for update;
  if not found then return jsonb_build_object('erro', 'criar'); end if;
  if v.bloqueada_ate > now() then return jsonb_build_object('erro', 'bloqueada'); end if;

  if v.senha_hash = crypt(p_senha, v.senha_hash) then
    update pessoal_trava set tentativas = 0, bloqueada_ate = null where usuario_id = v.usuario_id;
    return jsonb_build_object('chave', pessoal_nova_chave());
  end if;

  if v.tentativas >= 4 then
    update pessoal_trava set tentativas = 0, bloqueada_ate = now() + interval '15 minutes'
     where usuario_id = v.usuario_id;
    return jsonb_build_object('erro', 'bloqueada');
  end if;
  update pessoal_trava set tentativas = v.tentativas + 1 where usuario_id = v.usuario_id;
  return jsonb_build_object('erro', 'senha', 'restam', 4 - v.tentativas);
end;
$$;

/* Pede a atual mesmo com a área aberta: a tela pode ter ficado sozinha. */
create or replace function public.pessoal_trocar_senha(p_atual text, p_nova text)
returns jsonb
language plpgsql security definer
set search_path = public, extensions
as $$
declare r jsonb;
begin
  if char_length(p_nova) not between 6 and 60 then return jsonb_build_object('erro', 'tamanho'); end if;
  r := pessoal_abrir(p_atual);
  if r ? 'erro' then return r; end if;
  update pessoal_trava set senha_hash = crypt(p_nova, gen_salt('bf', 10)) where usuario_id = auth.uid();
  /* Quem estivesse dentro com a senha antiga sai. */
  delete from pessoal_chaves where usuario_id = auth.uid();
  return jsonb_build_object('chave', pessoal_nova_chave());
end;
$$;

create or replace function public.pessoal_trancar()
returns void
language sql security definer
set search_path = public
as $$ delete from pessoal_chaves where usuario_id = auth.uid(); $$;

revoke all on function
  public.pessoal_chave_atual(), public.pessoal_liberado(), public.pessoal_nova_chave(),
  public.pessoal_estado(), public.pessoal_criar_senha(text), public.pessoal_abrir(text),
  public.pessoal_trocar_senha(text, text), public.pessoal_trancar()
from public, anon, authenticated;
grant execute on function
  public.pessoal_liberado(), public.pessoal_estado(), public.pessoal_criar_senha(text),
  public.pessoal_abrir(text), public.pessoal_trocar_senha(text, text), public.pessoal_trancar()
to authenticated;

-- ── A trava nas tabelas ─────────────────────────────────────────
-- `restrictive` soma às regras de dono da 0023: precisa passar nas duas.
do $$
declare t text;
begin
  foreach t in array array['pessoal_perfil','pessoal_categorias','pessoal_contas','pessoal_gastos'] loop
    execute format('drop policy if exists %1$s_senha on public.%1$s', t);
    execute format(
      'create policy %1$s_senha on public.%1$s as restrictive for all to authenticated
       using ((select public.pessoal_liberado())) with check ((select public.pessoal_liberado()))', t);
  end loop;
end $$;
