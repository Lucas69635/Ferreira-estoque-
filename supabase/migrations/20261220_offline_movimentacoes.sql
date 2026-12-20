-- Idempotência das movimentações criadas sem internet.
-- Execute este SQL no projeto Supabase ANTES de publicar o novo aplicativo.
alter table public.movimentacoes
  add column if not exists offline_ref uuid;

create unique index if not exists movimentacoes_offline_ref_uidx
  on public.movimentacoes (offline_ref)
  where offline_ref is not null;