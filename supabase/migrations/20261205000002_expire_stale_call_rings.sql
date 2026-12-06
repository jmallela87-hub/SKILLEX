-- Expire unanswered calls before enforcing the one-call-per-participant rule.
-- Keep this aligned with the 30-second ringing timeout in the clients.

begin;

create or replace function public.expire_stale_call_rings(
  p_first uuid,
  p_second uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.video_calls
  set status = 'missed',
      ended_at = now(),
      end_reason = 'timeout'
  where status = 'ringing'
    and accepted_at is null
    and created_at < now() - interval '30 seconds'
    and (
      caller_id in (p_first, p_second)
      or receiver_id in (p_first, p_second)
    );

  update public.voice_calls
  set status = 'missed',
      ended_at = now(),
      end_reason = 'timeout'
  where status = 'ringing'
    and accepted_at is null
    and created_at < now() - interval '30 seconds'
    and (
      caller_id in (p_first, p_second)
      or receiver_id in (p_first, p_second)
    );
end;
$$;

revoke all on function public.expire_stale_call_rings(uuid, uuid)
  from public, anon, authenticated;

create or replace function public.create_video_call(p_conversation uuid)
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

  perform public.expire_stale_call_rings(v_user, v_receiver);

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

  insert into public.video_calls (conversation_id, caller_id, receiver_id)
  values (p_conversation, v_user, v_receiver)
  returning id into v_call;

  return v_call;
end;
$$;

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

  perform public.expire_stale_call_rings(v_user, v_receiver);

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

  insert into public.voice_calls (conversation_id, caller_id, receiver_id)
  values (p_conversation, v_user, v_receiver)
  returning id into v_call;

  return v_call;
end;
$$;

commit;
