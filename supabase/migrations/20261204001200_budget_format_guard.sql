/* Phase 13C.2: budget format check (NOT APPLIED to production; needs separate approval).

   state.version is the budget's FORMAT. This makes the database refuse saves that could damage a
   budget saved in a newer format than the app sending them understands:
   - apps now say which format they write (p_format). Apps from before Phase 13C.2 don't, and count as 4.
   - a save from an app whose format is older than the budget's is refused (hint mb_newer_format),
     so a stale tab, an old installed copy or a queued offline edit can't change it;
   - no save may lower a budget's format, or remove it (hint mb_older_format);
   - no app may write a format higher than the one it says it writes (hint mb_unknown_format).
   Everything else about saving is exactly as before (history, backups, roles, size limits).

   The function gains a third argument with a default, so apps that send two arguments keep working.
   Postgres can't add an argument to a function in place, so the old one is dropped and the new one
   created in the same transaction. No data is changed. Running this file again is harmless.
   Note: running an OLDER migration that defines apply_budget_ops (4B history) again on its own would
   bring back the 2-argument version next to this one; calls would then fail as ambiguous (nothing is
   saved unchecked). Re-run this file afterwards, as running the migrations in order does. */

/** A budget's format: its version number, null when it has none, or NaN when it's unreadable
    (NaN counts as higher than any number, so an unreadable format is treated as too new: fail safe). */
create or replace function public._budget_format(s jsonb) returns numeric
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(s) is distinct from 'object' or s -> 'version' is null or jsonb_typeof(s -> 'version') = 'null' then null
    when jsonb_typeof(s -> 'version') = 'number' and (s ->> 'version') ~ '^[0-9]+$' then (s ->> 'version')::numeric
    when jsonb_typeof(s -> 'version') = 'string' and btrim(s ->> 'version') ~ '^[0-9]+$' then btrim(s ->> 'version')::numeric
    else 'NaN'::numeric
  end $$;
revoke execute on function public._budget_format(jsonb) from public, anon, authenticated;

drop function if exists public.apply_budget_ops(uuid, jsonb);
drop function if exists public.apply_budget_ops(uuid, jsonb, int);

create function public.apply_budget_ops(p_household uuid, p_ops jsonb, p_format int default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s jsonb;
  old_s jsonb;
  o jsonb;
  p text[];
  my_role text;
  kind text := 'edit';
  why text := '';
  app_format int := coalesce(p_format, 4); -- apps from before Phase 13C.2 don't say: they write format 4
  stored numeric;
  saved numeric;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  my_role := public.member_role(p_household);
  if my_role is null then raise exception 'Not a member of this household'; end if;
  if my_role = 'viewer' then raise exception 'You have view-only access to this budget'; end if;
  if jsonb_typeof(p_ops) is distinct from 'array' then raise exception 'Changes must be a list'; end if;
  if p_format is not null and (p_format < 1 or p_format > 1000) then raise exception 'Unknown app format'; end if;
  if jsonb_array_length(p_ops) > 5000 then raise exception 'Too many changes at once'; end if;

  select b.state into s from public.budgets b where b.household_id = p_household for update;
  if not found then raise exception 'This household has no budget yet'; end if;
  if jsonb_typeof(s) is distinct from 'object' then s := '{}'::jsonb; end if;
  old_s := s;

  -- Phase 13C.2: an app may only change a budget saved in a format it understands.
  stored := public._budget_format(s);
  if stored > app_format then
    raise exception using message = 'This budget was saved by a newer version of Moni Money. Update the app to keep editing.',
      hint = 'mb_newer_format';
  end if;

  for o in select value from jsonb_array_elements(p_ops) loop
    if o->>'op' = 'replace' then
      insert into public.budget_backups (household_id, state, reason, taken_by)
      values (p_household, s, coalesce(nullif(o->>'reason', ''), 'Replaced'), auth.uid());
      s := coalesce(o->'value', '{}'::jsonb);
      if jsonb_typeof(s) is distinct from 'object' then raise exception 'A budget must be an object'; end if;
      kind := 'replace'; why := coalesce(nullif(o->>'reason', ''), 'Replaced');
      continue;
    end if;

    if jsonb_typeof(o->'path') is distinct from 'array' or jsonb_array_length(o->'path') = 0 then
      raise exception 'Each change needs a path';
    end if;
    p := public._path(o->'path');

    if o->>'op' = 'set' then
      s := public._json_put(s, p, o->'value');
    elsif o->>'op' = 'del' then
      s := s #- p;
    else
      raise exception 'Unknown change type: %', o->>'op';
    end if;
  end loop;

  -- ...and a save never turns a budget back into an older format (or removes its format).
  saved := public._budget_format(s);
  if coalesce(saved, 0) < coalesce(stored, 0) then
    raise exception using message = 'That save would turn the budget back into an older format, so it wasn''t saved.',
      hint = 'mb_older_format';
  end if;
  if saved > app_format then
    raise exception using message = 'That save uses a budget format this app doesn''t know, so it wasn''t saved.',
      hint = 'mb_unknown_format';
  end if;

  return public._save_budget(p_household, old_s, s, kind, why);
end $$;
revoke execute on function public.apply_budget_ops(uuid, jsonb, int) from public, anon;
grant execute on function public.apply_budget_ops(uuid, jsonb, int) to authenticated;

notify pgrst, 'reload schema';
