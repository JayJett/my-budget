create table public.moni_private (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 scope text not null check(length(scope) between 1 and 80),
 revision integer not null default 1 check(revision>0),
 doc jsonb not null check(jsonb_typeof(doc)='object' and octet_length(doc::text)<2000000),
 primary key(user_id, scope)
);
alter table public.moni_private enable row level security;
revoke all on public.moni_private from public,anon,authenticated;
grant select,insert,update on public.moni_private to authenticated;
create policy own_workspace on public.moni_private for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);