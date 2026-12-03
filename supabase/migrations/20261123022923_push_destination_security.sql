-- H1: private destination parsing, ownership and rolling limits for Web Push.
-- Existing rows are preserved, including unsupported legacy destinations.

create schema if not exists push_private;
revoke all on schema push_private from public, anon, authenticated;

-- These expressions are checked against send-reminders/push-policy.js by tests.
create or replace function push_private.endpoint(p_endpoint text)
returns text language plpgsql immutable strict set search_path = pg_catalog as $parse$
declare
  parts text[];
  host text;
  route text;
begin
  if length(p_endpoint) >= 1000 then return null; end if;
  parts := regexp_match(p_endpoint collate "C", $endpoint$^https://([A-Za-z0-9.-]+)(?::443)?(/[A-Za-z0-9._~!$&()*+,;=:@%/?-]+)$$endpoint$);
  if parts is null then return null; end if;
  host := lower(parts[1] collate "C");
  route := replace(replace(replace(parts[2], '%2f', '%2F'), '%2b', '%2B'), '%3d', '%3D');
  if (host || route) collate "C" !~ $provider$^(fcm[.]googleapis[.]com/(wp|fcm/send)/[A-Za-z0-9._~:+-]+|updates[.]push[.]services[.]mozilla[.]com/wpush/v[12]/[A-Za-z0-9._~-]+|[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.]push[.]apple[.]com/[A-Za-z0-9._~/-]+|[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.]notify[.]windows[.]com/([A-Za-z0-9._~/-]*[?]token=([A-Za-z0-9._~-]|%2[Ff]|%2[Bb]|%3[Dd])+))$$provider$
     or split_part(route, '?', 1) ~ '(^|/)[.]{1,2}(/|$)' then
    return null;
  end if;
  return 'https://' || host || route;
end $parse$;

create or replace function push_private.endpoint_key(p_endpoint text)
returns text language sql immutable strict set search_path = pg_catalog as $$
  select replace(push_private.endpoint(p_endpoint), 'https://fcm.googleapis.com/fcm/send/', 'https://fcm.googleapis.com/wp/')
$$;

-- Non-unique so historical aliases can be reviewed without deleting any rows.
create index if not exists push_subscriptions_canonical_idx
  on public.push_subscriptions (push_private.endpoint_key(endpoint));

-- Revocation removes a deliverable registration without freeing its canonical identity
-- for another account. Only a digest is retained, and it cascades on account deletion.
create table if not exists push_private.endpoint_owners (
  endpoint_digest bytea primary key,
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table push_private.endpoint_owners enable row level security;
revoke all on push_private.endpoint_owners from public, anon, authenticated;
insert into push_private.endpoint_owners (endpoint_digest, user_id)
  select sha256(convert_to(ownership.endpoint_key, 'UTF8')), min(ownership.user_id::text)::uuid
  from (
    select push_private.endpoint_key(endpoint) as endpoint_key, user_id from public.push_subscriptions
  ) ownership
  where ownership.endpoint_key is not null
  group by ownership.endpoint_key having count(distinct ownership.user_id) = 1
on conflict do nothing;

alter table public.push_subscriptions
  add column if not exists registration_revision uuid not null default gen_random_uuid();

create or replace function push_private.revise_registration()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  if (new.endpoint, new.p256dh, new.auth, new.label, new.user_id)
     is distinct from (old.endpoint, old.p256dh, old.auth, old.label, old.user_id) then
    new.registration_revision := gen_random_uuid();
  end if;
  return new;
end $$;

drop trigger if exists push_registration_revision on public.push_subscriptions;
create trigger push_registration_revision before update of endpoint, p256dh, auth, label, user_id
  on public.push_subscriptions for each row execute function push_private.revise_registration();

create or replace function push_private.valid_keys(p_point text, p_auth text)
returns boolean language plpgsql immutable strict set search_path = pg_catalog as $$
declare
  point bytea;
  secret bytea;
  x numeric := 0;
  y numeric := 0;
  prime constant numeric := 115792089210356248762697446949407573530086143415290314195533631308867097853951;
  curve_b constant numeric := 41058363725152142129326129780047268409114441015993725554835256314039467401291;
begin
  if length(p_point) <> 87 or p_point collate "C" !~ '^[A-Za-z0-9_-]+$'
     or length(p_auth) <> 22 or p_auth collate "C" !~ '^[A-Za-z0-9_-]+$' then
    return false;
  end if;
  point := decode(translate(p_point, '-_', '+/') || '=', 'base64');
  secret := decode(translate(p_auth, '-_', '+/') || '==', 'base64');
  if length(point) <> 65 or get_byte(point, 0) <> 4 or length(secret) <> 16
     or rtrim(translate(encode(point, 'base64'), E'+/\n', '-_'), '=') <> p_point
     or rtrim(translate(encode(secret, 'base64'), '+/', '-_'), '=') <> p_auth then
    return false;
  end if;
  for i in 1..32 loop
    x := x * 256 + get_byte(point, i);
    y := y * 256 + get_byte(point, i + 32);
  end loop;
  -- RFC 8291 uses an uncompressed P-256 point. Check the affine curve equation.
  return x < prime and y < prime and mod(y*y - x*x*x + 3*x - curve_b, prime) = 0;
end $$;

create table if not exists push_private.rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  registrations timestamptz[] not null default '{}',
  tests timestamptz[] not null default '{}'
);
alter table push_private.rate_limits enable row level security;
revoke all on push_private.rate_limits from public, anon, authenticated;

-- Called only behind the account lock held by each public RPC.
create or replace function push_private.consume(p_user uuid, p_test boolean)
returns void language plpgsql set search_path = pg_catalog as $$
declare
  at_time timestamptz := clock_timestamp();
  recent timestamptz[];
begin
  insert into push_private.rate_limits (user_id) values (p_user) on conflict do nothing;
  select array(select t from unnest(case when p_test then r.tests else r.registrations end) t
               where t > at_time - interval '1 hour')
    into recent from push_private.rate_limits r where r.user_id = p_user;
  if p_test then
    if cardinality(recent) >= 5 or exists (select 1 from unnest(recent) t where t > at_time - interval '1 minute') then
      raise sqlstate 'PT429' using message = 'Test limit reached. Wait a minute, or try again later.';
    end if;
    update push_private.rate_limits set tests = array_append(recent, at_time) where user_id = p_user;
  else
    if cardinality(recent) >= 20 then
      raise sqlstate 'PT429' using message = 'Device registration limit reached. Try again later.';
    end if;
    update push_private.rate_limits set registrations = array_append(recent, at_time) where user_id = p_user;
  end if;
end $$;

revoke all on all functions in schema push_private from public, anon, authenticated;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_label text default '')
returns bigint language plpgsql security definer set search_path = pg_catalog as $$
declare
  actor uuid := auth.uid();
  destination text;
  canonical_key text;
  claim_owner uuid;
  existing public.push_subscriptions;
  saved_id bigint;
