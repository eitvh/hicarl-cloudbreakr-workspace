begin;
create extension if not exists supabase_vault with schema vault;

create schema if not exists cloudbreakr_library;
revoke all on schema cloudbreakr_library from public, anon, authenticated;
create table if not exists cloudbreakr_library.accounts (
  subject text primary key,
  secret_id uuid unique references vault.secrets(id),
  revision uuid
);
alter table cloudbreakr_library.accounts enable row level security;
revoke all on cloudbreakr_library.accounts from public, anon, authenticated;
alter table cloudbreakr_library.accounts add column if not exists next_expiry bigint;
create index if not exists library_expiry on cloudbreakr_library.accounts(next_expiry)
  where next_expiry is not null;

create or replace function cloudbreakr_library.next_expiry(contents jsonb)
returns bigint language sql immutable set search_path = '' as $$
  select min((item->>'expires')::bigint) from jsonb_array_elements(contents->'bin') item
$$;

-- Only the expiry is readable. The job never opens the encrypted items.
create or replace function cloudbreakr_library.purge_expired()
returns void language plpgsql set search_path = '' as $$
declare
  account cloudbreakr_library.accounts%rowtype;
  contents jsonb;
  remaining jsonb;
  cutoff bigint := floor(extract(epoch from now())*1000);
begin
  for account in select * from cloudbreakr_library.accounts
    where next_expiry <= cutoff for update skip locked
  loop
    select decrypted_secret::jsonb into strict contents from vault.decrypted_secrets where id=account.secret_id;
    select coalesce(jsonb_agg(item),'[]'::jsonb) into remaining
      from jsonb_array_elements(contents->'bin') item where (item->>'expires')::bigint > cutoff;
    contents := jsonb_set(contents,'{bin}',remaining);
    perform vault.update_secret(account.secret_id,contents::text);
    update cloudbreakr_library.accounts set next_expiry=cloudbreakr_library.next_expiry(contents),
      revision=gen_random_uuid() where subject=account.subject;
  end loop;
end;
$$;
revoke all on function cloudbreakr_library.purge_expired() from public, anon, authenticated;

-- Include bins saved by the app before this migration was installed.
update cloudbreakr_library.accounts a
  set next_expiry=cloudbreakr_library.next_expiry(s.decrypted_secret::jsonb)
  from vault.decrypted_secrets s where s.id=a.secret_id and a.next_expiry is null
    and s.decrypted_secret::jsonb ? 'bin';

-- Only this function can resolve a Google subject to a Vault ID.
create or replace function public.cloudbreakr_library_sync(
  server_key text, account_email text, google_id text, current_session uuid,
  expected uuid, operation uuid, snapshot jsonb
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  membership jsonb;
  library cloudbreakr_library.accounts%rowtype;
  contents jsonb;
begin
  if current_session is null or nullif(google_id,'') is null or nullif(server_key,'') is null then
    raise insufficient_privilege;
  end if;
  membership := public.cloudbreakr_access(server_key => server_key, account_email => account_email,
    google_id => google_id, current_session => current_session);
  if (membership->>'role' in ('owner','admin','member') and
      case when membership->>'role' = 'owner' then current_session = '00000000-0000-0000-0000-000000000000'
      else membership->>'id' = current_session::text end) is not true then
    raise insufficient_privilege;
  end if;

  insert into cloudbreakr_library.accounts(subject) values(google_id) on conflict do nothing;
  select * into strict library from cloudbreakr_library.accounts where subject = google_id for update;
  if operation is null then
    if library.secret_id is not null then
      select decrypted_secret::jsonb into strict contents from vault.decrypted_secrets where id = library.secret_id;
    end if;
    return jsonb_build_object('revision',library.revision,'data',contents);
  end if;
  -- A retry after a lost response must not overwrite another tab's edits.
  if operation = library.revision then return jsonb_build_object('revision',operation); end if;
  if expected is distinct from library.revision then return '{"conflict":true}'::jsonb; end if;
  if jsonb_typeof(snapshot) is distinct from 'object' then raise invalid_parameter_value; end if;
  if library.secret_id is null then
    library.secret_id := vault.create_secret(snapshot::text);
  else
    perform vault.update_secret(library.secret_id,snapshot::text);
  end if;
  update cloudbreakr_library.accounts set secret_id = library.secret_id, revision = operation,
    next_expiry=cloudbreakr_library.next_expiry(snapshot) where subject = google_id;
  return jsonb_build_object('revision',operation);
end;
$$;
revoke all on function public.cloudbreakr_library_sync(text,text,text,uuid,uuid,uuid,jsonb) from public, authenticated;
grant execute on function public.cloudbreakr_library_sync(text,text,text,uuid,uuid,uuid,jsonb) to anon;
do $$
begin
  if exists(select 1 from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('cloudbreakr-library-expiry','* * * * *','select cloudbreakr_library.purge_expired()');
  else
    raise notice 'pg_cron unavailable. Expired items will be purged on library access.';
  end if;
end;
$$;
notify pgrst, 'reload schema';
commit;
