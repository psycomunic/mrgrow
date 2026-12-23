-- ════════════════════════════════════════════════════════════════
-- MR GROW · 0021 — Conciliação bancária
--
-- O objetivo é um só: o saldo do sistema bater com o do banco.
--   · cada linha de extrato guarda a sua chave, e reimportar o mesmo
--     arquivo não duplica nada;
--   · uma linha pode dar baixa num lançamento que já existia;
--   · cada importação guarda o saldo que o banco informou.
--
-- Aplicar depois da 0020 e ANTES de publicar o código.
-- ════════════════════════════════════════════════════════════════

-- Saldo no começo deste dia; o que foi pago antes já está dentro dele.
alter table public.contas_bancarias
  add column if not exists saldo_inicial_em date not null default current_date;

create table if not exists public.importacoes_extrato (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  conta_id uuid not null references public.contas_bancarias(id) on delete cascade,
  arquivo text,
  saldo_final numeric(14,2),
  saldo_em date,
  criado_por uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists idx_importacoes_conta
  on public.importacoes_extrato(conta_id, saldo_em desc, criado_em desc);

alter table public.importacoes_extrato enable row level security;
drop policy if exists importacoes_extrato_equipe on public.importacoes_extrato;
create policy importacoes_extrato_equipe on public.importacoes_extrato
  for all to authenticated
  using (public.e_equipe(organizacao_id))
  with check (public.e_equipe(organizacao_id));

alter table public.lancamentos
  add column if not exists id_extrato text,
  add column if not exists conciliado_em timestamptz;

create unique index if not exists idx_lancamentos_extrato_unico
  on public.lancamentos(conta_id, id_extrato) where id_extrato is not null;

-- ── Mudou o dinheiro, desfaz a conciliação ──────────────────────
-- No banco, e não em cada ação: baixa, edição, recebimentos e webhook
-- escrevem nesta tabela por caminhos diferentes.
create or replace function public.revisar_conciliacao()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.conciliado_em is not null
     and new.conciliado_em is not distinct from old.conciliado_em
     and (new.tipo, new.status, new.valor, new.valor_pago, new.pago_em, new.conta_id)
         is distinct from
         (old.tipo, old.status, old.valor, old.valor_pago, old.pago_em, old.conta_id)
  then
    new.conciliado_em := null;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_lancamentos_conciliacao on public.lancamentos;
create trigger trg_lancamentos_conciliacao before update on public.lancamentos
for each row execute function public.revisar_conciliacao();

-- ── Importação: tudo ou nada ────────────────────────────────────
-- SECURITY INVOKER: a RLS de quem chama continua valendo.
create or replace function public.importar_extrato(
  p_org uuid, p_conta uuid, p_arquivo text, p_saldo numeric, p_saldo_em date, p_itens jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  i jsonb;
  v_criados int := 0;
  v_vinculados int := 0;
  v_ignorados int := 0;
  v_pago boolean;
  v_chave text;
begin
  if p_conta is not null and not exists (
    select 1 from contas_bancarias where id = p_conta and organizacao_id = p_org
  ) then
    raise exception 'conta_invalida';
  end if;

  for i in select * from jsonb_array_elements(p_itens) loop
    v_pago := i->>'status' = 'pago';
    -- Chave sem conta não identifica nada: dois bancos podem repeti-la.
    v_chave := case when p_conta is not null then i->>'id_extrato' end;

    if v_chave is not null and exists (
      select 1 from lancamentos where conta_id = p_conta and id_extrato = v_chave
    ) then
      v_ignorados := v_ignorados + 1;
      continue;
    end if;

    if i->>'lancamento_id' is not null then
      update lancamentos set
        status = 'pago',
        pago_em = (i->>'pago_em')::date,
        valor_pago = valor,
        conta_id = coalesce(p_conta, conta_id),
        id_extrato = v_chave,
        categoria_id = coalesce((i->>'categoria_id')::uuid, categoria_id),
        conciliado_em = case when p_conta is not null then now() else conciliado_em end
      where id = (i->>'lancamento_id')::uuid
        and organizacao_id = p_org
        and tipo = (i->>'tipo')::tipo_lancamento
        and valor = (i->>'valor')::numeric
        and status <> 'cancelado'
        and id_extrato is null
        and v_pago;
      if not found then raise exception 'vinculo_invalido'; end if;
      v_vinculados := v_vinculados + 1;
    else
      insert into lancamentos (
        organizacao_id, criado_por, tipo, status, descricao, valor, valor_pago,
        competencia, vencimento, pago_em, categoria_id, cliente_id,
        forma_pagamento, observacoes, conta_id, id_extrato, conciliado_em
      ) values (
        p_org, auth.uid(), (i->>'tipo')::tipo_lancamento, (i->>'status')::status_lancamento,
        i->>'descricao', (i->>'valor')::numeric, (i->>'valor_pago')::numeric,
        (i->>'competencia')::date, (i->>'vencimento')::date, (i->>'pago_em')::date,
        (i->>'categoria_id')::uuid, (i->>'cliente_id')::uuid,
        i->>'forma_pagamento', i->>'observacoes', p_conta, v_chave,
        case when p_conta is not null and v_pago then now() end
      );
      v_criados := v_criados + 1;
    end if;
  end loop;

  if p_conta is not null then
    insert into importacoes_extrato (organizacao_id, conta_id, arquivo, saldo_final, saldo_em, criado_por)
    values (p_org, p_conta, p_arquivo, p_saldo, p_saldo_em, auth.uid());
  end if;

  return jsonb_build_object('criados', v_criados, 'vinculados', v_vinculados, 'ignorados', v_ignorados);
end;
$$;

-- ── Saldos somados no banco ─────────────────────────────────────
-- A tela carrega uma parte dos lançamentos; somar lá daria saldo errado.
create or replace function public.saldos_das_contas(p_org uuid)
returns table (
  id uuid, nome text, instituicao text, saldo_inicial numeric, saldo_inicial_em date,
  saldo_atual numeric, extrato_saldo numeric, extrato_em date, sistema_no_extrato numeric,
  nao_conciliados bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select c.id, c.nome, c.instituicao, c.saldo_inicial, c.saldo_inicial_em,
    c.saldo_inicial + coalesce(sum(m.v), 0),
    e.saldo_final, e.saldo_em,
    case when e.saldo_em is not null
      then c.saldo_inicial + coalesce(sum(m.v) filter (where m.dia <= e.saldo_em), 0) end,
    count(m.v) filter (where m.conciliado_em is null)
  from contas_bancarias c
  left join lateral (
    select x.saldo_final, x.saldo_em from importacoes_extrato x
    where x.conta_id = c.id and x.saldo_final is not null and x.saldo_em is not null
    order by x.saldo_em desc, x.criado_em desc limit 1
  ) e on true
  left join lateral (
    select coalesce(l.pago_em, l.vencimento) as dia, l.conciliado_em,
      coalesce(nullif(l.valor_pago, 0), l.valor) * case l.tipo when 'receita' then 1 else -1 end as v
    from lancamentos l
    where l.conta_id = c.id and l.status = 'pago'
      and coalesce(l.pago_em, l.vencimento) >= c.saldo_inicial_em
  ) m on true
  where c.organizacao_id = p_org and c.ativa
  group by c.id, e.saldo_final, e.saldo_em
  order by c.nome;
$$;

revoke all on function public.importar_extrato(uuid, uuid, text, numeric, date, jsonb) from public, anon;
revoke all on function public.saldos_das_contas(uuid) from public, anon;
grant execute on function public.importar_extrato(uuid, uuid, text, numeric, date, jsonb) to authenticated;
grant execute on function public.saldos_das_contas(uuid) to authenticated;