begin
  if actor is null then raise sqlstate 'PT401' using message = 'Not signed in'; end if;
  perform pg_advisory_xact_lock(72401, hashtext(actor::text));
  destination := push_private.endpoint(p_endpoint);
  if destination is null then
    raise sqlstate 'PT422' using message = 'This push provider isn’t supported on this device.';
  end if;
  if length(coalesce(p_label, '')) > 60 or not coalesce(push_private.valid_keys(p_p256dh, p_auth), false) then
    raise sqlstate 'PT400' using message = 'This device’s notification details are invalid. Turn notifications off and on again.';
  end if;

  canonical_key := push_private.endpoint_key(destination);
  perform pg_advisory_xact_lock(72402, hashtext(canonical_key));
  select user_id into claim_owner from push_private.endpoint_owners
    where endpoint_digest = sha256(convert_to(canonical_key, 'UTF8'));
  if (claim_owner is not null and claim_owner <> actor) or exists (
    select 1 from public.push_subscriptions
      where push_private.endpoint_key(endpoint) = canonical_key and user_id <> actor
  ) then
    raise sqlstate 'PT409' using message = 'Turn notifications off on this device, then enable them again.';
  end if;
  select * into existing from public.push_subscriptions
    where push_private.endpoint_key(endpoint) = canonical_key and user_id = actor
    order by (push_private.endpoint(endpoint) like 'https://fcm.googleapis.com/wp/%') desc,
             (endpoint = destination) desc, id limit 1 for update;
  if existing.id is not null then
    -- Cached clients can use the old FCM alias without downgrading the wire URL.
    if push_private.endpoint(existing.endpoint) like 'https://fcm.googleapis.com/wp/%'
       and destination like 'https://fcm.googleapis.com/fcm/send/%' then
      destination := existing.endpoint;
    end if;
    if (existing.endpoint, existing.p256dh, existing.auth, existing.label)
       is not distinct from (destination, p_p256dh, p_auth, coalesce(p_label, '')) then
      return existing.id;
    end if;
    perform push_private.consume(actor, false);
    update public.push_subscriptions set endpoint = destination, p256dh = p_p256dh, auth = p_auth, label = coalesce(p_label, '')
      where id = existing.id and user_id = actor returning id into saved_id;
    return saved_id;
  end if;
  if (select count(*) from public.push_subscriptions where user_id = actor) >= 10 then
    raise sqlstate 'PT422' using message = 'You have 10 registered devices. Remove one before adding another.';
  end if;
  perform push_private.consume(actor, false);
  insert into push_private.endpoint_owners (endpoint_digest, user_id)
    values (sha256(convert_to(canonical_key, 'UTF8')), actor) on conflict do nothing;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, label)
  values (actor, destination, p_p256dh, p_auth, coalesce(p_label, ''))
  on conflict (endpoint) do nothing returning id into saved_id;
  if saved_id is null then
    raise sqlstate 'PT409' using message = 'Turn notifications off on this device, then enable them again.';
  end if;
  return saved_id;
