/* ROLLBACK for 20261207001300_undo_keeps_format.sql. NOT APPLIED; run only with explicit approval, and only
   if that migration has been applied and needs undoing.

   Puts undo_budget_change and restore_budget_version back exactly as they are in production today
   (the Phase 4B definitions from 20261108000500_history.sql, which match production's pg_get_functiondef).
   Changes no data. Keeps the same permissions. _keep_format is left in place on purpose: it is unused
   afterwards and harmless, and dropping it before both functions are replaced would break Undo/Restore.

   Note: after this rollback, Undo and Restore can once again lower a budget's format. Only roll back
   if the 13C.3 app (which hides that Undo) is what's live, or after reverting Pages to 13C.2 *and*
   accepting that gap. Running this file twice is harmless. */

begin;
/** Undo one change (owners and editors). Anything someone has changed since is left alone and listed
    in "skipped", with who changed it. Returns the same as apply_budget_ops, plus skipped. */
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

  res := public._save_budget(p_household, old_s, s, 'undo', '', r.id, r.changed_at);
  if res ->> 'change_id' is not null then
    update public.budget_changes set undone_at = now() where id = r.id;
  end if;
  return res || jsonb_build_object('skipped', skipped);
end $$;

/** Put the whole budget back to how it was right after an earlier change (owners and editors). */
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
  return public._save_budget(p_household, s, target, 'restore', '', r.id, r.changed_at);
end $$;

revoke execute on function public.undo_budget_change(uuid, bigint), public.restore_budget_version(uuid, bigint) from public, anon;
grant execute on function public.undo_budget_change(uuid, bigint), public.restore_budget_version(uuid, bigint) to authenticated;
commit;

-- Optional, only after the commit above succeeded:
-- drop function if exists public._keep_format(jsonb, jsonb);
