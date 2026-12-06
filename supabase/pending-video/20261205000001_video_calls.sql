-- SKILLEX: Secure one-to-one video calling foundation
-- Local migration only. Do not apply until explicitly approved.

create table public.video_calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'ringing'
    check (status in (
      'ringing','accepted','rejected','missed',
      'cancelled','ended','failed'
    )),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  end_reason text,
  check (caller_id <> receiver_id),
  check (duration_seconds is null or duration_seconds >= 0)
);

create index video_calls_caller_created_idx
  on public.video_calls(caller_id, created_at desc);

create index video_calls_receiver_created_idx
  on public.video_calls(receiver_id, created_at desc);

create index video_calls_conversation_idx
  on public.video_calls(conversation_id);

create index video_calls_active_idx
  on public.video_calls(status)
  where status in ('ringing','accepted');

alter table public.video_calls enable row level security;

revoke all on public.video_calls from anon, authenticated;
grant select on public.video_calls to authenticated;

create policy video_calls_participant_read
on public.video_calls
for select to authenticated
using (auth.uid() in (caller_id, receiver_id));

create or replace function public.can_start_video_call(
  p_conversation uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    auth.uid() is not null
    and exists (
      select 1
      from public.conversations c
      join public.skill_requests r on r.id = c.skill_request_id
      where c.id = p_conversation
        and c.kind in ('exchange', 'direct')
        and r.status = 'accepted'
        and (
          (r.sender_id = auth.uid() and r.receiver_id in (
            select m.user_id from public.conversation_members m
            where m.conversation_id = c.id and m.user_id <> auth.uid()
          ))
          or
          (r.receiver_id = auth.uid() and r.sender_id in (
            select m.user_id from public.conversation_members m
            where m.conversation_id = c.id and m.user_id <> auth.uid()
          ))
        )
    )
    and (
      select count(*)
      from public.conversation_members m
      where m.conversation_id = p_conversation
    ) = 2
    and exists (
      select 1
      from public.conversation_members m
      where m.conversation_id = p_conversation
        and m.user_id = auth.uid()
    )
    and not exists (
      select 1
      from public.conversation_members m
      where m.conversation_id = p_conversation
        and m.user_id <> auth.uid()
        and public.is_blocked_between(auth.uid(), m.user_id)
    );
$$;

create or replace function public.create_video_call(
  p_conversation uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_receiver uuid;
  v_call uuid;
  v_first uuid;
  v_second uuid;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  if not public.can_start_video_call(p_conversation) then
    raise exception 'Video calls are not permitted for this conversation';
  end if;

  select user_id into v_receiver
  from public.conversation_members
  where conversation_id = p_conversation
    and user_id <> v_user;

  if v_receiver is null then
    raise exception 'Conversation participant not found';
  end if;

  v_first := least(v_user, v_receiver);
  v_second := greatest(v_user, v_receiver);

  perform pg_advisory_xact_lock(hashtextextended(v_first::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(v_second::text, 0));

  if exists (
    select 1 from public.voice_calls
    where status in ('ringing','accepted')
      and (
        caller_id in (v_user, v_receiver)
        or receiver_id in (v_user, v_receiver)
      )
  ) or exists (
    select 1 from public.video_calls
    where status in ('ringing','accepted')
      and (
        caller_id in (v_user, v_receiver)
        or receiver_id in (v_user, v_receiver)
      )
  ) then
    raise exception 'One participant is already in a call';
  end if;

  insert into public.video_calls (
    conversation_id, caller_id, receiver_id
  )
  values (p_conversation, v_user, v_receiver)
  returning id into v_call;

  return v_call;
end;
$$;

create or replace function public.respond_video_call(
  p_call uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.video_calls%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_call
  from public.video_calls
  where id = p_call
  for update;

  if not found then
    raise exception 'Call not found';
  end if;

  if auth.uid() <> v_call.receiver_id then
    raise exception 'Only the receiver can respond';
  end if;

  if v_call.status <> 'ringing' then
    raise exception 'Call is no longer ringing';
  end if;

  if not public.can_start_video_call(v_call.conversation_id) then
    update public.video_calls
      set status = 'failed',
          ended_at = now(),
          end_reason = 'authorization_revoked'
      where id = p_call;
    return;
  end if;

  if p_accept then
    update public.video_calls
      set status = 'accepted',
          accepted_at = now()
      where id = p_call;
  else
    update public.video_calls
      set status = 'rejected',
          ended_at = now(),
          end_reason = 'rejected'
      where id = p_call;
  end if;
end;
$$;

create or replace function public.end_video_call(
  p_call uuid,
  p_reason text default 'ended'
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.video_calls%rowtype;
  v_duration integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_call
  from public.video_calls
  where id = p_call
  for update;

  if not found then
    raise exception 'Call not found';
  end if;

  if auth.uid() not in (v_call.caller_id, v_call.receiver_id) then
    raise exception 'Not a call participant';
  end if;

  if v_call.status not in ('ringing','accepted') then
    raise exception 'Call has already finished';
  end if;

  if v_call.status = 'accepted' then
    v_duration := greatest(
      0,
      floor(extract(epoch from (now() - v_call.accepted_at)))::integer
    );
  end if;

  update public.video_calls
  set status = case
        when v_call.status = 'ringing' and p_reason = 'timeout'
          then 'missed'
        when v_call.status = 'ringing' and auth.uid() = v_call.caller_id
          then 'cancelled'
        else 'ended'
      end,
      ended_at = now(),
      duration_seconds = v_duration,
      end_reason = case
        when p_reason in ('ended','network_error','connection_lost',
                          'timeout','cancelled')
          then p_reason
        else 'ended'
      end
  where id = p_call;
end;
$$;

create or replace function public.get_my_video_calls()
returns setof public.video_calls
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select *
  from public.video_calls
  where auth.uid() in (caller_id, receiver_id)
  order by created_at desc
  limit 100;
$$;

create or replace function public.can_access_video_call_topic()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when auth.uid() is null
      or realtime.topic() !~ '^video-call:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then false
    else exists (
      select 1
      from public.video_calls v
      where v.id = split_part(realtime.topic(), ':', 2)::uuid
        and auth.uid() in (v.caller_id, v.receiver_id)
        and v.status in ('ringing','accepted')
    )
  end;
$$;

revoke all on function public.can_start_video_call(uuid) from public, anon;
revoke all on function public.create_video_call(uuid) from public, anon;
revoke all on function public.respond_video_call(uuid, boolean) from public, anon;
revoke all on function public.end_video_call(uuid, text) from public, anon;
revoke all on function public.get_my_video_calls() from public, anon;
revoke all on function public.can_access_video_call_topic() from public, anon;

grant execute on function public.create_video_call(uuid) to authenticated;
grant execute on function public.respond_video_call(uuid, boolean) to authenticated;
grant execute on function public.end_video_call(uuid, text) to authenticated;
grant execute on function public.get_my_video_calls() to authenticated;
grant execute on function public.can_access_video_call_topic() to authenticated;

drop policy if exists video_call_signaling_read on realtime.messages;
drop policy if exists video_call_signaling_write on realtime.messages;

create policy video_call_signaling_read
on realtime.messages
for select to authenticated
using (
  public.can_access_video_call_topic()
  and realtime.messages.extension = 'broadcast'
);

create policy video_call_signaling_write
on realtime.messages
for insert to authenticated
with check (
  public.can_access_video_call_topic()
  and realtime.messages.extension = 'broadcast'
);

comment on table public.video_calls is
  'Private one-to-one WebRTC video call records for accepted SKILLEX connections.';

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'video_calls'
  ) then
    alter publication supabase_realtime add table public.video_calls;
  end if;
end
$$;

-- Keep voice and video calls mutually exclusive.
-- Uses the same participant advisory locks as create_video_call.
create or replace function public.create_voice_call(p_conversation uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_receiver uuid;
  v_call uuid;
  v_first uuid;
  v_second uuid;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  if not public.can_start_voice_call(p_conversation) then
    raise exception 'Voice calls are not permitted for this conversation';
  end if;

  select user_id into v_receiver
  from public.conversation_members
  where conversation_id = p_conversation
    and user_id <> v_user;

  if v_receiver is null then
    raise exception 'Conversation participant not found';
  end if;

  v_first := least(v_user, v_receiver);
  v_second := greatest(v_user, v_receiver);

  perform pg_advisory_xact_lock(hashtextextended(v_first::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(v_second::text, 0));

  if exists (
    select 1 from public.voice_calls
    where status in ('ringing','accepted')
      and (caller_id in (v_user, v_receiver)
        or receiver_id in (v_user, v_receiver))
  ) or exists (
    select 1 from public.video_calls
    where status in ('ringing','accepted')
      and (caller_id in (v_user, v_receiver)
        or receiver_id in (v_user, v_receiver))
  ) then
    raise exception 'One participant is already in a call';
  end if;

  insert into public.voice_calls (conversation_id, caller_id, receiver_id)
  values (p_conversation, v_user, v_receiver)
  returning id into v_call;

  return v_call;
end;
$$;
