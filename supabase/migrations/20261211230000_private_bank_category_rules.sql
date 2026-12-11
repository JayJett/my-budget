create table if not exists public.bank_category_rules (
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.households(id) on delete cascade,
  match_key text not null check (match_key ~ '^[tm]:[0-9a-f]{64}$'),
  category text not null check (char_length(category) between 1 and 180),
  primary key(user_id, plan_id, match_key)
);
alter table public.bank_category_rules enable row level security;
revoke all on public.bank_category_rules from public, anon, authenticated;
grant select, insert, update, delete on public.bank_category_rules to authenticated;
drop policy if exists private_rules on public.bank_category_rules;
create policy private_rules on public.bank_category_rules for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
