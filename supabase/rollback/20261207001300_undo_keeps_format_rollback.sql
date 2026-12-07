/* ROLLBACK for 20261207001300_undo_keeps_format.sql. NOT APPLIED; run only with explicit approval, and only
   if that migration has been applied and needs undoing.

   The two functions below are copied verbatim from production (pg_get_functiondef, read on 7 Dec 2026),
   so after running this file their fingerprints are exactly production's from before the migration:
     undo_budget_change      md5(pg_get_functiondef) = 22ffe11dc3fb9d58010ee783d4bf1f36
     restore_budget_version  md5(pg_get_functiondef) = afc6833b37f98b74c40519c0f3e4cc77
   Permissions are put back as production has them: postgres, authenticated and service_role may run them;
   anon and public may not. Changes no data. Running it twice is harmless.

   _keep_format is left in place on purpose: unused afterwards and harmless; dropping it before both
   functions are replaced would break Undo/Restore. */

begin;
CREATE OR REPLACE FUNCTION public.undo_budget_change(p_household uuid, p_change_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.budget_changes;
  s jsonb; old_s jsonb; c jsonb;
  skipped jsonb := '[]'::jsonb;
  res jsonb;
begin
  if coalesce(public.member_role(p_household), 'viewer') not in ('owner', 'editor') then
    raise exception 'Only owners and editors can undo changes';
  end if;
  select * into r from public.budget_changes where id = p_change_id and household_id = p_household;
  if not found then raise exception 'That change is no longer in the history'; end if;
  if r.undone_at is not null then raise exception 'That change has already been undone'; end if;

  select b.state into s from public.budgets b where b.household_id = p_household for update;
  old_s := s;
  for c in select x.v from jsonb_array_elements(r.changes) with ordinality as x(v, n) order by x.n desc loop
    if public._still_there(s, c) then
      s := public._invert(s, jsonb_build_array(c));
    else
      skipped := skipped || jsonb_build_array(jsonb_build_object('p', c -> 'p', 'by', (
        select l.changed_by from public.budget_changes l
         where l.household_id = p_household and l.id > r.id
           and exists (select 1 from jsonb_array_elements(l.changes) lc where public._paths_overlap(public._path(lc -> 'p'), public._path(c -> 'p')))
         order by l.id desc limit 1)));
    end if;
  end loop;

  res := public._save_budget(p_household, old_s, s, 'undo', '', r.id, r.changed_at);
  if res ->> 'change_id' is not null then
    update public.budget_changes set undone_at = now() where id = r.id;
  end if;
  return res || jsonb_build_object('skipped', skipped);
end $function$
;

CREATE OR REPLACE FUNCTION public.restore_budget_version(p_household uuid, p_change_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.budget_changes;
  s jsonb; target jsonb; x jsonb;
begin
  if coalesce(public.member_role(p_household), 'viewer') not in ('owner', 'editor') then
    raise exception 'Only owners and editors can restore an earlier version';
  end if;
  select * into r from public.budget_changes where id = p_change_id and household_id = p_household;
  if not found then raise exception 'That version is no longer in the history'; end if;

  select b.state into s from public.budgets b where b.household_id = p_household for update;
  target := s;
  for x in select l.changes from public.budget_changes l where l.household_id = p_household and l.id > r.id order by l.id desc loop
    target := public._invert(target, x);
  end loop;
  return public._save_budget(p_household, s, target, 'restore', '', r.id, r.changed_at);
end $function$
;

revoke execute on function public.undo_budget_change(uuid, bigint), public.restore_budget_version(uuid, bigint) from public, anon;
grant execute on function public.undo_budget_change(uuid, bigint), public.restore_budget_version(uuid, bigint) to authenticated; -- (service_role keeps its existing access: create or replace never removes grants)
commit;

-- Optional, only after the commit above succeeded:
-- drop function if exists public._keep_format(jsonb, jsonb);
