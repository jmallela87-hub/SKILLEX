-- SKILLEX MVP — 0002 functions & triggers
-- SECURITY DEFINER is used only where a multi-table write must be atomic and
-- authorised in one place (requests, conversations, projects), or where other
-- users' data must be returned with privacy masking applied (search/profile cards).
-- Every definer function pins search_path and checks auth.uid() itself.

-- ---------------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger skill_needs_updated_at before update on public.skill_needs
  for each row execute function public.set_updated_at();
create trigger skill_offers_updated_at before update on public.skill_offers
  for each row execute function public.set_updated_at();
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
create trigger communities_updated_at before update on public.communities
  for each row execute function public.set_updated_at();

create or replace function public.slugify(p text) returns text
language sql immutable as $$
  select trim(both '-' from regexp_replace(
    replace(replace(lower(coalesce(p, '')), '+', 'plus'), '#', 'sharp'), '[^a-z0-9]+', '-', 'g'))
$$;

-- ---------------------------------------------------------------------------
-- New user → profile row (runs inside Supabase Auth signup transaction)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_username text := lower(coalesce(new.raw_user_meta_data->>'username', ''));
  v_name     text := left(btrim(coalesce(new.raw_user_meta_data->>'full_name', '')), 80);
begin
  if v_username !~ '^[a-z0-9_]{3,24}$'
     or exists (select 1 from public.profiles where username = v_username) then
    v_username := 'user_' || left(replace(new.id::text, '-', ''), 10);
  end if;
  insert into public.profiles (id, username, full_name) values (new.id, v_username, v_name);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_username_available(p_username text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select lower(p_username) ~ '^[a-z0-9_]{3,24}$'
     and not exists (select 1 from public.profiles where username = lower(p_username)
                     and id is distinct from auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Authorisation helpers (definer to avoid RLS recursion)
-- ---------------------------------------------------------------------------
create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.blocked_users
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

create or replace function public.is_conversation_member(p_conversation uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.conversation_members
                 where conversation_id = p_conversation and user_id = auth.uid())
$$;

create or replace function public.shares_conversation(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.conversation_members m1
    join public.conversation_members m2 on m2.conversation_id = m1.conversation_id
    join public.conversations c on c.id = m1.conversation_id and c.kind <> 'project'
    where m1.user_id = a and m2.user_id = b)
$$;

create or replace function public.is_project_owner(p_project uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.projects where id = p_project and owner_id = auth.uid())
$$;

create or replace function public.is_project_member(p_project uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.project_members
                 where project_id = p_project and user_id = auth.uid() and status = 'active')
$$;

-- Can the current user see `target`'s profile data at all?
create or replace function public.can_view_profile(target uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and (
    target = auth.uid()
    or (
      not public.is_blocked_between(auth.uid(), target)
      and exists (select 1 from public.profiles p where p.id = target and p.onboarding_completed
                  and (p.discoverable or public.shares_conversation(auth.uid(), target)))
    )
  )
$$;

-- Location label honouring the owner's location_visibility. Never more than city.
create or replace function public.location_label(p public.profiles) returns text
language sql stable as $$
  select case
    when p.id = auth.uid() or p.location_visibility = 'city' then
      nullif(concat_ws(', ', nullif(p.city, ''), nullif(p.country, '')), '')
    when p.location_visibility = 'country' then nullif(p.country, '')
    else null end
$$;

-- ---------------------------------------------------------------------------
-- Skills & profile sets
-- ---------------------------------------------------------------------------
create or replace function public.get_or_create_skill(p_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_slug text := public.slugify(v_name);
  v_id   uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 or v_slug = '' then
    raise exception 'invalid skill name' using errcode = '22023';
  end if;
  select id into v_id from public.skills where slug = v_slug;
  if v_id is null then
    insert into public.skills (name, slug, created_by) values (v_name, v_slug, auth.uid())
    on conflict (slug) do update set slug = excluded.slug
    returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public.set_my_skills(p_names text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ids uuid[];
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if coalesce(array_length(p_names, 1), 0) > 30 then raise exception 'too many skills (max 30)'; end if;
  select coalesce(array_agg(distinct public.get_or_create_skill(n)), '{}') into v_ids
    from unnest(coalesce(p_names, '{}')) n where btrim(n) <> '';
  delete from public.user_skills where user_id = auth.uid() and not (skill_id = any(v_ids));
  insert into public.user_skills (user_id, skill_id)
    select auth.uid(), unnest(v_ids) on conflict do nothing;
end $$;

create or replace function public.set_my_learning_interests(p_names text[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ids uuid[];
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if coalesce(array_length(p_names, 1), 0) > 30 then raise exception 'too many skills (max 30)'; end if;
  select coalesce(array_agg(distinct public.get_or_create_skill(n)), '{}') into v_ids
    from unnest(coalesce(p_names, '{}')) n where btrim(n) <> '';
  delete from public.learning_interests where user_id = auth.uid() and not (skill_id = any(v_ids));
  insert into public.learning_interests (user_id, skill_id)
    select auth.uid(), unnest(v_ids) on conflict do nothing;
end $$;

create or replace function public.set_my_languages(p_language_ids uuid[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  delete from public.user_languages where user_id = auth.uid()
    and not (language_id = any(coalesce(p_language_ids, '{}')));
  insert into public.user_languages (user_id, language_id)
    select auth.uid(), l.id from public.languages l where l.id = any(coalesce(p_language_ids, '{}'))
    on conflict do nothing;
end $$;

-- Activity row when onboarding flips to completed
create or replace function public.on_profile_completed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.onboarding_completed and not old.onboarding_completed then
    insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
    values (new.id, 'profile_completed', 'profile', new.id, 'Completed your SKILLEX profile');
  end if;
  return new;
end $$;
create trigger profiles_completed_activity after update of onboarding_completed on public.profiles
  for each row execute function public.on_profile_completed();

create or replace function public.on_skill_post_created() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_skill text;
begin
  select name into v_skill from public.skills where id = new.skill_id;
  if tg_table_name = 'skill_needs' then
    insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
    values (new.user_id, 'skill_need_posted', 'skill_need', new.id, 'Posted a skill need: ' || v_skill);
  else
    insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
    values (new.user_id, 'skill_offer_posted', 'skill_offer', new.id, 'Offered a skill: ' || v_skill);
  end if;
  return new;
end $$;
create trigger skill_needs_activity after insert on public.skill_needs
  for each row execute function public.on_skill_post_created();
create trigger skill_offers_activity after insert on public.skill_offers
  for each row execute function public.on_skill_post_created();

-- ---------------------------------------------------------------------------
-- Profile reads for other users (privacy-masked)
-- ---------------------------------------------------------------------------
create or replace function public.get_profile_cards(p_ids uuid[])
returns table (id uuid, full_name text, username text, avatar_path text, profession text,
               bio text, experience_level text, location text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.full_name, p.username, p.avatar_path, p.profession, p.bio, p.experience_level,
         public.location_label(p)
  from public.profiles p
  where p.id = any(p_ids)
    and (public.can_view_profile(p.id)
         -- names of people who sent me a request or share a project/conversation stay readable
         or exists (select 1 from public.skill_requests r
                    where r.sender_id = p.id and r.receiver_id = auth.uid())
         or exists (select 1 from public.conversation_members a
                    join public.conversation_members b on a.conversation_id = b.conversation_id
                    where a.user_id = auth.uid() and b.user_id = p.id))
$$;

create or replace function public.request_state(target uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when public.shares_conversation(auth.uid(), target) then 'connected'
    when exists (select 1 from public.skill_requests where sender_id = auth.uid()
                 and receiver_id = target and status = 'pending') then 'pending_out'
    when exists (select 1 from public.skill_requests where sender_id = target
                 and receiver_id = auth.uid() and status = 'pending') then 'pending_in'
    else 'none' end
$$;

create or replace function public.can_send_request(target uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and target <> auth.uid()
    and not public.is_blocked_between(auth.uid(), target)
    and exists (
      select 1 from public.profiles p where p.id = target and p.onboarding_completed and (
        p.request_permission = 'everyone'
        or (p.request_permission = 'matching_skills' and exists (
              select 1 from public.user_skills us
              join public.learning_interests li on li.skill_id = us.skill_id
              where us.user_id = auth.uid() and li.user_id = target))))
$$;

create or replace function public.get_public_profile(p_username text)
returns table (id uuid, full_name text, username text, bio text, country text, location text,
               profession text, education text, experience_level text, learning_goals text,
               avatar_path text, created_at timestamptz, skills_known text[], skills_wanted text[],
               languages text[], request_state text, can_request boolean, is_blocked_by_me boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.full_name, p.username, p.bio,
         case when p.id = auth.uid() or p.location_visibility <> 'hidden' then p.country else '' end,
         public.location_label(p), p.profession, p.education, p.experience_level, p.learning_goals,
         p.avatar_path, p.created_at,
         coalesce((select array_agg(s.name order by s.name) from public.user_skills us
                   join public.skills s on s.id = us.skill_id where us.user_id = p.id), '{}'),
         coalesce((select array_agg(s.name order by s.name) from public.learning_interests li
                   join public.skills s on s.id = li.skill_id where li.user_id = p.id), '{}'),
         coalesce((select array_agg(l.name order by l.name) from public.user_languages ul
                   join public.languages l on l.id = ul.language_id where ul.user_id = p.id), '{}'),
         public.request_state(p.id), public.can_send_request(p.id),
         exists (select 1 from public.blocked_users b where b.blocker_id = auth.uid() and b.blocked_id = p.id)
  from public.profiles p
  where p.username = lower(p_username) and public.can_view_profile(p.id)
$$;

-- ---------------------------------------------------------------------------
-- Explore: people search with filters + pagination
-- p_mode: 'any' | 'teach' (knows one of p_skill_ids) | 'learn' (wants one of p_skill_ids)
-- Location filter only matches what the person has chosen to make visible.
-- ---------------------------------------------------------------------------
create or replace function public.search_people(
  p_query text default null, p_skill_ids uuid[] default null, p_mode text default 'any',
  p_levels text[] default null, p_location text default null, p_language_id uuid default null,
  p_sort text default 'recent', p_limit int default 10, p_offset int default 0)
returns table (id uuid, full_name text, username text, bio text, profession text,
               experience_level text, location text, avatar_path text, created_at timestamptz,
               skills_known text[], skills_wanted text[], languages text[],
               request_state text, can_request boolean, total_count bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with base as (
    select p.*, public.location_label(p) as loc
    from public.profiles p
    where auth.uid() is not null
      and p.id <> auth.uid()
      and p.onboarding_completed and p.discoverable
      and not public.is_blocked_between(auth.uid(), p.id)
      and (p_levels is null or cardinality(p_levels) = 0 or p.experience_level = any(p_levels))
      and (p_language_id is null or exists (select 1 from public.user_languages ul
             where ul.user_id = p.id and ul.language_id = p_language_id))
      and (p_skill_ids is null or cardinality(p_skill_ids) = 0
           or (p_mode in ('any','teach') and exists (select 1 from public.user_skills us
                 where us.user_id = p.id and us.skill_id = any(p_skill_ids)))
           or (p_mode in ('any','learn') and exists (select 1 from public.learning_interests li
                 where li.user_id = p.id and li.skill_id = any(p_skill_ids))))
      and (p_query is null or btrim(p_query) = '' or
           p.full_name ilike '%' || btrim(p_query) || '%' or p.username ilike '%' || btrim(p_query) || '%'
           or p.profession ilike '%' || btrim(p_query) || '%' or p.bio ilike '%' || btrim(p_query) || '%'
           or exists (select 1 from public.user_skills us join public.skills s on s.id = us.skill_id
                      where us.user_id = p.id and s.name ilike '%' || btrim(p_query) || '%'))
  ), filtered as (
    select * from base b
    where p_location is null or btrim(p_location) = '' or b.loc ilike '%' || btrim(p_location) || '%'
  )
  select f.id, f.full_name, f.username, f.bio, f.profession, f.experience_level, f.loc,
         f.avatar_path, f.created_at,
         coalesce((select array_agg(s.name order by s.name) from public.user_skills us
                   join public.skills s on s.id = us.skill_id where us.user_id = f.id), '{}'),
         coalesce((select array_agg(s.name order by s.name) from public.learning_interests li
                   join public.skills s on s.id = li.skill_id where li.user_id = f.id), '{}'),
         coalesce((select array_agg(l.name order by l.name) from public.user_languages ul
                   join public.languages l on l.id = ul.language_id where ul.user_id = f.id), '{}'),
         public.request_state(f.id), public.can_send_request(f.id),
         count(*) over ()
  from filtered f
  order by case when p_sort = 'name' then lower(f.full_name) end asc,
           f.created_at desc
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;

-- Distinct locations people have made visible (for the filter dropdown)
create or replace function public.list_visible_locations() returns table (location text)
language sql stable security definer set search_path = public, pg_temp as $$
  select distinct loc from (
    select public.location_label(p) loc from public.profiles p
    where auth.uid() is not null and p.onboarding_completed and p.discoverable
      and p.id <> auth.uid() and not public.is_blocked_between(auth.uid(), p.id)) x
  where loc is not null order by 1 limit 200
$$;

-- ---------------------------------------------------------------------------
-- Explore: skill offers / needs
-- ---------------------------------------------------------------------------
create or replace function public.list_skill_posts(
  p_kind text, p_query text default null, p_skill_ids uuid[] default null,
  p_limit int default 10, p_offset int default 0)
returns table (id uuid, kind text, title text, description text, skill_id uuid, skill_name text,
               created_at timestamptz, author_id uuid, author_name text, author_username text,
               author_avatar text, is_mine boolean, total_count bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with posts as (
    select 'offer'::text kind, o.id, o.title, o.description, o.skill_id, o.user_id, o.created_at
      from public.skill_offers o where p_kind = 'offer' and o.status = 'open'
    union all
    select 'need', n.id, n.title, n.description, n.skill_id, n.user_id, n.created_at
      from public.skill_needs n where p_kind = 'need' and n.status = 'open'
  )
  select x.id, x.kind, x.title, x.description, x.skill_id, s.name, x.created_at,
         p.id, p.full_name, p.username, p.avatar_path, p.id = auth.uid(), count(*) over ()
  from posts x
  join public.skills s on s.id = x.skill_id
  join public.profiles p on p.id = x.user_id
  where public.can_view_profile(p.id)
    and (p_skill_ids is null or cardinality(p_skill_ids) = 0 or x.skill_id = any(p_skill_ids))
    and (p_query is null or btrim(p_query) = '' or x.title ilike '%' || btrim(p_query) || '%'
         or s.name ilike '%' || btrim(p_query) || '%' or x.description ilike '%' || btrim(p_query) || '%')
  order by x.created_at desc
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;

-- ---------------------------------------------------------------------------
-- Skill requests
-- ---------------------------------------------------------------------------
create or replace function public.send_skill_request(
  p_receiver uuid, p_kind text, p_offered_skill uuid default null,
  p_requested_skill uuid default null, p_message text default '')
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_name text;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_kind not in ('exchange','connect') then raise exception 'invalid request type'; end if;
  if not public.can_send_request(p_receiver) then
    raise exception 'This person is not accepting requests from you' using errcode = '42501';
  end if;
  if public.shares_conversation(auth.uid(), p_receiver) then
    raise exception 'You are already connected with this person';
  end if;
  if exists (select 1 from public.skill_requests where sender_id = p_receiver
             and receiver_id = auth.uid() and status = 'pending') then
    raise exception 'This person already sent you a request — check Messages → Requests';
  end if;
  if p_kind = 'exchange' and (p_offered_skill is null or p_requested_skill is null) then
    raise exception 'Choose a skill to offer and a skill to learn';
  end if;
  if p_kind = 'exchange' and not exists (select 1 from public.user_skills
       where user_id = auth.uid() and skill_id = p_offered_skill) then
    raise exception 'You can only offer a skill listed on your profile';
  end if;
  if p_kind = 'exchange' and not exists (select 1 from public.user_skills
       where user_id = p_receiver and skill_id = p_requested_skill) then
    raise exception 'That person does not list the requested skill';
  end if;

  insert into public.skill_requests (sender_id, receiver_id, kind, offered_skill_id, requested_skill_id, message)
  values (auth.uid(), p_receiver, p_kind,
          case when p_kind = 'exchange' then p_offered_skill end,
          case when p_kind = 'exchange' then p_requested_skill end,
          left(btrim(coalesce(p_message, '')), 500))
  returning id into v_id;

  insert into public.notifications (user_id, actor_id, type, entity_id)
  values (p_receiver, auth.uid(), 'skill_request', v_id);

  select full_name into v_name from public.profiles where id = p_receiver;
  insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
  values (auth.uid(), 'request_sent', 'skill_request', v_id,
          case when p_kind = 'exchange' then 'Sent a skill exchange request to ' else 'Sent a connection request to ' end
          || coalesce(nullif(v_name, ''), 'a member'));
  return v_id;
exception when unique_violation then
  raise exception 'You already have a pending request with this person';
end $$;

create or replace function public.respond_skill_request(p_request uuid, p_accept boolean)
returns uuid  -- conversation id when accepted
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.skill_requests; v_conv uuid; v_sender_name text; v_receiver_name text;
begin
  select * into r from public.skill_requests where id = p_request for update;
  if r.id is null or r.receiver_id <> auth.uid() then
    raise exception 'Request not found' using errcode = '42501';
  end if;
  if r.status <> 'pending' then raise exception 'This request was already %', r.status; end if;

  select full_name into v_sender_name from public.profiles where id = r.sender_id;
  select full_name into v_receiver_name from public.profiles where id = r.receiver_id;

  if not p_accept then
    update public.skill_requests set status = 'declined', responded_at = now() where id = r.id;
    insert into public.notifications (user_id, actor_id, type, entity_id)
      values (r.sender_id, r.receiver_id, 'request_declined', r.id);
    insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
      values (r.receiver_id, 'request_declined', 'skill_request', r.id,
              'Declined a request from ' || coalesce(nullif(v_sender_name, ''), 'a member'));
    return null;
  end if;

  if public.is_blocked_between(r.sender_id, r.receiver_id) then
    raise exception 'Cannot accept: one of you has blocked the other';
  end if;

  update public.skill_requests set status = 'accepted', responded_at = now() where id = r.id;

  -- Reuse an existing 1:1 conversation if one already exists between the pair.
  select c.id into v_conv from public.conversations c
    join public.conversation_members a on a.conversation_id = c.id and a.user_id = r.sender_id
    join public.conversation_members b on b.conversation_id = c.id and b.user_id = r.receiver_id
    where c.kind <> 'project' limit 1;

  if v_conv is null then
    insert into public.conversations (kind, skill_request_id)
      values (case when r.kind = 'exchange' then 'exchange' else 'direct' end, r.id)
      returning id into v_conv;
    insert into public.conversation_members (conversation_id, user_id)
      values (v_conv, r.sender_id), (v_conv, r.receiver_id);
  elsif r.kind = 'exchange' then
    update public.conversations set kind = 'exchange', skill_request_id = r.id where id = v_conv;
  end if;

  insert into public.notifications (user_id, actor_id, type, entity_id)
    values (r.sender_id, r.receiver_id, 'request_accepted', r.id);
  insert into public.user_activity (user_id, type, entity_type, entity_id, summary) values
    (r.receiver_id, 'request_accepted', 'skill_request', r.id,
     'Accepted a request from ' || coalesce(nullif(v_sender_name, ''), 'a member')),
    (r.sender_id, 'request_received_accepted', 'skill_request', r.id,
     coalesce(nullif(v_receiver_name, ''), 'A member') || ' accepted your request');
  return v_conv;
end $$;

create or replace function public.cancel_skill_request(p_request uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.skill_requests set status = 'cancelled', responded_at = now()
   where id = p_request and sender_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Request not found or not pending' using errcode = '42501'; end if;
end $$;

-- Requests involving me, with the other person's card and skill names.
create or replace function public.get_my_requests()
returns table (id uuid, direction text, kind text, status text, message text, created_at timestamptz,
               offered_skill text, requested_skill text, other_id uuid, other_name text,
               other_username text, other_avatar text)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.id, case when r.receiver_id = auth.uid() then 'incoming' else 'outgoing' end,
         r.kind, r.status, r.message, r.created_at, so.name, sr.name,
         p.id, p.full_name, p.username, p.avatar_path
  from public.skill_requests r
  join public.profiles p on p.id = case when r.receiver_id = auth.uid() then r.sender_id else r.receiver_id end
  left join public.skills so on so.id = r.offered_skill_id
  left join public.skills sr on sr.id = r.requested_skill_id
  where (r.receiver_id = auth.uid() or r.sender_id = auth.uid())
    and not exists (select 1 from public.blocked_users b where b.blocker_id = auth.uid() and b.blocked_id = p.id)
  order by r.created_at desc
  limit 200
$$;

-- ---------------------------------------------------------------------------
-- Conversations
-- ---------------------------------------------------------------------------
create or replace function public.on_message_inserted() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  update public.conversation_members set last_read_at = new.created_at
   where conversation_id = new.conversation_id and user_id = new.sender_id;
  return new;
end $$;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.on_message_inserted();

create or replace function public.can_message(p_conversation uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_conversation_member(p_conversation)
    and not exists (
      select 1 from public.conversations c
      join public.conversation_members m on m.conversation_id = c.id and m.user_id <> auth.uid()
      where c.id = p_conversation and c.kind <> 'project'
        and public.is_blocked_between(auth.uid(), m.user_id))
$$;

create or replace function public.get_my_conversations()
returns table (id uuid, kind text, project_id uuid, project_title text,
               other_id uuid, other_name text, other_username text, other_avatar text,
               offered_skill text, requested_skill text,
               last_message text, last_sender_id uuid, last_message_at timestamptz,
               unread_count bigint, can_message boolean, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.id, c.kind, c.project_id, pr.title,
         o.id, o.full_name, o.username, o.avatar_path,
         so.name, sr.name,
         lm.body, lm.sender_id, coalesce(c.last_message_at, c.created_at),
         (select count(*) from public.messages m where m.conversation_id = c.id
            and m.created_at > me.last_read_at and m.sender_id is distinct from auth.uid()),
         public.can_message(c.id), c.created_at
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  left join public.projects pr on pr.id = c.project_id
  left join lateral (
    select p.* from public.conversation_members om join public.profiles p on p.id = om.user_id
    where om.conversation_id = c.id and om.user_id <> auth.uid() and c.kind <> 'project' limit 1) o on true
  left join public.skill_requests r on r.id = c.skill_request_id
  left join public.skills so on so.id = r.offered_skill_id
  left join public.skills sr on sr.id = r.requested_skill_id
  left join lateral (
    select m.body, m.sender_id from public.messages m where m.conversation_id = c.id
    order by m.created_at desc limit 1) lm on true
  where me.user_id = auth.uid()
    and (o.id is null or not exists (select 1 from public.blocked_users b
                                     where b.blocker_id = auth.uid() and b.blocked_id = o.id))
  order by coalesce(c.last_message_at, c.created_at) desc
$$;

create or replace function public.mark_conversation_read(p_conversation uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.conversation_members set last_read_at = now()
   where conversation_id = p_conversation and user_id = auth.uid()
$$;

create or replace function public.get_unread_message_count() returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*) from public.conversation_members me
  join public.messages m on m.conversation_id = me.conversation_id
  where me.user_id = auth.uid() and m.created_at > me.last_read_at
    and m.sender_id is distinct from auth.uid()
    and public.can_message(me.conversation_id)
$$;

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create or replace function public.create_project(
  p_title text, p_description text, p_team_size int, p_skill_names text[])
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_conv uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  insert into public.projects (owner_id, title, description, team_size)
    values (auth.uid(), btrim(p_title), btrim(coalesce(p_description, '')), coalesce(p_team_size, 4))
    returning id into v_id;
  insert into public.project_skills (project_id, skill_id)
    select v_id, public.get_or_create_skill(n) from unnest(coalesce(p_skill_names, '{}')) n
    where btrim(n) <> '' on conflict do nothing;
  insert into public.project_members (project_id, user_id, role, status) values (v_id, auth.uid(), 'owner', 'active');
  insert into public.conversations (kind, project_id) values ('project', v_id) returning id into v_conv;
  insert into public.conversation_members (conversation_id, user_id) values (v_conv, auth.uid());
  insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
    values (auth.uid(), 'project_created', 'project', v_id, 'Created project: ' || btrim(p_title));
  return v_id;
end $$;

create or replace function public.list_projects(
  p_query text default null, p_skill_ids uuid[] default null, p_mine boolean default false,
  p_limit int default 10, p_offset int default 0)
returns table (id uuid, title text, description text, status text, team_size smallint,
               created_at timestamptz, owner_id uuid, owner_name text, owner_username text,
               skills text[], member_count bigint, my_status text, my_role text, total_count bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select pr.id, pr.title, pr.description, pr.status, pr.team_size, pr.created_at,
         o.id, o.full_name, o.username,
         coalesce((select array_agg(s.name order by s.name) from public.project_skills ps
                   join public.skills s on s.id = ps.skill_id where ps.project_id = pr.id), '{}'),
         (select count(*) from public.project_members pm where pm.project_id = pr.id and pm.status = 'active'),
         me.status, me.role, count(*) over ()
  from public.projects pr
  join public.profiles o on o.id = pr.owner_id
  left join public.project_members me on me.project_id = pr.id and me.user_id = auth.uid()
  where auth.uid() is not null
    and pr.status <> 'archived'
    and not public.is_blocked_between(auth.uid(), pr.owner_id)
    and (not p_mine or me.status = 'active')
    and (p_skill_ids is null or cardinality(p_skill_ids) = 0 or exists (
          select 1 from public.project_skills ps where ps.project_id = pr.id and ps.skill_id = any(p_skill_ids)))
    and (p_query is null or btrim(p_query) = '' or pr.title ilike '%' || btrim(p_query) || '%'
         or pr.description ilike '%' || btrim(p_query) || '%'
         or exists (select 1 from public.project_skills ps join public.skills s on s.id = ps.skill_id
                    where ps.project_id = pr.id and s.name ilike '%' || btrim(p_query) || '%'))
  order by pr.created_at desc
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;

create or replace function public.request_join_project(p_project uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare pr public.projects; v_active int;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into pr from public.projects where id = p_project;
  if pr.id is null then raise exception 'Project not found'; end if;
  if pr.status not in ('open','in_progress') then raise exception 'This project is not accepting members'; end if;
  if public.is_blocked_between(auth.uid(), pr.owner_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select count(*) into v_active from public.project_members where project_id = p_project and status = 'active';
  if v_active >= pr.team_size then raise exception 'This team is full'; end if;
  insert into public.project_members (project_id, user_id, role, status)
    values (p_project, auth.uid(), 'member', 'pending')
  on conflict (project_id, user_id) do update set status = 'pending'
    where public.project_members.status = 'declined';
  if not found then raise exception 'You already requested to join or are a member'; end if;
  insert into public.notifications (user_id, actor_id, type, entity_id)
    values (pr.owner_id, auth.uid(), 'project_join_request', p_project);
end $$;

create or replace function public.get_project_join_requests()
returns table (member_id uuid, project_id uuid, project_title text, user_id uuid,
               full_name text, username text, avatar_path text, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select pm.id, pr.id, pr.title, p.id, p.full_name, p.username, p.avatar_path, pm.created_at
  from public.project_members pm
  join public.projects pr on pr.id = pm.project_id and pr.owner_id = auth.uid()
  join public.profiles p on p.id = pm.user_id
  where pm.status = 'pending'
  order by pm.created_at desc
$$;

create or replace function public.respond_project_join(p_member uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare pm public.project_members; pr public.projects; v_conv uuid;
begin
  select * into pm from public.project_members where id = p_member for update;
  select * into pr from public.projects where id = pm.project_id;
  if pm.id is null or pr.owner_id <> auth.uid() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if pm.status <> 'pending' then raise exception 'Request already handled'; end if;
  if p_accept then
    update public.project_members set status = 'active' where id = pm.id;
    select id into v_conv from public.conversations where project_id = pr.id;
    insert into public.conversation_members (conversation_id, user_id) values (v_conv, pm.user_id)
      on conflict do nothing;
    insert into public.notifications (user_id, actor_id, type, entity_id)
      values (pm.user_id, auth.uid(), 'project_join_accepted', pr.id);
    insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
      values (pm.user_id, 'project_joined', 'project', pr.id, 'Joined project: ' || pr.title);
  else
    update public.project_members set status = 'declined' where id = pm.id;
    insert into public.notifications (user_id, actor_id, type, entity_id)
      values (pm.user_id, auth.uid(), 'project_join_declined', pr.id);
  end if;
end $$;

create or replace function public.leave_project(p_project uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.is_project_owner(p_project) then raise exception 'Owners cannot leave their own project'; end if;
  delete from public.project_members where project_id = p_project and user_id = auth.uid();
  delete from public.conversation_members
   where user_id = auth.uid()
     and conversation_id = (select id from public.conversations where project_id = p_project);
end $$;

-- ---------------------------------------------------------------------------
-- Communities
-- ---------------------------------------------------------------------------
create or replace function public.create_community(p_name text, p_description text, p_category text)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  insert into public.communities (owner_id, name, description, category)
    values (auth.uid(), btrim(p_name), btrim(coalesce(p_description, '')), coalesce(nullif(btrim(p_category), ''), 'Other'))
    returning id into v_id;
  insert into public.community_members (community_id, user_id, role) values (v_id, auth.uid(), 'owner');
  insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
    values (auth.uid(), 'community_created', 'community', v_id, 'Created community: ' || btrim(p_name));
  return v_id;
exception when unique_violation then
  raise exception 'A community with this name already exists';
end $$;

create or replace function public.on_community_joined() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.role = 'member' then
    insert into public.user_activity (user_id, type, entity_type, entity_id, summary)
    select new.user_id, 'community_joined', 'community', c.id, 'Joined community: ' || c.name
    from public.communities c where c.id = new.community_id;
  end if;
  return new;
end $$;
create trigger community_members_activity after insert on public.community_members
  for each row execute function public.on_community_joined();

create or replace function public.list_communities(
  p_query text default null, p_category text default null, p_limit int default 10, p_offset int default 0)
returns table (id uuid, name text, description text, category text, created_at timestamptz,
               owner_id uuid, member_count bigint, is_member boolean, my_role text, total_count bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.id, c.name, c.description, c.category, c.created_at, c.owner_id,
         (select count(*) from public.community_members m where m.community_id = c.id),
         me.user_id is not null, me.role, count(*) over ()
  from public.communities c
  left join public.community_members me on me.community_id = c.id and me.user_id = auth.uid()
  where auth.uid() is not null
    and (p_category is null or btrim(p_category) = '' or c.category = p_category)
    and (p_query is null or btrim(p_query) = '' or c.name ilike '%' || btrim(p_query) || '%'
         or c.description ilike '%' || btrim(p_query) || '%')
  order by c.created_at desc
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;

-- ---------------------------------------------------------------------------
-- Safety
-- ---------------------------------------------------------------------------
create or replace function public.block_user(p_target uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or p_target = auth.uid() then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into public.blocked_users (blocker_id, blocked_id) values (auth.uid(), p_target) on conflict do nothing;
  update public.skill_requests set status = 'cancelled', responded_at = now()
   where status = 'pending'
     and ((sender_id = auth.uid() and receiver_id = p_target) or (sender_id = p_target and receiver_id = auth.uid()));
end $$;

create or replace function public.get_blocked_users()
returns table (user_id uuid, full_name text, username text, avatar_path text, blocked_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.full_name, p.username, p.avatar_path, b.created_at
  from public.blocked_users b join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid() order by b.created_at desc
$$;

-- ---------------------------------------------------------------------------
-- Saved items resolved to display data (only items the user may still see)
-- ---------------------------------------------------------------------------
create or replace function public.get_my_saved_items()
returns table (id uuid, item_type text, item_id uuid, title text, subtitle text, link text, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select si.id, si.item_type, si.item_id,
    case si.item_type
      when 'profile' then (select coalesce(nullif(p.full_name, ''), p.username) from public.profiles p where p.id = si.item_id and public.can_view_profile(p.id))
      when 'project' then (select pr.title from public.projects pr where pr.id = si.item_id)
      when 'community' then (select c.name from public.communities c where c.id = si.item_id)
      when 'skill_offer' then (select o.title from public.skill_offers o where o.id = si.item_id and public.can_view_profile(o.user_id))
      when 'skill_need' then (select n.title from public.skill_needs n where n.id = si.item_id and public.can_view_profile(n.user_id))
    end,
    case si.item_type
      when 'profile' then (select '@' || p.username from public.profiles p where p.id = si.item_id and public.can_view_profile(p.id))
      when 'project' then 'Project'
      when 'community' then 'Community'
      when 'skill_offer' then 'Skill offer'
      when 'skill_need' then 'Skill need'
    end,
    case si.item_type
      when 'profile' then (select '/u/' || p.username from public.profiles p where p.id = si.item_id and public.can_view_profile(p.id))
      when 'project' then '/explore?tab=projects'
      when 'community' then '/explore?tab=communities'
      else '/explore?tab=skills'
    end,
    si.created_at
  from public.saved_items si where si.user_id = auth.uid()
  order by si.created_at desc
$$;

-- ---------------------------------------------------------------------------
-- Account deletion: removes auth user → cascades all owned data.
-- Avatar files are removed by the client first via the Storage API (owner-scoped policy).
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  delete from auth.users where id = v_uid;
end $$;
