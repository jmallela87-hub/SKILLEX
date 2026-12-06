-- Recovery codes are managed only by the recovery-codes Edge Function.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.recovery_codes (
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  generation integer not null default 1,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, code_hash)
);
create index recovery_codes_user_active_idx on private.recovery_codes(user_id) where used_at is null;

create table private.recovery_attempts (
  bucket text primary key,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now()
);
revoke all on private.recovery_codes, private.recovery_attempts from public, anon, authenticated;
grant all on private.recovery_codes, private.recovery_attempts to service_role;

-- Creates the initial set once, or atomically replaces all previous codes.
create or replace function public.recovery_replace_codes(p_user_id uuid, p_hashes text[], p_regenerate boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare current_generation integer;
begin
  if cardinality(p_hashes) <> 5 or exists (select 1 from unnest(p_hashes) h where h is null or length(h) <> 64) then
    raise exception 'invalid recovery code set';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  select coalesce(max(generation), 0) into current_generation from private.recovery_codes where user_id = p_user_id;
  if current_generation > 0 and not p_regenerate then return false; end if;
  delete from private.recovery_codes where user_id = p_user_id;
  insert into private.recovery_codes(user_id, code_hash, generation)
  select p_user_id, h, current_generation + 1 from unnest(p_hashes) h;
  return true;
end $$;

-- Rate limit by both normalized-email and network bucket. Five attempts per 15 minutes.
create or replace function public.recovery_consume_code(p_email text, p_email_bucket text, p_code_hash text, p_ip_bucket text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid; now_at timestamptz := clock_timestamp();
begin
  delete from private.recovery_attempts where window_started_at < now_at - interval '1 day';
  insert into private.recovery_attempts(bucket) values ('email:' || p_email_bucket), ('ip:' || p_ip_bucket) on conflict do nothing;
  perform 1 from private.recovery_attempts where bucket in ('email:' || p_email_bucket, 'ip:' || p_ip_bucket) order by bucket for update;
  if exists (select 1 from private.recovery_attempts where bucket in ('email:' || p_email_bucket, 'ip:' || p_ip_bucket)
      and now_at - window_started_at < interval '15 minutes' and attempts >= 5) then
    return null;
  end if;
  update private.recovery_attempts set attempts = case when now_at - window_started_at >= interval '15 minutes' then 1 else attempts + 1 end,
    window_started_at = case when now_at - window_started_at >= interval '15 minutes' then now_at else window_started_at end
    where bucket in ('email:' || p_email_bucket, 'ip:' || p_ip_bucket);
  select u.id into uid from auth.users u where lower(u.email) = lower(btrim(p_email)) limit 1;
  if uid is null then return null; end if;
  update private.recovery_codes set used_at = now_at where user_id = uid and code_hash = p_code_hash and used_at is null returning user_id into uid;
  return uid;
end $$;
revoke all on function public.recovery_replace_codes(uuid, text[], boolean) from public, anon, authenticated;
revoke all on function public.recovery_consume_code(text, text, text, text) from public, anon, authenticated;
grant execute on function public.recovery_replace_codes(uuid, text[], boolean) to service_role;
grant execute on function public.recovery_consume_code(text, text, text, text) to service_role;

