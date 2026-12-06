-- SKILLEX — database security & flow tests (LOCAL Postgres + 00_supabase_shim.sql)
-- Simulates three separate accounts (A, B, C) by switching to the `authenticated`
-- role with different JWT `sub` claims, exactly how PostgREST/Supabase evaluates RLS.
-- Run: psql -v ON_ERROR_STOP=1 -f 01_rls_two_accounts.sql   (prints PASS lines; aborts on first FAIL)

\set QUIET on
\pset tuples_only on
\pset format unaligned

create schema if not exists t;
create or replace function t.ok(cond boolean, label text) returns text language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAIL: %', label; end if;
  return 'PASS: ' || label;
end $$;
-- expects `sql` to raise; returns PASS if it does
create or replace function t.raises(sql text, label text) returns text language plpgsql as $$
begin
  begin execute sql; exception when others then return 'PASS: ' || label || '  [' || sqlerrm || ']'; end;
  raise exception 'FAIL (no error): %', label;
end $$;
grant usage on schema t to authenticated, anon;
grant execute on all functions in schema t to authenticated, anon;

-- ---- signup (as Supabase Auth would) ----
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local', '{"full_name":"Alice A","username":"alice"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.local', '{"full_name":"Bob B","username":"bob"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'c@test.local', '{"full_name":"Carol C","username":"alice"}');

select t.ok((select count(*) from public.profiles) = 3, 'signup trigger creates a profile per auth user');
select t.ok((select username from public.profiles where id = 'cccccccc-0000-0000-0000-000000000003') like 'user_%',
            'duplicate username at signup falls back to a generated one');
select t.ok(not exists (select 1 from information_schema.columns where table_schema='public'
            and table_name='profiles' and column_name ilike '%password%'), 'no password column in profiles');

-- =========================== as A ===========================
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);

select t.ok((select count(*) from public.profiles) = 1, 'A sees only own profile row via table');
update public.profiles set bio = 'hacked' where id = 'bbbbbbbb-0000-0000-0000-000000000002';
select t.ok(true, 'A update of B profile executes (0 rows affected checked below)');
select t.raises($$update public.profiles set created_at = now() where id = auth.uid()$$, 'A cannot change created_at (column grant)');
select t.raises($$insert into public.skills(name, slug) values ('X','x')$$, 'A cannot insert skills directly');

update public.profiles set full_name='Alice A', bio='Web dev', country='India', city='Tirupati',
  profession='Developer', education='B.Tech', experience_level='intermediate',
  learning_goals='Learn design', learning_preferences='{one_on_one}', onboarding_step=5,
  onboarding_completed=true where id = auth.uid();
select public.set_my_skills(array['HTML','CSS','JavaScript']);
select public.set_my_learning_interests(array['UI/UX']);
select public.set_my_languages(array(select id from public.languages where code in ('en','te')));
select t.ok((select count(*) from public.user_skills where user_id = auth.uid()) = 3, 'A skills saved');
select t.raises($$select public.set_my_skills(array['   '] || array_fill('x'::text, array[31]))$$, 'skill list capped at 30');

-- =========================== as B ===========================
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select t.ok((select bio from public.profiles where id = auth.uid()) = '', 'B profile untouched by A''s update attempt');
update public.profiles set full_name='Bob B', country='India', city='Guntur', profession='Designer',
  experience_level='advanced', onboarding_step=5, onboarding_completed=true where id = auth.uid();
select public.set_my_skills(array['UI/UX','Figma']);
select public.set_my_learning_interests(array['javascript']);   -- case-insensitive match to seeded skill
select t.ok((select count(*) from public.skills where slug='javascript') = 1, 'get_or_create_skill dedupes by slug');
select t.ok(exists (select 1 from public.user_activity where user_id = auth.uid() and type='profile_completed'),
            'completing onboarding logs activity');

-- =========================== as C ===========================
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
update public.profiles set full_name='Carol C', city='Chennai', country='India',
  onboarding_step=5, onboarding_completed=true where id = auth.uid();
select public.set_my_skills(array['Python']);

-- ---- discovery ----
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select t.ok((select count(*) from public.search_people()) = 2, 'A discovers B and C (not self)');
select t.ok((select count(*) from public.search_people(p_skill_ids => array(select id from public.skills where slug='figma'), p_mode => 'teach')) = 1,
            'skill filter (can teach Figma) returns only B');
select t.ok((select count(*) from public.search_people(p_levels => array['advanced'])) = 1, 'experience filter works');
select t.ok((select count(*) from public.search_people(p_location => 'Guntur')) = 1, 'location filter works');
select t.ok((select total_count from public.search_people(p_limit => 1) limit 1) = 2, 'pagination returns total_count');