end $$;

create or replace function public.forget_push_subscription(p_endpoint text) returns void
language plpgsql security definer set search_path = pg_catalog as $$
declare
  actor uuid := auth.uid();
  canonical_key text := push_private.endpoint_key(p_endpoint);
begin
  if actor is null then raise sqlstate 'PT401' using message = 'Not signed in'; end if;
  perform pg_advisory_xact_lock(72401, hashtext(actor::text));
  if canonical_key is not null then
    perform pg_advisory_xact_lock(72402, hashtext(canonical_key));
  end if;
  delete from public.push_subscriptions where user_id = actor
    and (endpoint = p_endpoint or push_private.endpoint_key(endpoint) = canonical_key);
end $$;

create or replace function public.push_test_targets() returns setof public.push_subscriptions
language plpgsql security definer set search_path = pg_catalog as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then raise sqlstate 'PT401' using message = 'Not signed in'; end if;
  perform pg_advisory_xact_lock(72401, hashtext(actor::text));
  if exists (select 1 from public.push_subscriptions where user_id = actor and last_test_at > clock_timestamp() - interval '1 minute') then
    raise sqlstate 'PT429' using message = 'Test limit reached. Wait a minute, or try again later.';
  end if;
  perform push_private.consume(actor, true);
  return query update public.push_subscriptions set last_test_at = clock_timestamp() where user_id = actor returning *;
end $$;

revoke execute on function public.save_push_subscription(text, text, text, text), public.forget_push_subscription(text),
  public.push_test_targets() from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text), public.forget_push_subscription(text),
  public.push_test_targets() to authenticated;

-- Preserve the existing runner boundary and inbox generation. Include the delivery revision.
create or replace function public.reminder_run_save(p_token uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare it jsonb; n int := 0; fresh int; rid bigint; new_ids bigint[] := '{}';
begin
  perform public._reminder_run(p_token);
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Reminders must be a list'; end if;
  if jsonb_array_length(p_items) > 10000 then raise exception 'Too many reminders at once'; end if;
  for it in select value from jsonb_array_elements(p_items) loop
    if not exists (select 1 from public.reminder_prefs rp join public.household_members m using (household_id, user_id)
                    where rp.user_id = (it->>'user_id')::uuid and rp.household_id = (it->>'household_id')::uuid) then continue; end if;
    insert into public.reminder_log (user_id, household_id, key)
    values ((it->>'user_id')::uuid, (it->>'household_id')::uuid, left(it->>'key', 200))
    on conflict do nothing;
    get diagnostics fresh = row_count;
    if fresh > 0 then
      insert into public.reminders (user_id, household_id, kind, key, title, body, tab)
      values ((it->>'user_id')::uuid, (it->>'household_id')::uuid, left(coalesce(it->>'kind', ''), 40), left(it->>'key', 200),
              left(coalesce(it->>'title', ''), 200), left(coalesce(it->>'body', ''), 1000), left(it->>'tab', 20))
      returning id into rid;
      new_ids := new_ids || rid; n := n + 1;
    end if;
  end loop;
  return jsonb_build_object(
    'created', n,
    'pushes', coalesce((select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'title', r.title, 'body', r.body, 'tab', r.tab) order by r.id)
                          from public.reminders r where r.id = any(new_ids)), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'user_id', s.user_id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'registration_revision', s.registration_revision))
                           from public.push_subscriptions s
                          where s.user_id in (select r.user_id from public.reminders r where r.id = any(new_ids))), '[]'::jsonb));
end $$;

-- Keep the old argument names for in-flight callers. ID-only expiry is retired.
drop function if exists public.reminder_run_finish(uuid, bigint[], bigint[]);
create or replace function public.reminder_run_finish(
  p_token uuid, p_gone bigint[] default '{}', p_sent bigint[] default '{}', p_expired jsonb default '[]'
) returns void
language plpgsql security definer set search_path = pg_catalog as $$
declare r public.reminder_runs;
begin
  r := public._reminder_run(p_token);
  delete from public.push_subscriptions s
    using jsonb_to_recordset(coalesce(p_expired, '[]')) as expired(id bigint, revision uuid)
    where s.id = expired.id and s.registration_revision = expired.revision;
  update public.push_subscriptions set last_sent_at = now() where id = any(coalesce(p_sent, '{}'));
  update public.reminder_runs set finished_at = now(),
    created = (select count(*) from public.reminders where created_at >= r.started_at) where id = r.id;
end $$;

revoke execute on function public.reminder_run_finish(uuid, bigint[], bigint[], jsonb) from public, authenticated;
grant execute on function public.reminder_run_finish(uuid, bigint[], bigint[], jsonb) to anon;
do $grant$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.reminder_run_finish(uuid, bigint[], bigint[], jsonb) to service_role;
  end if;
end $grant$;
notify pgrst, 'reload schema';
