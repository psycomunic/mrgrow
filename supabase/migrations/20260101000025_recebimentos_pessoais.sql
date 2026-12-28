-- ════════════════════════════════════════════════════════════════
-- MR GROW · 0025 — O que entra em "Minhas finanças"
--
-- Recebimento é o mesmo registro do gasto, com o sinal trocado: tem valor,
-- data e pode vir de algo que se repete todo mês. Morando nas mesmas
-- tabelas, já nasce atrás das regras de dono (0023) e da senha (0024).
--
-- Aplicar DEPOIS da 0024 e ANTES de publicar o código, que lê `entrada`.
-- ════════════════════════════════════════════════════════════════

alter table public.pessoal_contas
  add column if not exists entrada boolean not null default false;
alter table public.pessoal_gastos
  add column if not exists entrada boolean not null default false;
