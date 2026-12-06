-- Verified skill exchange completion and participant ratings.
begin;

alter table public.skill_requests
  add column completion_confirmed_by_sender_at timestamptz,
  add column completion_confirmed_by_receiver_at timestamptz,
  add column verified_completed_at timestamptz;

create table public.skill_exchange_ratings (
  id uuid primary key default gen_random_uuid(),
  skill_request_id uuid not null references public.skill_requests(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review text not null default '' check (char_length(review) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (skill_request_id, reviewer_id),
  check (reviewer_id <> reviewee_id)
);
create index skill_exchange_ratings_reviewee_idx
  on public.skill_exchange_ratings (reviewee_id, created_at desc);
alter table public.skill_exchange_ratings enable row level security;

create table public.skill_verifications (
  skill_request_id uuid not null references public.skill_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  verified_by uuid not null references public.profiles(id) on delete cascade,
  verified_at timestamptz not null default now(),
  primary key (skill_request_id, user_id, skill_id),
  check (user_id <> verified_by)
);
create index skill_verifications_user_idx on public.skill_verifications (user_id, verified_at desc);
alter table public.skill_verifications enable row level security;

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  skill_name text not null default '' check (char_length(skill_name) <= 80),
  project_url text not null check (char_length(project_url) between 8 and 2048 and project_url ~* '^https?://'),
  created_at timestamptz not null default now()
);
create index portfolio_items_user_idx on public.portfolio_items (user_id, created_at desc);
alter table public.portfolio_items enable row level security;
grant select, insert, update, delete on public.portfolio_items to authenticated;
create policy portfolio_items_read on public.portfolio_items for select to authenticated
  using (user_id = auth.uid() or public.can_view_profile(user_id));
create policy portfolio_items_insert on public.portfolio_items for insert to authenticated
  with check (user_id = auth.uid());
create policy portfolio_items_update on public.portfolio_items for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy portfolio_items_delete on public.portfolio_items for delete to authenticated
  using (user_id = auth.uid());

create table public.weekly_availability (
  user_id uuid not null references public.profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  time_zone text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, weekday),
  check (start_time < end_time)
);
alter table public.weekly_availability enable row level security;
grant select on public.weekly_availability to authenticated;
create policy weekly_availability_read on public.weekly_availability for select to authenticated
  using (user_id = auth.uid() or exists (
    select 1 from public.conversation_members mine
    join public.conversations c on c.id = mine.conversation_id and c.kind <> 'project'
    join public.conversation_members peer on peer.conversation_id = c.id and peer.user_id = weekly_availability.user_id
    where mine.user_id = auth.uid() and public.can_message(c.id)
  ));

