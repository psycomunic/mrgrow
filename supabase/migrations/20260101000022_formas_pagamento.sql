-- ════════════════════════════════════════════════════════════════
-- MR GROW · 0022 — Formas de pagamento da equipe
--
-- PIX, boleto, cartão, transferência e dinheiro continuam fixos no
-- código. Esta tabela guarda as que a equipe cria ("Asaas", "Link de
-- pagamento"), que antes ficavam só no navegador de quem criou.
--
-- O lançamento segue guardando o nome em texto: apagar uma forma da
-- lista não mexe em nada do que já foi lançado.
-- ════════════════════════════════════════════════════════════════

create table if not exists public.formas_pagamento (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  criado_em timestamptz not null default now()
);

create unique index if not exists uq_formas_pagamento_nome
  on public.formas_pagamento (organizacao_id, lower(nome));

-- ── RLS: mesma regra de categorias_financeiras ──────────────────
alter table public.formas_pagamento enable row level security;

drop policy if exists formas_pagamento_ler on public.formas_pagamento;
create policy formas_pagamento_ler on public.formas_pagamento
  for select to authenticated using (public.e_equipe(organizacao_id));

drop policy if exists formas_pagamento_escrever on public.formas_pagamento;
create policy formas_pagamento_escrever on public.formas_pagamento
  for all to authenticated
  using (public.e_equipe(organizacao_id))
  with check (public.e_equipe(organizacao_id));

-- ── Renomear leva os lançamentos junto ──────────────────────────
-- No banco, e não na ação: ou muda tudo, ou não muda nada.
create or replace function public.renomear_forma_nos_lancamentos()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.nome is distinct from old.nome then
    update lancamentos
       set forma_pagamento = new.nome
     where organizacao_id = new.organizacao_id
       and lower(forma_pagamento) = lower(old.nome);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_formas_pagamento_renomear on public.formas_pagamento;
create trigger trg_formas_pagamento_renomear after update on public.formas_pagamento
for each row execute function public.renomear_forma_nos_lancamentos();

-- ── O que já foi usado entra na lista ───────────────────────────
-- Só na primeira vez: rodar de novo não ressuscita o que foi apagado.
insert into public.formas_pagamento (organizacao_id, nome)
select l.organizacao_id, min(btrim(l.forma_pagamento))
  from public.lancamentos l
 where char_length(btrim(l.forma_pagamento)) between 2 and 60
   and lower(btrim(l.forma_pagamento)) not in
       ('pix', 'boleto', 'cartao', 'cartão', 'transferencia', 'transferência', 'dinheiro')
   and not exists (select 1 from public.formas_pagamento f
                    where f.organizacao_id = l.organizacao_id)
 group by l.organizacao_id, lower(btrim(l.forma_pagamento))
on conflict do nothing;
