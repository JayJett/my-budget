-- Access via the authenticated bank-hub function only.
create schema if not exists moni_private;
revoke all on schema moni_private from public,anon,authenticated;
create table if not exists moni_private.bank_links (
  member uuid primary key references auth.users(id) on delete cascade,
  secret_id uuid unique,
  akahu_id text unique,
  challenge text,
  expires_at timestamptz
);
alter table moni_private.bank_links enable row level security;
revoke all on moni_private.bank_links from public,anon,authenticated;

create or replace function moni_private.drop_bank_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.secret_id is not null then delete from vault.secrets where id = old.secret_id; end if;
  return old;
end $$;
drop trigger if exists drop_bank_secret on moni_private.bank_links;
create trigger drop_bank_secret after delete on moni_private.bank_links
for each row execute function moni_private.drop_bank_secret();

create or replace function public.moni_bank_link(member_id uuid, task text, payload text default null, provider_id text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare vault_entry_id uuid; result text;
begin
  if task = 'start' then
    insert into moni_private.bank_links(member,challenge,expires_at)
    values(member_id,payload,now()+interval '15 minutes')
    on conflict(member) do update set challenge=excluded.challenge,expires_at=excluded.expires_at
    where moni_private.bank_links.secret_id is null;
    if found then return 'ok'; end if;
  elsif task = 'consume' then
    update moni_private.bank_links set challenge=null,expires_at=null
    where member=member_id and challenge=payload and expires_at>now() and secret_id is null;
    if found then return 'ok'; end if;
  elsif task = 'save' and payload is not null and provider_id is not null then
    perform 1 from moni_private.bank_links where member=member_id and secret_id is null and challenge is null for update;
    if not found then return null; end if;
    select vault.create_secret(payload) into vault_entry_id;
    update moni_private.bank_links set secret_id=vault_entry_id,akahu_id=provider_id where member=member_id;
    return 'ok';
  elsif task = 'read' then
    select secret_id into vault_entry_id from moni_private.bank_links where member=member_id;
    if vault_entry_id is not null then select decrypted_secret into result from vault.decrypted_secrets where id=vault_entry_id; end if;
    return result;
  elsif task = 'clear' then
    delete from moni_private.bank_links where member=member_id;
    return 'ok';
  end if;
  return null;
end $$;
revoke all on function public.moni_bank_link(uuid,text,text,text) from public,anon,authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname='service_role') then
    grant execute on function public.moni_bank_link(uuid,text,text,text) to service_role;
  end if;
end $$;