create or replace function public.save_weekly_availability(p_slots jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare item jsonb; v_user uuid := auth.uid(); v_day int; v_start time; v_end time; v_zone text;
begin
  if v_user is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if coalesce(jsonb_typeof(p_slots), '') <> 'array' or jsonb_array_length(p_slots) > 7 then raise exception 'Invalid weekly availability'; end if;
  delete from public.weekly_availability where user_id = v_user;
  for item in select value from jsonb_array_elements(p_slots) loop
    v_day := (item->>'weekday')::int;
    v_start := (item->>'start_time')::time;
    v_end := (item->>'end_time')::time;
    v_zone := item->>'time_zone';
    if v_day not between 0 and 6 or v_start >= v_end or v_zone is null or not exists (select 1 from pg_timezone_names where name = v_zone) then
      raise exception 'Invalid availability day, time, or time zone';
    end if;
    insert into public.weekly_availability (user_id, weekday, start_time, end_time, time_zone, updated_at)
      values (v_user, v_day, v_start, v_end, v_zone, now());
  end loop;
end $$;

create or replace function public.get_conversation_availability(p_conversation uuid)
returns table (user_id uuid, weekday smallint, start_time time, end_time time, time_zone text)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.user_id, a.weekday, a.start_time, a.end_time, a.time_zone
  from public.weekly_availability a
  where exists (select 1 from public.conversation_members m where m.conversation_id = p_conversation and m.user_id = auth.uid())
    and public.can_message(p_conversation)
    and exists (select 1 from public.conversation_members peer where peer.conversation_id = p_conversation and peer.user_id = a.user_id)
$$;

create or replace function public.get_skill_exchange_status(p_conversation uuid)
returns table (request_id uuid, status text, verified_completed_at timestamptz,
               my_confirmed boolean, partner_confirmed boolean, my_rated boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.id, r.status, r.verified_completed_at,
    case when r.sender_id = auth.uid() then r.completion_confirmed_by_sender_at is not null
         else r.completion_confirmed_by_receiver_at is not null end,
    case when r.sender_id = auth.uid() then r.completion_confirmed_by_receiver_at is not null
         else r.completion_confirmed_by_sender_at is not null end,
    exists (select 1 from public.skill_exchange_ratings x
            where x.skill_request_id = r.id and x.reviewer_id = auth.uid())
  from public.conversations c
  join public.conversation_members m on m.conversation_id = c.id and m.user_id = auth.uid()
  join public.skill_requests r on r.id = c.skill_request_id
  where c.id = p_conversation and c.kind = 'exchange' and r.kind = 'exchange'
    and (r.sender_id = auth.uid() or r.receiver_id = auth.uid())
$$;

create or replace function public.confirm_skill_exchange(p_request uuid)
returns timestamptz
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.skill_requests; v_verified timestamptz;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select * into r from public.skill_requests where id = p_request for update;
  if r.id is null or auth.uid() not in (r.sender_id, r.receiver_id)
     or r.kind <> 'exchange' or r.status <> 'accepted' then
    raise exception 'Accepted skill exchange not found' using errcode = '42501';
  end if;
  if r.verified_completed_at is not null then return r.verified_completed_at; end if;
  if auth.uid() = r.sender_id then
    update public.skill_requests set completion_confirmed_by_sender_at = coalesce(completion_confirmed_by_sender_at, now()) where id = r.id;
  else
    update public.skill_requests set completion_confirmed_by_receiver_at = coalesce(completion_confirmed_by_receiver_at, now()) where id = r.id;
  end if;
  update public.skill_requests set verified_completed_at = now()
   where id = r.id and verified_completed_at is null
     and completion_confirmed_by_sender_at is not null and completion_confirmed_by_receiver_at is not null
   returning verified_completed_at into v_verified;
  if v_verified is null then select verified_completed_at into v_verified from public.skill_requests where id = r.id; end if;
  if v_verified is not null then
    insert into public.skill_verifications (skill_request_id, user_id, skill_id, verified_by, verified_at)
    values (r.id, r.sender_id, r.offered_skill_id, r.receiver_id, v_verified),
           (r.id, r.receiver_id, r.requested_skill_id, r.sender_id, v_verified)
    on conflict do nothing;
  end if;
  return v_verified;
end $$;

create or replace function public.submit_skill_exchange_rating(p_request uuid, p_rating smallint, p_review text default '')
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.skill_requests; v_review_id uuid; v_review text := btrim(coalesce(p_review, ''));
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if p_rating < 1 or p_rating > 5 then raise exception 'Choose a rating from 1 to 5'; end if;
  if char_length(v_review) > 1000 then raise exception 'Review must be 1000 characters or fewer'; end if;
  select * into r from public.skill_requests where id = p_request;
  if r.id is null or r.kind <> 'exchange' or r.verified_completed_at is null
     or auth.uid() not in (r.sender_id, r.receiver_id) then
    raise exception 'Only participants in a verified completed exchange can leave a rating' using errcode = '42501';
  end if;
  insert into public.skill_exchange_ratings (skill_request_id, reviewer_id, reviewee_id, rating, review)
  values (r.id, auth.uid(), case when auth.uid() = r.sender_id then r.receiver_id else r.sender_id end, p_rating, v_review)
  on conflict (skill_request_id, reviewer_id) do update
    set rating = excluded.rating, review = excluded.review, updated_at = now()
  returning id into v_review_id;
  return v_review_id;
end $$;

create or replace function public.get_profile_skill_ratings(p_profile uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'average', coalesce((select round(avg(rating)::numeric, 1) from public.skill_exchange_ratings where reviewee_id = p_profile), 0),
    'count', (select count(*) from public.skill_exchange_ratings where reviewee_id = p_profile),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'rating', x.rating, 'review', x.review, 'created_at', x.created_at,
        'reviewer_name', coalesce(nullif(p.full_name, ''), p.username),
        'reviewer_username', p.username, 'reviewer_avatar', p.avatar_path
      ) order by x.created_at desc)
      from public.skill_exchange_ratings x join public.profiles p on p.id = x.reviewer_id
      where x.reviewee_id = p_profile and public.can_view_profile(x.reviewer_id)), '[]'::jsonb)
  ) where public.can_view_profile(p_profile)
$$;

create or replace function public.get_profile_verified_skills(p_profile uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'skill_id', s.id, 'skill_name', s.name, 'verification_count', v.n,
    'latest_verified_at', v.latest_at
  ) order by s.name), '[]'::jsonb)
  from (
    select skill_id, count(*)::int as n, max(verified_at) as latest_at
    from public.skill_verifications
    where user_id = p_profile
    group by skill_id
  ) v
  join public.skills s on s.id = v.skill_id
  where public.can_view_profile(p_profile)
$$;

revoke all on public.skill_exchange_ratings from anon, authenticated;
revoke all on public.skill_verifications from anon, authenticated;
revoke all on function public.get_skill_exchange_status(uuid) from public, anon, authenticated;
revoke all on function public.confirm_skill_exchange(uuid) from public, anon, authenticated;
revoke all on function public.submit_skill_exchange_rating(uuid, smallint, text) from public, anon, authenticated;
revoke all on function public.get_profile_skill_ratings(uuid) from public, anon, authenticated;
revoke all on function public.get_profile_verified_skills(uuid) from public, anon, authenticated;
revoke all on function public.save_weekly_availability(jsonb) from public, anon, authenticated;
revoke all on function public.get_conversation_availability(uuid) from public, anon, authenticated;
grant execute on function public.get_skill_exchange_status(uuid) to authenticated;
grant execute on function public.confirm_skill_exchange(uuid) to authenticated;
grant execute on function public.submit_skill_exchange_rating(uuid, smallint, text) to authenticated;
grant execute on function public.get_profile_skill_ratings(uuid) to authenticated;
grant execute on function public.get_profile_verified_skills(uuid) to authenticated;
grant execute on function public.save_weekly_availability(jsonb) to authenticated;
grant execute on function public.get_conversation_availability(uuid) to authenticated;

commit;