-- B hides location & then discovery
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
update public.profiles set location_visibility = 'hidden' where id = auth.uid();
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select t.ok((select location from public.search_people(p_query => 'bob')) is null, 'hidden location is masked in search');
select t.ok((select count(*) from public.search_people(p_location => 'Guntur')) = 0, 'hidden city cannot be found via location filter');
select t.ok((select location from public.get_public_profile('bob')) is null, 'hidden location masked on public profile');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
update public.profiles set location_visibility = 'country', discoverable = false where id = auth.uid();
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select t.ok((select count(*) from public.search_people(p_query => 'bob')) = 0, 'non-discoverable B excluded from search');
select t.ok((select count(*) from public.get_public_profile('bob')) = 0, 'non-discoverable B public profile hidden from strangers');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
update public.profiles set discoverable = true where id = auth.uid();
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select t.ok((select location from public.get_public_profile('bob')) = 'India', 'country-only visibility shows country, not city');

-- ---- skill requests ----
select t.raises($$insert into public.skill_requests (sender_id, receiver_id, kind) values (auth.uid(), 'bbbbbbbb-0000-0000-0000-000000000002', 'connect')$$,
                'direct insert into skill_requests is blocked');
select t.raises($$select public.send_skill_request('bbbbbbbb-0000-0000-0000-000000000002', 'exchange',
                  (select id from public.skills where slug='python'), (select id from public.skills where slug='figma'))$$,
                'cannot offer a skill not on own profile');
select t.ok(public.send_skill_request('bbbbbbbb-0000-0000-0000-000000000002', 'exchange',
              (select id from public.skills where slug='html'), (select id from public.skills where slug='figma'), 'Swap?') is not null,
            'A sends exchange request to B');
select t.raises($$select public.send_skill_request('bbbbbbbb-0000-0000-0000-000000000002', 'connect')$$, 'duplicate pending request rejected');
select t.raises($$insert into public.conversations (kind) values ('direct')$$, 'A cannot create a conversation directly');
select t.ok((select count(*) from public.conversations) = 0, 'no conversation exists before acceptance');

-- C → B request, then B declines it
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
select public.send_skill_request('bbbbbbbb-0000-0000-0000-000000000002', 'connect', null, null, 'hi');
select t.ok((select count(*) from public.skill_requests) = 1, 'C sees only own requests');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select t.ok((select count(*) from public.get_my_requests() where direction='incoming' and status='pending') = 2, 'B sees 2 incoming requests');
select t.ok((select count(*) from public.notifications where type='skill_request') = 2, 'B got 2 request notifications');
select public.respond_skill_request((select id from public.skill_requests where sender_id='cccccccc-0000-0000-0000-000000000003'), false);
select t.ok((select status from public.skill_requests where sender_id='cccccccc-0000-0000-0000-000000000003') = 'declined', 'B declines C');
select t.raises($$select public.respond_skill_request((select id from public.skill_requests where sender_id='cccccccc-0000-0000-0000-000000000003'), true)$$,
                'cannot accept an already-declined request');

-- A cannot accept its own outgoing request
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select t.raises($$select public.respond_skill_request((select id from public.skill_requests where sender_id=auth.uid()), true)$$,
                'sender cannot accept own request');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select t.ok(public.respond_skill_request((select id from public.skill_requests where sender_id='aaaaaaaa-0000-0000-0000-000000000001'), true) is not null,
            'B accepts A → conversation id returned');
select t.ok((select count(*) from public.get_my_conversations() where kind='exchange') = 1, 'exchange conversation visible to B');

-- ---- messaging ----
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
insert into public.messages (conversation_id, sender_id, body)
  values ((select id from public.get_my_conversations() limit 1), auth.uid(), 'Hey Bob, when do we start?');
select t.ok((select count(*) from public.messages) = 1, 'A can message after acceptance');
select t.raises($$insert into public.messages (conversation_id, sender_id, body) values
                  ((select id from public.conversations limit 1), 'bbbbbbbb-0000-0000-0000-000000000002', 'spoof')$$,
                'A cannot send as B (sender spoofing)');
select t.raises($$insert into public.messages (conversation_id, sender_id, body) values
                  ((select id from public.conversations limit 1), auth.uid(), '   ')$$, 'blank message rejected');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select t.ok(public.get_unread_message_count() = 1, 'B has 1 unread');
select public.mark_conversation_read((select id from public.get_my_conversations() limit 1));
select t.ok(public.get_unread_message_count() = 0, 'mark read clears unread count');

-- C (outsider) cannot read or post
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
reset role;
select set_config('t.conv', (select id::text from public.conversations limit 1), false);
set role authenticated;
select t.ok((select count(*) from public.messages) = 0, 'outsider C cannot read A/B messages');
select t.ok((select count(*) from public.conversation_members) = 0, 'outsider C cannot see conversation membership');
select t.raises(format($$insert into public.messages (conversation_id, sender_id, body) values (%L, auth.uid(), 'intrude')$$,
                current_setting('t.conv')), 'outsider C cannot post into A/B conversation');
select t.raises(format($$insert into public.conversation_members (conversation_id, user_id) values (%L, auth.uid())$$,
                current_setting('t.conv')), 'C cannot add self to a conversation');
select t.ok((select count(*) from public.notifications where user_id <> auth.uid()) = 0, 'C cannot read others'' notifications');

