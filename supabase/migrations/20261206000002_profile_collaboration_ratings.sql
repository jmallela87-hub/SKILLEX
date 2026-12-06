-- Put rating actions on profiles while allowing only verified collaborations.
begin;

create table public.collaboration_ratings (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('exchange','project')),
  source_id uuid not null,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review text not null default '' check (char_length(review) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_type, source_id, reviewer_id, reviewee_id),
  check (reviewer_id <> reviewee_id)
);
create index collaboration_ratings_reviewee_idx on public.collaboration_ratings (reviewee_id, created_at desc);
alter table public.collaboration_ratings enable row level security;
revoke all on public.collaboration_ratings from anon, authenticated;

insert into public.collaboration_ratings (source_type, source_id, reviewer_id, reviewee_id, rating, review, created_at, updated_at)
select 'exchange', skill_request_id, reviewer_id, reviewee_id, rating, review, created_at, updated_at
from public.skill_exchange_ratings
on conflict do nothing;

create or replace function public.get_profile_skill_ratings(p_profile uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'average', coalesce((select round(avg(rating)::numeric, 1) from public.collaboration_ratings where reviewee_id = p_profile), 0),
    'count', (select count(*) from public.collaboration_ratings where reviewee_id = p_profile),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'rating', x.rating, 'review', x.review, 'created_at', x.created_at,
        'reviewer_name', coalesce(nullif(p.full_name, ''), p.username),
        'reviewer_username', p.username, 'reviewer_avatar', p.avatar_path
      ) order by x.created_at desc)
      from public.collaboration_ratings x join public.profiles p on p.id = x.reviewer_id
      where x.reviewee_id = p_profile and public.can_view_profile(x.reviewer_id)), '[]'::jsonb)
  ) where public.can_view_profile(p_profile)
$$;

create or replace function public.get_profile_rating_context(p_reviewee uuid)
returns table (source_type text, source_id uuid, source_title text, completed_at timestamptz, already_rated boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select eligible.source_type, eligible.source_id, eligible.source_title, eligible.completed_at, eligible.already_rated
  from (
    select 'exchange'::text as source_type, r.id as source_id,
      concat('Skill exchange · ', coalesce(so.name, 'Skill'), ' ↔ ', coalesce(sr.name, 'Skill')) as source_title,
      r.verified_completed_at as completed_at,
      exists (select 1 from public.collaboration_ratings x where x.source_type = 'exchange'
              and x.source_id = r.id and x.reviewer_id = auth.uid() and x.reviewee_id = p_reviewee) as already_rated
    from public.skill_requests r
    left join public.skills so on so.id = r.offered_skill_id
    left join public.skills sr on sr.id = r.requested_skill_id
    where r.kind = 'exchange' and r.status = 'accepted' and r.verified_completed_at is not null
      and auth.uid() is not null and p_reviewee <> auth.uid()
      and auth.uid() in (r.sender_id, r.receiver_id)
      and p_reviewee in (r.sender_id, r.receiver_id)

    union all

    select 'project'::text, pr.id, pr.title, pr.updated_at,
      exists (select 1 from public.collaboration_ratings x where x.source_type = 'project'
              and x.source_id = pr.id and x.reviewer_id = auth.uid() and x.reviewee_id = p_reviewee)
    from public.projects pr
    join public.project_members mine on mine.project_id = pr.id and mine.user_id = auth.uid() and mine.status = 'active'
    join public.project_members partner on partner.project_id = pr.id and partner.user_id = p_reviewee and partner.status = 'active'
    where pr.status = 'completed' and auth.uid() is not null and p_reviewee <> auth.uid()
  ) eligible
  where public.can_view_profile(p_reviewee)
  order by eligible.completed_at desc
$$;

create or replace function public.submit_profile_rating(
  p_source_type text, p_source_id uuid, p_reviewee uuid, p_rating smallint, p_review text default '')
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_review_id uuid; v_review text := btrim(coalesce(p_review, '')); v_eligible boolean := false;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if p_reviewee = auth.uid() then raise exception 'You cannot rate yourself'; end if;
  if p_source_type not in ('exchange','project') then raise exception 'Invalid collaboration type'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Choose a rating from 1 to 5'; end if;
  if char_length(v_review) > 1000 then raise exception 'Review must be 1000 characters or fewer'; end if;

  if p_source_type = 'exchange' then
    select exists (select 1 from public.skill_requests r
      where r.id = p_source_id and r.kind = 'exchange' and r.verified_completed_at is not null
        and auth.uid() in (r.sender_id, r.receiver_id) and p_reviewee in (r.sender_id, r.receiver_id)
        and auth.uid() <> p_reviewee) into v_eligible;
  else
    select exists (select 1 from public.projects pr
      join public.project_members mine on mine.project_id = pr.id and mine.user_id = auth.uid() and mine.status = 'active'
      join public.project_members partner on partner.project_id = pr.id and partner.user_id = p_reviewee and partner.status = 'active'
      where pr.id = p_source_id and pr.status = 'completed' and auth.uid() <> p_reviewee) into v_eligible;
  end if;
  if not v_eligible then raise exception 'Ratings are available only after a verified exchange or completed shared project' using errcode = '42501'; end if;

  insert into public.collaboration_ratings (source_type, source_id, reviewer_id, reviewee_id, rating, review)
  values (p_source_type, p_source_id, auth.uid(), p_reviewee, p_rating, v_review)
  on conflict (source_type, source_id, reviewer_id, reviewee_id) do update
    set rating = excluded.rating, review = excluded.review, updated_at = now()
  returning id into v_review_id;
  return v_review_id;
end $$;

revoke all on function public.get_profile_skill_ratings(uuid) from public, anon, authenticated;
revoke all on function public.get_profile_rating_context(uuid) from public, anon, authenticated;
revoke all on function public.submit_profile_rating(text, uuid, uuid, smallint, text) from public, anon, authenticated;
revoke all on function public.submit_skill_exchange_rating(uuid, smallint, text) from public, anon, authenticated;
grant execute on function public.get_profile_skill_ratings(uuid) to authenticated;
grant execute on function public.get_profile_rating_context(uuid) to authenticated;
grant execute on function public.submit_profile_rating(text, uuid, uuid, smallint, text) to authenticated;

commit;
