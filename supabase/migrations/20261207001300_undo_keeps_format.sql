/* Phase 13C.3: Undo and Restore never lower a budget's format (NOT APPLIED to production; needs separate approval).

   The 13C.2 guard (budget_format_guard) checks every save that goes through apply_budget_ops. Undo and
   Restore don't go through it: undo_budget_change and restore_budget_version write the budget
   themselves. So an Undo of the save that raised a budget to format 5 puts "version" back to 4, even
   when later changes still hold format-5 data (a property, a new kind of account), and an app that only
   understands format 4 could then open a budget it can't show correctly.

   This makes both keep the budget's format when the result would otherwise be lower. A format-5
   budget with no format-5 data in it is harmless (it just needs an app from 13C.3 onwards). Everything
   else about Undo and Restore is exactly as before: same permissions, same skipped list, same history.

   Until this is applied, the app itself never offers to undo a change that raised the format
   (js/model/history.js raisesFormat); this closes the same gap for any other caller.
   No data is changed by running this file. Running it again is harmless. */

-- Stop here, changing nothing, if the 13C.2 format check isn't in this database (_keep_format needs it).
do $$ begin perform 'public._budget_format(jsonb)'::regprocedure; end $$;

/** The format to save: the new one, unless that's lower than (or missing compared with) the old one. */
create or replace function public._keep_format(old_s jsonb, new_s jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare o numeric := public._budget_format(old_s); n numeric := public._budget_format(new_s);
begin
  if o is null or jsonb_typeof(new_s) is distinct from 'object' then return new_s; end if;
  if n is null or n < o then return jsonb_set(new_s, '{version}', old_s -> 'version'); end if;
  return new_s;
end $$;
revoke execute on function public._keep_format(jsonb, jsonb) from public, anon, authenticated;

create or replace function public.undo_budget_change(p_household uuid, p_change_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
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
  s := public._keep_format(old_s, s); -- (13C.3) never lower the format

  res := public._save_budget(p_household, old_s, s, 'undo', '', r.id, r.changed_at);
  if res ->> 'change_id' is not null then
    update public.budget_changes set undone_at = now() where id = r.id;
  end if;
  return res || jsonb_build_object('skipped', skipped);
end $$;

create or replace function public.restore_budget_version(p_household uuid, p_change_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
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
  -- step backwards through every later change
  for x in select l.changes from public.budget_changes l where l.household_id = p_household and l.id > r.id order by l.id desc loop
    target := public._invert(target, x);
  end loop;
  target := public._keep_format(s, target); -- (13C.3) never lower the format
  return public._save_budget(p_household, s, target, 'restore', '', r.id, r.changed_at);
end $$;

revoke execute on function public.undo_budget_change(uuid, bigint), public.restore_budget_version(uuid, bigint) from public, anon;
grant execute on function public.undo_budget_change(uuid, bigint), public.restore_budget_version(uuid, bigint) to authenticated;