-- ---- request permissions ----
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
update public.profiles set request_permission = 'nobody' where id = auth.uid();
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
select t.raises($$select public.send_skill_request('aaaaaaaa-0000-0000-0000-000000000001', 'connect')$$, 'request_permission=nobody blocks requests');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
update public.profiles set request_permission = 'matching_skills' where id = auth.uid();  -- A wants UI/UX
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
select t.raises($$select public.send_skill_request('aaaaaaaa-0000-0000-0000-000000000001', 'connect')$$, 'matching_skills blocks C (knows no skill A wants)');

-- ---- blocking ----
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select public.block_user('aaaaaaaa-0000-0000-0000-000000000001');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select t.raises(format($$insert into public.messages (conversation_id, sender_id, body) values (%L, auth.uid(), 'still there?')$$,
                current_setting('t.conv')), 'blocked user cannot message');
select t.ok((select count(*) from public.search_people(p_query => 'bob')) = 0, 'blocker hidden from blocked user''s search');
select t.ok((select count(*) from public.blocked_users) = 0, 'A cannot see B''s block list');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select t.ok((select count(*) from public.get_blocked_users()) = 1, 'B sees A in blocked users');
delete from public.blocked_users where blocked_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select t.ok((select count(*) from public.get_blocked_users()) = 0, 'B unblocks A');

-- ---- reports ----
insert into public.user_reports (reporter_id, reported_id, reason) values (auth.uid(), 'cccccccc-0000-0000-0000-000000000003', 'spam');
select t.raises($$insert into public.user_reports (reporter_id, reported_id, reason) values ('aaaaaaaa-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', 'spam')$$,
                'cannot file a report as someone else');
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
select t.ok((select count(*) from public.user_reports) = 0, 'reported user cannot read reports');

-- ---- projects ----
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select set_config('t.proj', public.create_project('Student Portal', 'Build a portal', 4, array['React','Node.js'])::text, false);
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
update public.projects set title='pwned' where id = current_setting('t.proj')::uuid;
select t.ok((select title from public.projects where id = current_setting('t.proj')::uuid) = 'Student Portal', 'non-owner cannot edit project');
select public.request_join_project(current_setting('t.proj')::uuid);
select t.raises(format($$select public.request_join_project(%L)$$, current_setting('t.proj')), 'duplicate join request rejected');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select t.raises(format($$select public.respond_project_join((select member_id from public.get_project_join_requests() limit 1), true)$$),
                'non-owner B cannot approve join requests');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select public.respond_project_join((select member_id from public.get_project_join_requests() limit 1), true);
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
select t.ok((select count(*) from public.get_my_conversations() where kind='project') = 1, 'approved member joins project conversation');
insert into public.messages (conversation_id, sender_id, body)
  values ((select id from public.get_my_conversations() where kind='project'), auth.uid(), 'Hi team');
select t.ok((select member_count from public.list_projects() limit 1) = 2, 'project member count = 2');

-- ---- communities ----
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select set_config('t.comm', public.create_community('Web Builders', 'Builders', 'Programming')::text, false);
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
insert into public.community_members (community_id, user_id) values (current_setting('t.comm')::uuid, auth.uid());
select t.raises(format($$insert into public.community_members (community_id, user_id) values (%L, 'cccccccc-0000-0000-0000-000000000003')$$, current_setting('t.comm')),
                'cannot add another user to a community');
select t.raises(format($$insert into public.community_members (community_id, user_id, role) values (%L, auth.uid(), 'owner')$$, current_setting('t.comm')),
                'cannot self-assign owner role');
select t.ok((select member_count from public.list_communities() limit 1) = 2, 'community member count = 2');

-- ---- saved items ----
insert into public.saved_items (user_id, item_type, item_id) values (auth.uid(), 'project', current_setting('t.proj')::uuid);
select t.ok((select title from public.get_my_saved_items() limit 1) = 'Student Portal', 'saved project resolves');

-- ---- storage policies ----
insert into storage.objects (bucket_id, name) values ('avatars', 'bbbbbbbb-0000-0000-0000-000000000002/avatar.png');
select t.raises($$insert into storage.objects (bucket_id, name) values ('avatars', 'aaaaaaaa-0000-0000-0000-000000000001/evil.png')$$,
                'B cannot upload into A''s avatar folder');

-- ---- account deletion ----
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
select public.delete_my_account();
reset role;
select t.ok(not exists (select 1 from auth.users where id='cccccccc-0000-0000-0000-000000000003'), 'delete_my_account removes auth user');
select t.ok(not exists (select 1 from public.profiles where id='cccccccc-0000-0000-0000-000000000003'), 'profile cascades on delete');
select t.ok((select count(*) from public.messages where body='Hi team' and sender_id is null) = 1, 'deleted user''s messages are anonymised (sender null)');

-- anon has no table access
set role anon;
select t.raises($$select count(*) from public.profiles$$, 'anon cannot read profiles');
select t.ok(public.is_username_available('freshname'), 'anon can check username availability');
reset role;
select 'ALL DATABASE TESTS PASSED';
